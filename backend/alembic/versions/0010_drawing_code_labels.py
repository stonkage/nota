"""add drawing/code item types, code_language column, user_labels table

Revision ID: 0010_drawing_code_labels
Revises: 0009_session_lifetime
Create Date: 2026-04-05 00:00:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0010_drawing_code_labels"
down_revision: Union[str, None] = "0009_session_lifetime"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add new enum values to itemtype (PostgreSQL requires ALTER TYPE)
    op.execute("ALTER TYPE itemtype ADD VALUE IF NOT EXISTS 'drawing'")
    op.execute("ALTER TYPE itemtype ADD VALUE IF NOT EXISTS 'code'")

    # Add code_language column to items
    op.add_column("items", sa.Column("code_language", sa.String(50), nullable=True))

    # Create user_labels table
    op.create_table(
        "user_labels",
        sa.Column("id", sa.Integer, primary_key=True, index=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("color", sa.String(30), nullable=False, server_default="#fbbc04"),
    )
    op.create_unique_constraint("uq_user_labels_user_name", "user_labels", ["user_id", "name"])


def downgrade() -> None:
    op.drop_table("user_labels")
    op.drop_column("items", "code_language")
    # Note: PostgreSQL does not support removing enum values; downgrade skips that
