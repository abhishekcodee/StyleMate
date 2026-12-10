"""My Wardrobe: extra item colors, wardrobe analyses, and outfit-to-item links

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-10 12:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("wardrobe_items", sa.Column(
        "other_colors", postgresql.JSONB(astext_type=sa.Text()), server_default="[]", nullable=False))

    op.create_table(
        "wardrobe_analyses",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("source", sa.String(length=20), nullable=False),
        sa.Column("item_count", sa.Integer(), nullable=False),
        sa.Column("inventory", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("insights", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("model", sa.String(length=80), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_wardrobe_analyses_user_id"),
                                ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_wardrobe_analyses")),
    )
    op.create_index("ix_wardrobe_analyses_user_created", "wardrobe_analyses", ["user_id", "created_at"])

    op.create_table(
        "outfit_items",
        sa.Column("outfit_id", sa.Uuid(), nullable=False),
        sa.Column("wardrobe_item_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(["outfit_id"], ["outfits.id"], name=op.f("fk_outfit_items_outfit_id"),
                                ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["wardrobe_item_id"], ["wardrobe_items.id"],
                                name=op.f("fk_outfit_items_wardrobe_item_id"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("outfit_id", "wardrobe_item_id", name=op.f("pk_outfit_items")),
    )
    op.create_index(op.f("ix_outfit_items_wardrobe_item_id"), "outfit_items", ["wardrobe_item_id"])

    # Link looks made before this change to the owned items they show, when those items still exist.
    op.execute("""
        INSERT INTO outfit_items (outfit_id, wardrobe_item_id)
        SELECT DISTINCT o.id, w.id
        FROM outfits o
        CROSS JOIN LATERAL jsonb_array_elements(o.details -> 'pieces') AS p(piece)
        JOIN wardrobe_items w ON w.id::text = p.piece ->> 'wardrobe_item_id' AND w.user_id = o.user_id
    """)


def downgrade() -> None:
    op.drop_index(op.f("ix_outfit_items_wardrobe_item_id"), table_name="outfit_items")
    op.drop_table("outfit_items")
    op.drop_index("ix_wardrobe_analyses_user_created", table_name="wardrobe_analyses")
    op.drop_table("wardrobe_analyses")
    op.drop_column("wardrobe_items", "other_colors")
