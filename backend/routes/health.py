"""
routes/health.py — GET /health (no auth required — Traefik health probes).
"""

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app_settings import get_all_settings
from database import get_db

router = APIRouter(tags=["health"])


@router.get("/health")
async def health_check(db: AsyncSession = Depends(get_db)) -> dict[str, str]:
    try:
        await db.execute(text("SELECT 1"))
        db_status = "connected"
    except Exception:
        db_status = "error"

    return {"status": "ok", "db": db_status}


@router.get("/settings/public")
async def public_settings(db: AsyncSession = Depends(get_db)) -> dict:
    """Public read-only settings (no auth required)."""
    s = await get_all_settings(db)
    raw = s.get("grocery_categories", "")
    categories = [c.strip() for c in raw.split(",") if c.strip()]
    return {"grocery_categories": categories}
