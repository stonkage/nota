"""
auth.py — JWT validation + RBAC for FastAPI.

All requests reaching FastAPI have already passed Traefik ForwardAuth
(Authentik outpost).  We trust the X-authentik-jwt header injected by
Authentik, validate its signature against the JWKS endpoint, and derive
a role from the user's Authentik groups.

Role mapping:
  Authentik group "admins"  → Role.admin
  Authentik group "editors" → Role.editor
  anything else             → Role.viewer
"""

import os
import time
from enum import Enum
from functools import lru_cache
from typing import Any

import httpx
from fastapi import Depends, Header, HTTPException, status
from jose import JWTError, jwt
from jose.exceptions import ExpiredSignatureError
from pydantic import BaseModel

AUTHENTIK_JWKS_URL: str = os.environ["AUTHENTIK_JWKS_URL"]
AUTHENTIK_ISSUER_URL: str = os.environ["AUTHENTIK_ISSUER_URL"].rstrip("/")
AUTHENTIK_CLIENT_ID: str = os.environ["AUTHENTIK_CLIENT_ID"]


class Role(str, Enum):
    admin = "admin"
    editor = "editor"
    viewer = "viewer"


class CurrentUser(BaseModel):
    sub: str
    username: str
    email: str | None = None
    groups: list[str] = []
    role: Role = Role.viewer


# ─────────────────────────────────────────────────────────────
# JWKS cache — refreshed on unknown kid or TTL expiry
# ─────────────────────────────────────────────────────────────

class JwksCache:
    """Thread-safe-ish in-memory JWKS cache with TTL."""

    TTL = 300  # seconds

    def __init__(self) -> None:
        self._keys: dict[str, Any] = {}
        self._fetched_at: float = 0.0

    def _is_stale(self) -> bool:
        return (time.monotonic() - self._fetched_at) > self.TTL

    async def _refresh(self) -> None:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(AUTHENTIK_JWKS_URL)
            resp.raise_for_status()
            jwks = resp.json()
        self._keys = {key["kid"]: key for key in jwks.get("keys", [])}
        self._fetched_at = time.monotonic()

    async def get_key(self, kid: str) -> dict[str, Any]:
        if self._is_stale() or kid not in self._keys:
            await self._refresh()
        if kid not in self._keys:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unknown JWT key ID",
            )
        return self._keys[kid]


_jwks_cache = JwksCache()


# ─────────────────────────────────────────────────────────────
# Role helper
# ─────────────────────────────────────────────────────────────

def _groups_to_role(groups: list[str]) -> Role:
    if "admins" in groups:
        return Role.admin
    if "editors" in groups:
        return Role.editor
    if groups:  # any recognised group → viewer
        return Role.viewer
    return Role.viewer  # unknown groups still get viewer


# ─────────────────────────────────────────────────────────────
# FastAPI dependencies
# ─────────────────────────────────────────────────────────────

async def get_current_user(
    x_authentik_jwt: str | None = Header(default=None, alias="x-authentik-jwt"),
    x_authentik_username: str | None = Header(default=None, alias="x-authentik-username"),
    x_authentik_email: str | None = Header(default=None, alias="x-authentik-email"),
    x_authentik_groups: str | None = Header(default=None, alias="x-authentik-groups"),
) -> CurrentUser:
    """Validate Authentik-injected JWT; return CurrentUser."""

    creds_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if not x_authentik_jwt:
        raise creds_exc

    # ── Decode header to get kid without full verification ──
    try:
        unverified_header = jwt.get_unverified_header(x_authentik_jwt)
    except JWTError:
        raise creds_exc

    kid = unverified_header.get("kid")
    if not kid:
        raise creds_exc

    # ── Fetch signing key (with cache + refresh on unknown kid) ──
    signing_key = await _jwks_cache.get_key(kid)

    # ── Full verification: signature + expiry + issuer + audience ──
    try:
        payload: dict[str, Any] = jwt.decode(
            x_authentik_jwt,
            signing_key,
            algorithms=["RS256"],
            audience=AUTHENTIK_CLIENT_ID,
            issuer=AUTHENTIK_ISSUER_URL,
            options={"verify_exp": True},
        )
    except ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired",
        )
    except JWTError:
        raise creds_exc

    sub: str | None = payload.get("sub")
    if not sub:
        raise creds_exc

    # Username: prefer header, fall back to JWT claim
    username = x_authentik_username or payload.get("preferred_username", "")
    if not username:
        raise creds_exc

    # Groups: prefer header (comma-separated), fall back to JWT claim
    if x_authentik_groups is not None:
        groups = [g.strip() for g in x_authentik_groups.split(",") if g.strip()]
    else:
        groups = payload.get("groups", [])

    email = x_authentik_email or payload.get("email")

    return CurrentUser(
        sub=sub,
        username=username,
        email=email,
        groups=groups,
        role=_groups_to_role(groups),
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
