"""Add random wishlist display order

Revision ID: j9c0d1e2f3g5
Revises: i8b9c0d1e2f4
Create Date: 2026-11-30 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = "j9c0d1e2f3g5"
down_revision = "i8b9c0d1e2f4"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("user", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("random_order_enabled", sa.Boolean(), nullable=False, server_default=sa.false())
        )


def downgrade():
    with op.batch_alter_table("user", schema=None) as batch_op:
        batch_op.drop_column("random_order_enabled")
