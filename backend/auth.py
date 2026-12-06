"""
auth.py — Local JWT-based auth for FastAPI.

Users authenticate with username + password via /auth/login.
The backend issues a signed JWT which the Next.js server stores
in iron-session and passes as Authorization: Bearer <token> on
every proxied request.
"""

import hashlib
import os
import re
from datetime import datetime, timedelta, timezone
from enum import Enum
from typing import Any

from fastapi import Depends, Header, HTTPException, Request, status
from jose import JWTError, jwt
from jose.exceptions import ExpiredSignatureError
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db

JWT_SECRET: str = os.environ["NOTA_JWT_SECRET"]
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_HOURS = 8


class Role(str, Enum):
    admin = "admin"
    editor = "editor"
    viewer = "viewer"


class CurrentUser(BaseModel):
    sub: str
    username: str
    email: str | None = None
    role: Role = Role.viewer
    # Set when the request came with a personal API token instead of a login: the notes the
    # token may see (and, when token_can_edit, update). None for a normal login.
    token_items: list[int] | None = None
    token_can_edit: bool = False


# Personal API tokens: "nota_" + 40 URL-safe characters. Only their SHA-256 is stored.
API_TOKEN_PREFIX = "nota_"
_ITEM_PATH = re.compile(r"^/items/(\d+)$")


def hash_api_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _token_allows(method: str, path: str, item_ids: list[int], can_edit: bool) -> bool:
    """What an API token may call: list its notes, and update one of them when it can edit."""
    if method == "GET" and path == "/items":
        return True
    m = _ITEM_PATH.match(path)
    if m and method == "PUT" and can_edit:
        return int(m.group(1)) in item_ids
    return False


async def _user_from_api_token(token: str, request: Request, db: AsyncSession) -> CurrentUser:
    # Imported here: models imports database, and routes import both.
    from models import ApiToken, User

    denied = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API token")
    row = (await db.execute(select(ApiToken).where(ApiToken.token_hash == hash_api_token(token)))).scalar_one_or_none()
    if row is None:
        raise denied
    user = (await db.execute(select(User).where(User.id == row.user_id))).scalar_one_or_none()
    if user is None:
        raise denied
    item_ids = list(row.item_ids or [])
    if not _token_allows(request.method, request.url.path, item_ids, row.can_edit):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="API tokens can only list their notes and update them",
        )
    await db.execute(update(ApiToken).where(ApiToken.id == row.id).values(last_used_at=datetime.now(timezone.utc)))
    await db.commit()
    # A token never has more than editor rights, even when an admin made it.
    role = Role.editor if user.role in (Role.admin.value, Role.editor.value) else Role.viewer
    return CurrentUser(sub=user.sub, username=user.username, email=user.email, role=role,
                       token_items=item_ids, token_can_edit=row.can_edit)


def create_access_token(data: dict[str, Any]) -> str:
    payload = data.copy()
    payload["exp"] = datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRY_HOURS)
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


async def get_current_user(
    request: Request,
    authorization: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> CurrentUser:
    creds_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated",
        headers={"WWW-Authenticate": "Bearer"},
    )

    token: str | None = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:]

    if not token:
        raise creds_exc

    if token.startswith(API_TOKEN_PREFIX):
        return await _user_from_api_token(token, request, db)

    try:
        payload: dict[str, Any] = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired",
        )
    except JWTError:
        raise creds_exc

    sub: str | None = payload.get("sub")
    username: str | None = payload.get("username")
    if not sub or not username:
        raise creds_exc

    return CurrentUser(
        sub=sub,
        username=username,
        email=payload.get("email"),
        role=Role(payload.get("role", "viewer")),
    )


def require_role(*roles: Role):
    """Dependency factory: enforces that user holds one of the given roles."""

    async def _checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.role}' is not authorised for this endpoint",
            )
        return user

    return _checker
