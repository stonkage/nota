"""add trashed/trashed_at to items; add auto-archive & trash-retention settings

Revision ID: 0005_trashed
Revises: 0004_user_profile
Create Date: 2025-01-05 00:00:00.000000
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0005_trashed"
down_revision: Union[str, None] = "0004_user_profile"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "items",
        sa.Column("trashed", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.add_column(
        "items",
        sa.Column("trashed_at", sa.DateTime(timezone=True), nullable=True),
    )

    # Migrate existing archived=true items (which were "soft-deleted" to trash)
    # to the new trashed state, and reset archived back to false.
    op.execute(
        "UPDATE items SET trashed = true, trashed_at = NOW(), archived = false WHERE archived = true"
    )

    # New app settings
    op.execute(
        "INSERT INTO app_settings (key, value) VALUES "
        "('auto_archive_completed_lists', 'false'), "
        "('trash_retention_days', '30') "
        "ON CONFLICT (key) DO NOTHING"
    )


def downgrade() -> None:
    op.drop_column("items", "trashed_at")
    op.drop_column("items", "trashed")
