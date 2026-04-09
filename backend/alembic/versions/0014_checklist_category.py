"""add category to checklist_items

Revision ID: 0014
Revises: 0013
Create Date: 2026-04-05
"""
from alembic import op
import sqlalchemy as sa

revision = "0014"
down_revision = "0013_grocery_type"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "checklist_items",
        sa.Column("category", sa.String(100), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("checklist_items", "category")
