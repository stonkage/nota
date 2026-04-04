"""
app_settings.py — Shared helpers for reading app settings from DB.
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models import AppSetting

_DEFAULTS: dict[str, str] = {
    "min_password_length": "8",
    "auto_archive_completed_lists": "false",
    "trash_retention_days": "30",
    "case_insensitive_usernames": "true",
    "session_lifetime_days": "30",
}


async def get_setting_raw(db: AsyncSession, key: str) -> str:
    result = await db.execute(select(AppSetting).where(AppSetting.key == key))
    s = result.scalar_one_or_none()
    return (s.value if s and s.value is not None else _DEFAULTS.get(key, ""))


async def get_all_settings(db: AsyncSession) -> dict:
    result = await db.execute(select(AppSetting))
    raw: dict[str, str] = {s.key: (s.value or "") for s in result.scalars().all()}

    def _int(key: str) -> int:
        try:
            return max(0, int(raw.get(key, _DEFAULTS.get(key, "0"))))
        except ValueError:
            return int(_DEFAULTS.get(key, "0"))

    return {
        "min_password_length": _int("min_password_length"),
        "auto_archive_completed_lists": raw.get("auto_archive_completed_lists", "false") == "true",
        "trash_retention_days": _int("trash_retention_days"),
        "case_insensitive_usernames": raw.get("case_insensitive_usernames", "true") == "true",
        "session_lifetime_days": _int("session_lifetime_days"),
    }
