"""Add site-wide public wishlist navigation setting

Revision ID: l1e2f3g4h5i7
Revises: k0d1e2f3g4h6
Create Date: 2026-11-30 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = "l1e2f3g4h5i7"
down_revision = "k0d1e2f3g4h6"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("app_settings", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "public_all_wishlists_button_enabled",
                sa.Boolean(),
                nullable=False,
                server_default=sa.false(),
            )
        )


def downgrade():
    with op.batch_alter_table("app_settings", schema=None) as batch_op:
        batch_op.drop_column("public_all_wishlists_button_enabled")
