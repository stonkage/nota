"""
routes/me.py — GET /me  →  current user info + DB upsert on first visit.
"""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from auth import CurrentUser, get_current_user
from database import get_db
from models import User

router = APIRouter(tags=["me"])


class MeResponse(BaseModel):
    sub: str
    username: str
    email: str | None
    groups: list[str]
    role: str


async def upsert_user(user: CurrentUser, db: AsyncSession) -> None:
    """Insert user on first login; update last_login on subsequent requests."""
    stmt = (
        pg_insert(User)
        .values(
            sub=user.sub,
            username=user.username,
            email=user.email,
            role=user.role.value,
            last_login=datetime.now(timezone.utc),
        )
        .on_conflict_do_update(
            index_elements=["sub"],
            set_={
                "username": user.username,
                "email": user.email,
                "role": user.role.value,
                "last_login": datetime.now(timezone.utc),
            },
        )
    )
    await db.execute(stmt)


@router.get("/me", response_model=MeResponse)
async def me(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    await upsert_user(current_user, db)
    return MeResponse(
        sub=current_user.sub,
        username=current_user.username,
        email=current_user.email,
        groups=current_user.groups,
        role=current_user.role.value,
    )
