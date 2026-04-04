"""add user preferences (theme, accent_color)

Revision ID: 0008_user_preferences
Revises: 0007_case_insensitive
Create Date: 2026-04-04 00:00:00.000000
"""
from typing import Sequence, Union
import sqlalchemy as sa
from alembic import op

revision: str = "0008_user_preferences"
down_revision: Union[str, None] = "0007_case_insensitive"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("theme", sa.String(20), nullable=True))
    op.add_column("users", sa.Column("accent_color", sa.String(20), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "accent_color")
    op.drop_column("users", "theme")
