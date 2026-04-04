"""add session_lifetime_days app setting

Revision ID: 0009_session_lifetime
Revises: 0008_user_preferences
Create Date: 2026-04-05 00:00:00.000000
"""
from typing import Sequence, Union
from alembic import op

revision: str = "0009_session_lifetime"
down_revision: Union[str, None] = "0008_user_preferences"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "INSERT INTO app_settings (key, value) VALUES ('session_lifetime_days', '30') "
        "ON CONFLICT (key) DO NOTHING"
    )


def downgrade() -> None:
    op.execute("DELETE FROM app_settings WHERE key = 'session_lifetime_days'")
