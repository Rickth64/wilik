"""Add optional guest rating sort and make gift order global

Revision ID: k0d1e2f3g4h6
Revises: j9c0d1e2f3g5
Create Date: 2026-12-01 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = "k0d1e2f3g4h6"
down_revision = "j9c0d1e2f3g5"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("user", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("guest_sort_by_rating_enabled", sa.Boolean(), nullable=False, server_default=sa.false())
        )

    connection = op.get_bind()
    gifts = connection.execute(
        sa.text(
            "SELECT id, owner_id, title, rating, sort_order, price "
            "FROM gift ORDER BY owner_id, id"
        )
    ).fetchall()
    gifts_by_owner = {}
    for gift in gifts:
        gifts_by_owner.setdefault(gift.owner_id, {}).setdefault(gift.rating, []).append(gift)

    updates = []
    for owner_gifts in gifts_by_owner.values():
        ratings = sorted((rating for rating in owner_gifts if rating is not None), reverse=True)
        ratings.append(None)
        order = 0
        for rating in ratings:
            group = owner_gifts.get(rating, [])
            if any(gift.sort_order is not None for gift in group):
                group = sorted(
                    group,
                    key=lambda gift: (
                        gift.sort_order is None,
                        gift.sort_order if gift.sort_order is not None else 0,
                        gift.id,
                    ),
                )
            else:
                group = sorted(
                    group,
                    key=lambda gift: (
                        gift.title.casefold(),
                        gift.price if gift.price is not None else 0,
                        gift.id,
                    ),
                )
            for gift in group:
                updates.append({"id": gift.id, "sort_order": order})
                order += 1

    if updates:
        connection.execute(
            sa.text("UPDATE gift SET sort_order = :sort_order WHERE id = :id"),
            updates,
        )


def downgrade():
    with op.batch_alter_table("user", schema=None) as batch_op:
        batch_op.drop_column("guest_sort_by_rating_enabled")
