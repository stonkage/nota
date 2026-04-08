"""
routes/auth.py — Local registration, login, password change, and OIDC.

POST /auth/register        — create account (first user becomes admin)
POST /auth/login           — validate password, return signed JWT
PUT  /auth/password        — change own password (requires current password)
GET  /auth/oidc/config     — public: returns OIDC enabled + client info (no secret)
POST /auth/oidc/callback   — exchange OIDC auth code for local JWT
"""

import re
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from passlib.context import CryptContext
from pydantic import BaseModel, field_validator
from sqlalchemy import func, select  # noqa: F401 (func used below)
from sqlalchemy.ext.asyncio import AsyncSession

from app_settings import get_all_settings, get_oidc_config, get_setting_raw  # noqa: F401
from auth import JWT_EXPIRY_HOURS, Role, create_access_token, CurrentUser, get_current_user
from database import get_db
from limiter import limiter
from models import User

router = APIRouter(prefix="/auth", tags=["auth"])
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


# ─── Helpers ───────────────────────────────────────────────────────────────

async def _get_min_password_length(db: AsyncSession) -> int:
    raw = await get_setting_raw(db, "min_password_length")
    try:
        return max(0, int(raw))
    except ValueError:
        return 8


async def _normalise_username(username: str, db: AsyncSession) -> str:
    """Lowercase username if case_insensitive_usernames setting is enabled."""
    raw = await get_setting_raw(db, "case_insensitive_usernames")
    if raw == "true":
        return username.strip().lower()
    return username.strip()


def _check_password_length(password: str, min_len: int) -> None:
    if min_len > 0 and len(password) < min_len:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Password must be at least {min_len} characters",
        )


