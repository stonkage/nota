"""
conftest.py — Shared test fixtures.

Run with:  docker-compose exec backend pytest
The test suite creates a separate 'keepclone_test' database so it never
touches production data.  All tables are truncated between individual tests
for full isolation.
"""

import asyncio
import os
import re
from typing import AsyncGenerator

# ─── 1. Env vars BEFORE any app module is imported ──────────────────────────
os.environ.setdefault("JWT_SECRET", "test-secret-key-for-pytest-only")

_base_db_url: str = os.environ.get(
    "DATABASE_URL",
    "postgresql+asyncpg://keepclone:keepclone@postgres/keepclone",
)
# Redirect the entire app to a dedicated test database.
TEST_DATABASE_URL: str = os.environ.get(
    "TEST_DATABASE_URL",
    _base_db_url.rsplit("/", 1)[0] + "/keepclone_test",
)
os.environ["DATABASE_URL"] = TEST_DATABASE_URL

# ─── 2. Disable rate limiting BEFORE routes are imported ────────────────────
import limiter as _limiter_mod  # noqa: E402

_limiter_mod.limiter.limit = lambda *args, **kwargs: (lambda f: f)

# ─── 3. App imports (engine is created here using TEST_DATABASE_URL) ─────────
import pytest  # noqa: E402
import asyncpg  # noqa: E402
from httpx import AsyncClient, ASGITransport  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine  # noqa: E402
from sqlalchemy.pool import NullPool  # noqa: E402

from main import app  # noqa: E402
from database import get_db, Base  # noqa: E402

# NullPool avoids cross-event-loop connection reuse between setup and tests.
_test_engine = create_async_engine(TEST_DATABASE_URL, echo=False, poolclass=NullPool)
_TestSession = async_sessionmaker(
    _test_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


# ─── DB bootstrap (sync, runs once per session) ──────────────────────────────

async def _maybe_create_test_db() -> None:
    """Create keepclone_test database if it doesn't already exist."""
    m = re.match(
        r"postgresql\+asyncpg://([^:@]+):([^@]+)@([^/:]+)(?::(\d+))?/",
        _base_db_url,
    )
    if not m:
        return
    user, password, host, port_str = m.groups()
    db_name = TEST_DATABASE_URL.rsplit("/", 1)[1]
    try:
        conn = await asyncpg.connect(
            user=user,
            password=password,
            host=host,
            port=int(port_str) if port_str else 5432,
            database="postgres",
        )
        try:
            await conn.execute(f'CREATE DATABASE "{db_name}"')
        except asyncpg.exceptions.DuplicateDatabaseError:
            pass
        finally:
            await conn.close()
    except Exception as exc:
        print(f"\n[conftest] Warning: could not auto-create test DB: {exc}")


@pytest.fixture(scope="session", autouse=True)
def setup_database() -> None:
    """Create the test database and all tables once per session."""

    async def _setup() -> None:
        await _maybe_create_test_db()
        async with _test_engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    asyncio.run(_setup())
    yield

    async def _teardown() -> None:
        async with _test_engine.begin() as conn:
            await conn.run_sync(Base.metadata.drop_all)

    asyncio.run(_teardown())


# ─── Per-test isolation ───────────────────────────────────────────────────────

@pytest.fixture(autouse=True)
async def clean_tables(setup_database) -> AsyncGenerator[None, None]:
    """Truncate every table after each test so tests are fully isolated."""
    yield
    table_names = ", ".join(
        f'"{t.name}"' for t in reversed(Base.metadata.sorted_tables)
    )
    async with _test_engine.begin() as conn:
        await conn.execute(text(f"TRUNCATE {table_names} RESTART IDENTITY CASCADE"))


# ─── DB dependency override ───────────────────────────────────────────────────

async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
    async with _TestSession() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


app.dependency_overrides[get_db] = _override_get_db


# ─── HTTP client ──────────────────────────────────────────────────────────────

@pytest.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
        headers={"X-Forwarded-For": "127.0.0.1"},
    ) as ac:
        yield ac


# ─── Auth helpers ─────────────────────────────────────────────────────────────

async def _register(client: AsyncClient, username: str, password: str) -> str:
    r = await client.post(
        "/auth/register",
        json={"username": username, "password": password},
    )
    assert r.status_code == 201, r.text
    return r.json()["access_token"]


@pytest.fixture
async def admin_token(client: AsyncClient) -> str:
    """First registered user → admin."""
    return await _register(client, "adminuser", "adminpass123")


@pytest.fixture
async def editor_token(client: AsyncClient, admin_token: str) -> str:
    """Second registered user → editor (admin_token ensures admin exists first)."""
    return await _register(client, "editoruser", "editorpass123")


@pytest.fixture
def auth_headers(admin_token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {admin_token}"}


@pytest.fixture
def editor_headers(editor_token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {editor_token}"}
