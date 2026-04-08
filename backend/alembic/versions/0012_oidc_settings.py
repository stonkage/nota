"""add OIDC app settings keys

Revision ID: 0012_oidc_settings
Revises: 0011_richtext_type
Create Date: 2026-04-09 00:00:00.000000
"""
from typing import Sequence, Union
from alembic import op

revision: str = "0012_oidc_settings"
down_revision: Union[str, None] = "0011_richtext_type"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_OIDC_KEYS = [
    ("oidc_enabled", "false"),
    ("oidc_provider_url", ""),
    ("oidc_client_id", ""),
    ("oidc_client_secret", ""),
    ("oidc_scopes", "openid email profile"),
    ("oidc_display_name", "SSO"),
]


def upgrade() -> None:
    for key, value in _OIDC_KEYS:
        op.execute(
            f"INSERT INTO app_settings (key, value) VALUES ('{key}', '{value}') "
            f"ON CONFLICT (key) DO NOTHING"
        )


def downgrade() -> None:
    for key, _ in _OIDC_KEYS:
        op.execute(f"DELETE FROM app_settings WHERE key = '{key}'")
