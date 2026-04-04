"""
routes/admin.py — Admin-only endpoints: stats and app settings.
"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app_settings import get_all_settings
from auth import CurrentUser, Role, require_role
from database import get_db
from models import AppSetting, Item, User
from passlib.context import CryptContext
from routes.auth import _get_min_password_length, _check_password_length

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


class UserListItem(BaseModel):
    id: int
    sub: str
    username: str
    email: str | None
    role: str
    display_name: str | None
    created_at: datetime

    class Config:
        from_attributes = True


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
