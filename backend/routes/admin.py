"""
routes/admin.py — Admin-only endpoints.
"""

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import CurrentUser, Role, require_role
from database import get_db
from models import Item, User

router = APIRouter(prefix="/admin", tags=["admin"])


class AdminStats(BaseModel):
    total_users: int
    total_items: int


@router.get("", response_model=AdminStats)
async def admin_dashboard(
    current_user: CurrentUser = Depends(require_role(Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> AdminStats:
    user_count = (await db.execute(select(func.count()).select_from(User))).scalar_one()
    item_count = (await db.execute(select(func.count()).select_from(Item))).scalar_one()
    return AdminStats(total_users=user_count, total_items=item_count)
