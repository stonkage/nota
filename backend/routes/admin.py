"""
routes/admin.py — Admin-only endpoints: stats and app settings.
"""

import platform
import sys
import time
from datetime import datetime, timezone

import fastapi
import sqlalchemy
import alembic
import pydantic

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app_settings import get_all_settings
from auth import CurrentUser, Role, require_role
from database import get_db
from models import AppSetting, Item, ItemShare, ItemType, User
from passlib.context import CryptContext
from routes.auth import _get_min_password_length, _check_password_length

_START_TIME = time.time()

_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

router = APIRouter(prefix="/admin", tags=["admin"])


# ─── Schemas ───────────────────────────────────────────────────────────────

class AdminStats(BaseModel):
    total_users: int
    total_items: int


class AppSettingsResponse(BaseModel):
    min_password_length: int
    auto_archive_completed_lists: bool
    trash_retention_days: int
    case_insensitive_usernames: bool
    session_lifetime_days: int
    oidc_enabled: bool
    oidc_provider_url: str
    oidc_client_id: str
    oidc_client_secret: str
    oidc_scopes: str
    oidc_display_name: str
    grocery_categories: str


class UserListItem(BaseModel):
    id: int
    sub: str
    username: str
    email: str | None
    role: str
    display_name: str | None
    avatar: str | None
    created_at: datetime

    class Config:
        from_attributes = True


class UserCreate(BaseModel):
    username: str
    password: str
    role: str = "editor"
    email: str | None = None

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 3 or len(v) > 50:
            raise ValueError("Username must be 3–50 characters")
        return v

    @field_validator("role")
    @classmethod
    def validate_role_create(cls, v: str) -> str:
        if v not in ("admin", "editor", "viewer"):
            raise ValueError("role must be admin, editor, or viewer")
        return v


class UserRoleUpdate(BaseModel):
    role: str

    @field_validator("role")
    @classmethod
    def validate_role(cls, v: str) -> str:
        if v not in ("admin", "editor", "viewer"):
            raise ValueError("role must be admin, editor, or viewer")
        return v


class UserPasswordReset(BaseModel):
    new_password: str


class AppSettingsUpdate(BaseModel):
    min_password_length: int | None = None
    auto_archive_completed_lists: bool | None = None
    trash_retention_days: int | None = None
    case_insensitive_usernames: bool | None = None
    session_lifetime_days: int | None = None
    oidc_enabled: bool | None = None
    oidc_provider_url: str | None = None
    oidc_client_id: str | None = None
    oidc_client_secret: str | None = None
    oidc_scopes: str | None = None
    oidc_display_name: str | None = None
    grocery_categories: str | None = None

    @field_validator("min_password_length")
    @classmethod
    def validate_min_len(cls, v: int | None) -> int | None:
        if v is not None and (v < 0 or v > 128):
            raise ValueError("min_password_length must be 0–128")
        return v

    @field_validator("trash_retention_days")
    @classmethod
    def validate_retention(cls, v: int | None) -> int | None:
        if v is not None and (v < 0 or v > 3650):
            raise ValueError("trash_retention_days must be 0–3650")
        return v

    @field_validator("session_lifetime_days")
    @classmethod
    def validate_session_lifetime(cls, v: int | None) -> int | None:
        if v is not None and (v < 1 or v > 365):
            raise ValueError("session_lifetime_days must be 1–365")
        return v


# ─── Routes ────────────────────────────────────────────────────────────────

