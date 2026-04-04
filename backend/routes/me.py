"""
routes/me.py — Current-user profile: read, update, avatar.

GET   /me           — current user info
PATCH /me           — update display_name / email
POST  /me/avatar    — update avatar (base64 image)
GET   /users        — list all users (for collaboration picker)
"""

import base64
import re

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import CurrentUser, get_current_user
from database import get_db
from models import User, UserLabel

router = APIRouter(tags=["me"])

# 1 MB decoded limit for avatars
_MAX_AVATAR_BYTES = 1 * 1024 * 1024

# Magic bytes for allowed formats: PNG, JPEG, GIF, WebP
_IMAGE_MAGIC: list[bytes] = [
    b"\x89PNG",      # PNG
    b"\xff\xd8\xff", # JPEG
    b"GIF8",         # GIF87a / GIF89a
    b"RIFF",         # WebP (further verified below)
]


def _validate_avatar(data_url: str) -> None:
    """Reject SVGs and non-image data; enforce size limit; check magic bytes."""
    if not data_url.startswith("data:image/"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid image data")
    if data_url.startswith("data:image/svg"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="SVG images are not allowed")

    try:
        _header, b64 = data_url.split(",", 1)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid image data")

    try:
        raw = base64.b64decode(b64)
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid image data")

    if len(raw) > _MAX_AVATAR_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Image too large (max 1 MB)")

    if not any(raw.startswith(magic) for magic in _IMAGE_MAGIC):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported image format")

    # Extra check: RIFF header must be WebP, not another RIFF variant
    if raw.startswith(b"RIFF") and raw[8:12] != b"WEBP":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported image format")


# ─── Schemas ───────────────────────────────────────────────────────────────

class MeResponse(BaseModel):
    sub: str
    username: str
    email: str | None
    role: str
    display_name: str | None
    avatar: str | None
    theme: str | None
    accent_color: str | None

    class Config:
        from_attributes = True


class MeUpdate(BaseModel):
    display_name: str | None = None
    email: str | None = None
    theme: str | None = None
    accent_color: str | None = None


class AvatarUpdate(BaseModel):
    avatar: str  # base64 data URL


class UserSummary(BaseModel):
    id: int
    username: str
    display_name: str | None

    class Config:
        from_attributes = True


class LabelResponse(BaseModel):
    name: str
    color: str

    class Config:
        from_attributes = True


class LabelUpsert(BaseModel):
    name: str
    color: str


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
        theme=user.theme, accent_color=user.accent_color,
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
    if body.theme is not None:
        user.theme = body.theme if body.theme in ("light", "dark") else None
    if body.accent_color is not None:
        user.accent_color = body.accent_color if re.match(r'^#[0-9a-fA-F]{6}$', body.accent_color) else None

    await db.flush()
    await db.refresh(user)
    return MeResponse(
        sub=user.sub, username=user.username, email=user.email, role=user.role,
        display_name=user.display_name, avatar=user.avatar,
        theme=user.theme, accent_color=user.accent_color,
    )


@router.get("/users", response_model=list[UserSummary])
async def list_all_users(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[User]:
    result = await db.execute(
        select(User).where(User.sub != current_user.sub).order_by(User.username.asc())
    )
    return list(result.scalars().all())


@router.post("/me/avatar", response_model=MeResponse)
async def update_avatar(
    body: AvatarUpdate,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    _validate_avatar(body.avatar)

    user = await _get_db_user(current_user.sub, db)
    user.avatar = body.avatar

    await db.flush()
    await db.refresh(user)
    return MeResponse(
        sub=user.sub, username=user.username, email=user.email, role=user.role,
        display_name=user.display_name, avatar=user.avatar,
        theme=user.theme, accent_color=user.accent_color,
    )


@router.get("/me/labels", response_model=list[LabelResponse])
async def get_labels(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[UserLabel]:
    user = await _get_db_user(current_user.sub, db)
    result = await db.execute(
        select(UserLabel).where(UserLabel.user_id == user.id).order_by(UserLabel.name.asc())
    )
    return list(result.scalars().all())


@router.put("/me/labels", response_model=LabelResponse)
async def upsert_label(
    body: LabelUpsert,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserLabel:
    user = await _get_db_user(current_user.sub, db)
    result = await db.execute(
        select(UserLabel).where(UserLabel.user_id == user.id, UserLabel.name == body.name)
    )
    label = result.scalar_one_or_none()
    if label:
        label.color = body.color
    else:
        label = UserLabel(user_id=user.id, name=body.name, color=body.color)
        db.add(label)
    await db.flush()
    await db.refresh(label)
    return label


@router.delete("/me/labels/{name}", status_code=204)
async def delete_label(
    name: str,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    user = await _get_db_user(current_user.sub, db)
    await db.execute(
        delete(UserLabel).where(UserLabel.user_id == user.id, UserLabel.name == name)
    )
