"""
routes/me.py — Current-user profile: read, update, avatar.

GET   /me           — current user info
PATCH /me           — update display_name / email
POST  /me/avatar    — update avatar (base64 image)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import CurrentUser, get_current_user
from database import get_db
from models import User

router = APIRouter(tags=["me"])


# ─── Schemas ───────────────────────────────────────────────────────────────

class MeResponse(BaseModel):
    sub: str
    username: str
    email: str | None
    role: str
    display_name: str | None
    avatar: str | None

    class Config:
        from_attributes = True


class MeUpdate(BaseModel):
    display_name: str | None = None
    email: str | None = None


class AvatarUpdate(BaseModel):
    avatar: str  # base64 data URL


# ─── Helper ────────────────────────────────────────────────────────────────

async def _get_db_user(sub: str, db: AsyncSession) -> User:
    result = await db.execute(select(User).where(User.sub == sub))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


# ─── Routes ────────────────────────────────────────────────────────────────

@router.get("/me", response_model=MeResponse)
async def get_me(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    user = await _get_db_user(current_user.sub, db)
    return MeResponse(
        sub=user.sub, username=user.username, email=user.email, role=user.role,
        display_name=user.display_name, avatar=user.avatar,
    )


@router.patch("/me", response_model=MeResponse)
async def update_me(
    body: MeUpdate,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    user = await _get_db_user(current_user.sub, db)

    if body.display_name is not None:
        user.display_name = body.display_name.strip() or None
    if body.email is not None:
        user.email = body.email.strip() or None

    await db.flush()
    await db.refresh(user)
    return MeResponse(
        sub=user.sub, username=user.username, email=user.email, role=user.role,
        display_name=user.display_name, avatar=user.avatar,
    )


@router.post("/me/avatar", response_model=MeResponse)
async def update_avatar(
    body: AvatarUpdate,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    if not body.avatar.startswith("data:image/"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid image data")

    user = await _get_db_user(current_user.sub, db)
    user.avatar = body.avatar

    await db.flush()
    await db.refresh(user)
    return MeResponse(
        sub=user.sub, username=user.username, email=user.email, role=user.role,
        display_name=user.display_name, avatar=user.avatar,
    )
