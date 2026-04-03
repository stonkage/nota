"""
routes/admin.py — Admin-only endpoints: stats and app settings.
"""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app_settings import get_all_settings
from auth import CurrentUser, Role, require_role
from database import get_db
from models import AppSetting, Item, User

router = APIRouter(prefix="/admin", tags=["admin"])


# ─── Schemas ───────────────────────────────────────────────────────────────

class AdminStats(BaseModel):
    total_users: int
    total_items: int


class AppSettingsResponse(BaseModel):
    min_password_length: int
    auto_archive_completed_lists: bool
    trash_retention_days: int


class AppSettingsUpdate(BaseModel):
    min_password_length: int | None = None
    auto_archive_completed_lists: bool | None = None
    trash_retention_days: int | None = None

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
