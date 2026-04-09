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
    "oidc_enabled": "false",
    "oidc_provider_url": "",
    "oidc_client_id": "",
    "oidc_client_secret": "",
    "oidc_scopes": "openid email profile",
    "oidc_display_name": "SSO",
    "grocery_categories": "",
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
        "oidc_enabled": raw.get("oidc_enabled", "false") == "true",
        "oidc_provider_url": raw.get("oidc_provider_url", ""),
        "oidc_client_id": raw.get("oidc_client_id", ""),
        "oidc_client_secret": raw.get("oidc_client_secret", ""),
        "oidc_scopes": raw.get("oidc_scopes", "") or "openid email profile",
        "oidc_display_name": raw.get("oidc_display_name", "") or "SSO",
        "grocery_categories": raw.get("grocery_categories", ""),
    }


async def get_oidc_config(db: AsyncSession) -> dict:
    """Return OIDC provider settings. Used by auth routes."""
    result = await db.execute(select(AppSetting))
    raw: dict[str, str] = {s.key: (s.value or "") for s in result.scalars().all()}
    return {
        "enabled": raw.get("oidc_enabled", "false") == "true",
        "provider_url": raw.get("oidc_provider_url", ""),
        "client_id": raw.get("oidc_client_id", ""),
        "client_secret": raw.get("oidc_client_secret", ""),
        "scopes": raw.get("oidc_scopes", "") or "openid email profile",
        "display_name": raw.get("oidc_display_name", "") or "SSO",
    }
