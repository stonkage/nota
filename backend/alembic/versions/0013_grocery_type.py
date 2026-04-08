"""add grocery item type

Revision ID: 0013_grocery_type
Revises: 0012_oidc_settings
Create Date: 2026-04-09 00:00:00.000000
"""
from typing import Sequence, Union
from alembic import op

revision: str = "0013_grocery_type"
down_revision: Union[str, None] = "0012_oidc_settings"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE itemtype ADD VALUE IF NOT EXISTS 'grocery'")


def downgrade() -> None:
    # PostgreSQL does not support removing enum values
    pass
