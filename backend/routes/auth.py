"""
routes/auth.py — Local registration and login.

POST /auth/register  — create account (first user becomes admin)
POST /auth/login     — validate password, return signed JWT
"""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from passlib.context import CryptContext
from pydantic import BaseModel, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import JWT_EXPIRY_HOURS, Role, create_access_token
from database import get_db
from models import User

router = APIRouter(prefix="/auth", tags=["auth"])
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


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

    @field_validator("password")
    @classmethod
    def password_valid(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        return v


class LoginRequest(BaseModel):
    username: str
    password: str


class UserInfo(BaseModel):
    sub: str
    username: str
    email: str | None
    role: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = JWT_EXPIRY_HOURS * 3600
    user: UserInfo


# ─── Routes ────────────────────────────────────────────────────────────────

@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(
    body: RegisterRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    existing = await db.execute(select(User).where(User.sub == body.username))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already taken")

    # First registered user becomes admin; everyone else starts as viewer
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
async def login(
    body: LoginRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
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

    return AuthResponse(
        access_token=token,
        user=UserInfo(sub=user.sub, username=user.username, email=user.email, role=user.role),
    )
