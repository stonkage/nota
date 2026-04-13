"""
auth.py — Local JWT-based auth for FastAPI.

Users authenticate with username + password via /auth/login.
The backend issues a signed JWT which the Next.js server stores
in iron-session and passes as Authorization: Bearer <token> on
every proxied request.
"""

import os
from datetime import datetime, timedelta, timezone
from enum import Enum
from typing import Any

from fastapi import Depends, Header, HTTPException, status
from jose import JWTError, jwt
from jose.exceptions import ExpiredSignatureError
from pydantic import BaseModel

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


def create_access_token(data: dict[str, Any]) -> str:
    payload = data.copy()
    payload["exp"] = datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRY_HOURS)
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


async def get_current_user(
    authorization: str | None = Header(default=None),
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
