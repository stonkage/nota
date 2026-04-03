"""add case_insensitive_usernames setting

Revision ID: 0007_case_insensitive
Revises: 0006_image_shares
Create Date: 2025-01-07 00:00:00.000000
"""
from typing import Sequence, Union
from alembic import op

revision: str = "0007_case_insensitive"
down_revision: Union[str, None] = "0006_image_shares"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "INSERT INTO app_settings (key, value) VALUES ('case_insensitive_usernames', 'true') "
        "ON CONFLICT (key) DO NOTHING"
    )


def downgrade() -> None:
    op.execute("DELETE FROM app_settings WHERE key = 'case_insensitive_usernames'")
