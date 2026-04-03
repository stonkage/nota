import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from database import engine, Base
from routes import auth, health, me, items, admin

limiter = Limiter(key_func=get_remote_address)

_dev = os.environ.get("ENVIRONMENT") == "development"


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Tables created via Alembic migrations; nothing to do here at startup
    yield


app = FastAPI(
    title="KeepClone API",
    version="1.0.0",
    docs_url="/docs" if _dev else None,
    redoc_url="/redoc" if _dev else None,
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# Backend is only called server-to-server from the Next.js proxy.
# Browsers never reach FastAPI directly, so CORS is informational only.
# allow_credentials must not be combined with wildcard origins (CORS spec).
_allowed_origin = os.environ.get("APP_ORIGIN", "http://localhost:3000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[_allowed_origin],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(me.router)
app.include_router(items.router)
app.include_router(admin.router)