@router.get("", response_model=AdminStats)
async def admin_dashboard(
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> AdminStats:
    user_count = (await db.execute(select(func.count()).select_from(User))).scalar_one()
    item_count = (await db.execute(select(func.count()).select_from(Item))).scalar_one()
    return AdminStats(total_users=user_count, total_items=item_count)


@router.get("/settings", response_model=AppSettingsResponse)
async def get_settings(
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> AppSettingsResponse:
    s = await get_all_settings(db)
    return AppSettingsResponse(**s)


@router.put("/settings", response_model=AppSettingsResponse)
async def update_settings(
    body: AppSettingsUpdate,
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> AppSettingsResponse:
    updates: dict[str, str] = {}
    if body.min_password_length is not None:
        updates["min_password_length"] = str(body.min_password_length)
    if body.auto_archive_completed_lists is not None:
        updates["auto_archive_completed_lists"] = "true" if body.auto_archive_completed_lists else "false"
    if body.trash_retention_days is not None:
        updates["trash_retention_days"] = str(body.trash_retention_days)
    if body.case_insensitive_usernames is not None:
        updates["case_insensitive_usernames"] = "true" if body.case_insensitive_usernames else "false"
    if body.session_lifetime_days is not None:
        updates["session_lifetime_days"] = str(body.session_lifetime_days)
    if body.oidc_enabled is not None:
        updates["oidc_enabled"] = "true" if body.oidc_enabled else "false"
    if body.oidc_provider_url is not None:
        updates["oidc_provider_url"] = body.oidc_provider_url
    if body.oidc_client_id is not None:
        updates["oidc_client_id"] = body.oidc_client_id
    if body.oidc_client_secret is not None:
        updates["oidc_client_secret"] = body.oidc_client_secret
    if body.oidc_scopes is not None:
        updates["oidc_scopes"] = body.oidc_scopes
    if body.oidc_display_name is not None:
        updates["oidc_display_name"] = body.oidc_display_name
    if body.grocery_categories is not None:
        updates["grocery_categories"] = body.grocery_categories

    for key, value in updates.items():
        result = await db.execute(select(AppSetting).where(AppSetting.key == key))
        setting = result.scalar_one_or_none()
        if setting:
            setting.value = value
        else:
            db.add(AppSetting(key=key, value=value))

    await db.flush()
    s = await get_all_settings(db)
    return AppSettingsResponse(**s)


@router.get("/users", response_model=list[UserListItem])
async def list_users(
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> list[User]:
    result = await db.execute(select(User).order_by(User.created_at.asc()))
    return list(result.scalars().all())


@router.post("/users", response_model=UserListItem, status_code=status.HTTP_201_CREATED)
async def create_user(
    body: UserCreate,
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> User:
    min_len = await _get_min_password_length(db)
    _check_password_length(body.password, min_len)

    existing = await db.execute(select(User).where(User.sub == body.username.lower()))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already taken")

    now = datetime.now(timezone.utc)
    user = User(
        sub=body.username.lower(),
        username=body.username.lower(),
        email=body.email,
        role=body.role,
        password_hash=_pwd_context.hash(body.password),
        created_at=now,
        last_login=now,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)
    return user


@router.patch("/users/{user_id}/role", response_model=UserListItem)
async def update_user_role(
    user_id: int,
    body: UserRoleUpdate,
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> User:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    user.role = body.role
    await db.flush()
    await db.refresh(user)
    return user


@router.post("/users/{user_id}/reset-password", status_code=status.HTTP_204_NO_CONTENT)
async def reset_user_password(
    user_id: int,
    body: UserPasswordReset,
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    min_len = await _get_min_password_length(db)
    _check_password_length(body.new_password, min_len)
    user.password_hash = _pwd_context.hash(body.new_password)
    await db.flush()


class SetOidcRequest(BaseModel):
    oidc_sub: str


@router.patch("/users/{user_id}/set-oidc", response_model=UserListItem)
async def set_user_oidc(
    user_id: int,
    body: SetOidcRequest,
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> User:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    oidc_sub = f"oidc_{body.oidc_sub.strip()}"
    if not body.oidc_sub.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="oidc_sub cannot be empty")
    # Check uniqueness — another user might already be linked to this OIDC sub
    conflict = (await db.execute(select(User).where(User.sub == oidc_sub, User.id != user_id))).scalar_one_or_none()
    if conflict is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This OIDC identity is already linked to another account")
    user.sub = oidc_sub
    user.password_hash = None
    await db.flush()
    await db.refresh(user)
    return user


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: int,
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    # Prevent deleting yourself
    if user.sub == current_user.sub:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot delete your own account")
    await db.delete(user)


@router.get("/debug-export")
async def debug_export(
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Return a sanitised debug snapshot for issue reporting."""
    settings = await get_all_settings(db)

    # Counts
    user_count = (await db.execute(select(func.count()).select_from(User))).scalar_one()
    item_count = (await db.execute(select(func.count()).select_from(Item))).scalar_one()
    share_count = (await db.execute(select(func.count()).select_from(ItemShare))).scalar_one()
    trashed_count = (await db.execute(select(func.count()).select_from(Item).where(Item.trashed == True))).scalar_one()
    archived_count = (await db.execute(select(func.count()).select_from(Item).where(Item.archived == True))).scalar_one()

    # Item type breakdown
    type_rows = (await db.execute(
        select(Item.item_type, func.count()).group_by(Item.item_type)
    )).all()
    item_types = {row[0].value: row[1] for row in type_rows}

    # Current DB migration revision
    try:
        rev_result = await db.execute(text("SELECT version_num FROM alembic_version LIMIT 1"))
        db_revision = rev_result.scalar_one_or_none() or "unknown"
    except Exception:
        db_revision = "unknown"

    uptime_seconds = int(time.time() - _START_TIME)
    uptime_str = f"{uptime_seconds // 3600}h {(uptime_seconds % 3600) // 60}m {uptime_seconds % 60}s"

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "server": {
            "python": sys.version,
            "platform": platform.platform(),
            "fastapi": fastapi.__version__,
            "sqlalchemy": sqlalchemy.__version__,
            "alembic": alembic.__version__,
            "pydantic": pydantic.__version__,
            "uptime": uptime_str,
            "db_revision": db_revision,
        },
        "settings": settings,
        "stats": {
            "users": user_count,
            "items_total": item_count,
            "items_active": item_count - trashed_count - archived_count,
            "items_archived": archived_count,
            "items_trashed": trashed_count,
            "shares": share_count,
            "item_types": item_types,
        },
    }
