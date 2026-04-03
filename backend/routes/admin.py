"""
routes/admin.py — Admin-only endpoints: stats and app settings.
"""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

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


class AppSettingsUpdate(BaseModel):
    min_password_length: int

    @field_validator("min_password_length")
    @classmethod
    def validate_min_len(cls, v: int) -> int:
        if v < 0 or v > 128:
            raise ValueError("min_password_length must be between 0 and 128")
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
    result = await db.execute(select(AppSetting).where(AppSetting.key == "min_password_length"))
    setting = result.scalar_one_or_none()
    min_len = int(setting.value) if setting and setting.value else 8
    return AppSettingsResponse(min_password_length=min_len)


@router.put("/settings", response_model=AppSettingsResponse)
async def update_settings(
    body: AppSettingsUpdate,
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> AppSettingsResponse:
    result = await db.execute(select(AppSetting).where(AppSetting.key == "min_password_length"))
    setting = result.scalar_one_or_none()
    if setting:
        setting.value = str(body.min_password_length)
    else:
        db.add(AppSetting(key="min_password_length", value=str(body.min_password_length)))
    await db.flush()
    return AppSettingsResponse(min_password_length=body.min_password_length)