# ─── Schemas ───────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    username: str
    password: str
    email: str | None = None

    @field_validator("username")
    @classmethod
    def username_valid(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 3:
            raise ValueError("Username must be at least 3 characters")
        if len(v) > 50:
            raise ValueError("Username must be at most 50 characters")
        return v


class LoginRequest(BaseModel):
    username: str
    password: str


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str


class UserInfo(BaseModel):
    sub: str
    username: str
    email: str | None
    role: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = JWT_EXPIRY_HOURS * 3600
    session_lifetime_days: int = 30
    user: UserInfo


# ─── Routes ────────────────────────────────────────────────────────────────

@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
async def register(
    request: Request,
    body: RegisterRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    min_len = await _get_min_password_length(db)
    _check_password_length(body.password, min_len)

    body.username = await _normalise_username(body.username, db)
    existing = await db.execute(select(User).where(User.sub == body.username))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already taken")

    count = (await db.execute(select(func.count()).select_from(User))).scalar_one()
    role = Role.admin if count == 0 else Role.editor

    now = datetime.now(timezone.utc)
    user = User(
        sub=body.username,
        username=body.username,
        email=body.email,
        role=role.value,
        password_hash=pwd_context.hash(body.password),
        created_at=now,
        last_login=now,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)

    token = create_access_token({
        "sub": user.sub,
        "username": user.username,
        "email": user.email,
        "role": user.role,
    })

    return AuthResponse(
        access_token=token,
        user=UserInfo(sub=user.sub, username=user.username, email=user.email, role=user.role),
    )


@router.post("/login", response_model=AuthResponse)
@limiter.limit("10/minute")
async def login(
    request: Request,
    body: LoginRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    body.username = await _normalise_username(body.username, db)
    result = await db.execute(select(User).where(User.sub == body.username))
    user = result.scalar_one_or_none()

    if not user or not user.password_hash or not pwd_context.verify(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    user.last_login = datetime.now(timezone.utc)

    token = create_access_token({
        "sub": user.sub,
        "username": user.username,
        "email": user.email,
        "role": user.role,
    })

    settings = await get_all_settings(db)
    session_lifetime_days = int(settings.get("session_lifetime_days", 30))

    return AuthResponse(
        access_token=token,
        session_lifetime_days=session_lifetime_days,
        user=UserInfo(sub=user.sub, username=user.username, email=user.email, role=user.role),
    )


@router.put("/password", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    body: PasswordChangeRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(select(User).where(User.sub == current_user.sub))
    user = result.scalar_one_or_none()
    # Use a generic error to avoid revealing whether the account exists
    if not user or not user.password_hash or not pwd_context.verify(body.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")

    min_len = await _get_min_password_length(db)
    _check_password_length(body.new_password, min_len)

    user.password_hash = pwd_context.hash(body.new_password)
    await db.flush()


# ─── OIDC Schemas ──────────────────────────────────────────────────────────

class OIDCConfigResponse(BaseModel):
    enabled: bool
    client_id: str
    provider_url: str
    scopes: str
    display_name: str


class OIDCCallbackRequest(BaseModel):
    code: str
    redirect_uri: str


# ─── OIDC Routes ───────────────────────────────────────────────────────────

@router.get("/oidc/config", response_model=OIDCConfigResponse)
async def oidc_config(db: AsyncSession = Depends(get_db)) -> OIDCConfigResponse:
    """Public endpoint: returns OIDC configuration for the login page (no secret)."""
    cfg = await get_oidc_config(db)
    return OIDCConfigResponse(
        enabled=cfg["enabled"],
        client_id=cfg["client_id"],
        provider_url=cfg["provider_url"],
        scopes=cfg["scopes"],
        display_name=cfg["display_name"],
    )


@router.post("/oidc/callback", response_model=AuthResponse)
async def oidc_callback(
    body: OIDCCallbackRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    """Exchange an OIDC authorisation code for a local JWT."""
    cfg = await get_oidc_config(db)

    if not cfg["enabled"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="OIDC not enabled")
    if not cfg["provider_url"] or not cfg["client_id"] or not cfg["client_secret"]:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="OIDC not fully configured")

    provider_url = cfg["provider_url"].rstrip("/")

    disco_url = f"{provider_url}/.well-known/openid-configuration"

    async with httpx.AsyncClient(timeout=15.0) as client:
        # Fetch OIDC discovery document
        try:
            disco_res = await client.get(disco_url)
            if disco_res.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"OIDC discovery returned HTTP {disco_res.status_code} for {disco_url}",
                )
            ct = disco_res.headers.get("content-type", "")
            if "json" not in ct:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"OIDC discovery returned non-JSON ({ct}) for {disco_url}. Check provider URL.",
                )
            disco: dict = disco_res.json()
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"OIDC discovery failed for {disco_url}: {exc}",
            )

        # Exchange authorisation code for tokens
        try:
            token_res = await client.post(
                disco["token_endpoint"],
                data={
                    "grant_type": "authorization_code",
                    "code": body.code,
                    "redirect_uri": body.redirect_uri,
                    "client_id": cfg["client_id"],
                    "client_secret": cfg["client_secret"],
                },
            )
            token_res.raise_for_status()
            tokens: dict = token_res.json()
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Token exchange failed: {exc}",
            )

        # Fetch userinfo
        try:
            userinfo_res = await client.get(
                disco["userinfo_endpoint"],
                headers={"Authorization": f"Bearer {tokens.get('access_token', '')}"},
            )
            userinfo_res.raise_for_status()
            userinfo: dict = userinfo_res.json()
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Userinfo fetch failed: {exc}",
            )

    # Build local identity from userinfo claims
    oidc_sub = f"oidc_{userinfo['sub']}"
    email: str | None = userinfo.get("email")
    raw_username = (
        userinfo.get("preferred_username")
        or (email.split("@")[0] if email else None)
        or oidc_sub
    )
    # Sanitise to safe characters, max 50
    username = re.sub(r"[^a-zA-Z0-9._-]", "_", raw_username)[:50]

    # Find or create user
    result = await db.execute(select(User).where(User.sub == oidc_sub))
    user = result.scalar_one_or_none()
    now = datetime.now(timezone.utc)

    if user is None:
        count = (await db.execute(select(func.count()).select_from(User))).scalar_one()
        role = Role.admin if count == 0 else Role.editor
        user = User(
            sub=oidc_sub,
            username=username,
            email=email,
            role=role.value,
            password_hash=None,
            created_at=now,
            last_login=now,
        )
        db.add(user)
        await db.flush()
        await db.refresh(user)
    else:
        user.last_login = now
        if email:
            user.email = email
        await db.flush()
        await db.refresh(user)

    token = create_access_token({
        "sub": user.sub,
        "username": user.username,
        "email": user.email,
        "role": user.role,
    })

    settings = await get_all_settings(db)
    session_lifetime_days = int(settings.get("session_lifetime_days", 30))

    return AuthResponse(
        access_token=token,
        session_lifetime_days=session_lifetime_days,
        user=UserInfo(sub=user.sub, username=user.username, email=user.email, role=user.role),
    )
