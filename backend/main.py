from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database import engine, Base
from routes import auth, health, me, items, admin


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Tables created via Alembic migrations; nothing to do here at startup
    yield


app = FastAPI(
    title="KeepClone API",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Traefik handles domain; ForwardAuth guards all routes
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(me.router)
app.include_router(items.router)
app.include_router(admin.router)
