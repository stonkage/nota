"""convert grocery items to list type

Revision ID: 0015
Revises: 0014
Create Date: 2026-04-13
"""
from alembic import op

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Convert any grocery items to regular lists
    op.execute("UPDATE items SET item_type = 'list' WHERE item_type = 'grocery'")
    # Note: the 'grocery' enum value cannot be removed from PostgreSQL without
    # recreating the type, so we leave it in the DB schema but the application
    # no longer creates or surfaces items of this type.


def downgrade() -> None:
    pass
