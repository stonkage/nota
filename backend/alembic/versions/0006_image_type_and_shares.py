"""add image item type and item_shares table

Revision ID: 0006_image_shares
Revises: 0005_trashed
Create Date: 2025-01-06 00:00:00.000000
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0006_image_shares"
down_revision: Union[str, None] = "0005_trashed"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add 'image' to the itemtype enum
    op.execute("ALTER TYPE itemtype ADD VALUE IF NOT EXISTS 'image'")

    # item_shares: tracks which users can access an item they don't own
    op.create_table(
        "item_shares",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("item_id", sa.Integer(), sa.ForeignKey("items.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("can_edit", sa.Boolean(), nullable=False, server_default="true"),
        sa.UniqueConstraint("item_id", "user_id", name="uq_item_shares"),
    )
    op.create_index("ix_item_shares_user_id", "item_shares", ["user_id"])
    op.create_index("ix_item_shares_item_id", "item_shares", ["item_id"])


def downgrade() -> None:
    op.drop_table("item_shares")
    # PostgreSQL doesn't support removing enum values easily; skip
