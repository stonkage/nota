"""add display_name, avatar to users; add app_settings table

Revision ID: 0004_user_profile
Revises: 0003_add_labels
Create Date: 2025-01-04 00:00:00.000000
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004_user_profile"
down_revision: Union[str, None] = "0003_add_labels"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("display_name", sa.String(255), nullable=True))
    op.add_column("users", sa.Column("avatar", sa.Text(), nullable=True))

    op.create_table(
        "app_settings",
        sa.Column("key", sa.String(100), primary_key=True),
        sa.Column("value", sa.Text(), nullable=True),
    )
    op.execute("INSERT INTO app_settings (key, value) VALUES ('min_password_length', '8')")


def downgrade() -> None:
    op.drop_column("users", "display_name")
    op.drop_column("users", "avatar")
    op.drop_table("app_settings")
