"""add richtext item type

Revision ID: 0011_richtext_type
Revises: 0010_drawing_code_labels
Create Date: 2026-04-05 00:00:00.000000
"""
from typing import Sequence, Union
from alembic import op

revision: str = "0011_richtext_type"
down_revision: Union[str, None] = "0010_drawing_code_labels"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE itemtype ADD VALUE IF NOT EXISTS 'richtext'")


def downgrade() -> None:
    # PostgreSQL does not support removing enum values
    pass
