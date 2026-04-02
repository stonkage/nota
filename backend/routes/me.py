"""
routes/me.py — GET /me  →  current user info from DB.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import CurrentUser, get_current_user
from database import get_db
from models import User

router = APIRouter(tags=["me"])


class MeResponse(BaseModel):
    sub: str
    username: str
    email: str | None
    role: str


@router.get("/me", response_model=MeResponse)
async def me(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    result = await db.execute(select(User).where(User.sub == current_user.sub))
    db_user = result.scalar_one_or_none()
    if not db_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return MeResponse(
        sub=db_user.sub,
        username=db_user.username,
        email=db_user.email,
        role=db_user.role,
    )
