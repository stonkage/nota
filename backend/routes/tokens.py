"""
routes/tokens.py — Personal API tokens for scripts and other apps.

GET    /me/tokens        — your tokens (never the token itself)
POST   /me/tokens        — make one: {name, item_ids, can_edit}; the token is returned once
DELETE /me/tokens/{id}   — revoke one

A token is limited to the notes it was made for (ones you own, or that are shared with you
with edit access) and can only list them and update them; see auth.get_current_user. These
endpoints need a normal login: a token cannot make or revoke tokens.
"""

import secrets
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import API_TOKEN_PREFIX, CurrentUser, get_current_user, hash_api_token
from database import get_db
from models import ApiToken, Item, ItemShare, User

router = APIRouter(tags=["tokens"])

MAX_TOKENS_PER_USER = 20


class TokenCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    item_ids: list[int] = Field(min_length=1, max_length=50)
    can_edit: bool = True


class TokenInfo(BaseModel):
    id: int
    name: str
    prefix: str
    item_ids: list[int]
    item_titles: list[str]
    can_edit: bool
    created_at: datetime
    last_used_at: datetime | None


class TokenCreated(TokenInfo):
    token: str


def _login_only(current_user: CurrentUser) -> None:
    if current_user.token_items is not None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sign in to manage API tokens")


async def _db_user(current_user: CurrentUser, db: AsyncSession) -> User:
    user = (await db.execute(select(User).where(User.sub == current_user.sub))).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


async def _titles(ids: list[int], db: AsyncSession) -> dict[int, str]:
    if not ids:
        return {}
    rows = (await db.execute(select(Item.id, Item.title).where(Item.id.in_(ids)))).all()
    return {r.id: (r.title or "Untitled") for r in rows}


def _info(t: ApiToken, titles: dict[int, str]) -> dict:
    ids = list(t.item_ids or [])
    return {
        "id": t.id, "name": t.name, "prefix": t.prefix, "item_ids": ids,
        "item_titles": [titles.get(i, "(deleted note)") for i in ids],
        "can_edit": t.can_edit, "created_at": t.created_at, "last_used_at": t.last_used_at,
    }


@router.get("/me/tokens", response_model=list[TokenInfo])
async def list_tokens(current_user: CurrentUser = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> list[dict]:
    _login_only(current_user)
    user = await _db_user(current_user, db)
    rows = (await db.execute(select(ApiToken).where(ApiToken.user_id == user.id).order_by(ApiToken.created_at.desc()))).scalars().all()
    titles = await _titles(sorted({i for t in rows for i in (t.item_ids or [])}), db)
    return [_info(t, titles) for t in rows]


@router.post("/me/tokens", response_model=TokenCreated, status_code=status.HTTP_201_CREATED)
async def create_token(body: TokenCreate, current_user: CurrentUser = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict:
    _login_only(current_user)
    user = await _db_user(current_user, db)
    count = len((await db.execute(select(ApiToken.id).where(ApiToken.user_id == user.id))).all())
    if count >= MAX_TOKENS_PER_USER:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Too many API tokens; revoke one first")
    ids = sorted(set(body.item_ids))
    # Only notes you own, or that are shared with you with edit access (read-only shares are
    # fine for a read-only token). Admins get no wider reach here.
    share_ok = ItemShare.user_id == user.id if not body.can_edit else (ItemShare.user_id == user.id) & ItemShare.can_edit.is_(True)
    allowed = {r[0] for r in (await db.execute(
        select(Item.id).where(Item.id.in_(ids), or_(Item.owner_id == user.id, Item.id.in_(select(ItemShare.item_id).where(share_ok))))
    )).all()}
    if allowed != set(ids):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You can only give a token notes you own or can edit")
    token = API_TOKEN_PREFIX + secrets.token_urlsafe(30)
    row = ApiToken(user_id=user.id, name=body.name.strip(), token_hash=hash_api_token(token),
                   prefix=token[:12], item_ids=ids, can_edit=body.can_edit)
    db.add(row)
    await db.commit()
    await db.refresh(row)
    info = _info(row, await _titles(ids, db))
    info["token"] = token
    return info


@router.delete("/me/tokens/{token_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_token(token_id: int, current_user: CurrentUser = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> None:
    _login_only(current_user)
    user = await _db_user(current_user, db)
    res = await db.execute(delete(ApiToken).where(ApiToken.id == token_id, ApiToken.user_id == user.id))
    if res.rowcount == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token not found")
    await db.commit()
