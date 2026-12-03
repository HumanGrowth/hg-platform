"""UR-05 cierre de units (Hugie) y feedback de contenido

- ``learning_units.closing_message`` (≤ 400) y ``learning_units.title_emphasis``
  (≤ 40): contenido que viene del ``unit.json``. Nullable, sin backfill.
- Tabla ``unit_content_feedback``: si una unit se entendió y sirvió. **Sin
  ``user_id``**: ``respondent_hash`` es un HMAC que solo permite una respuesta por
  persona y unit. ``org_id`` existe únicamente para el aislamiento RLS.

Revision ID: ur05contentfeedback
Revises: nt01notifprefs
Create Date: 2026-12-02 00:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "ur05contentfeedback"
down_revision: str | None = "nt01notifprefs"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TABLE = "unit_content_feedback"


def upgrade() -> None:
    op.add_column("learning_units", sa.Column("closing_message", sa.Text(), nullable=True))
    op.add_column("learning_units", sa.Column("title_emphasis", sa.Text(), nullable=True))
    op.create_check_constraint(
        "ck_learning_units_closing_message_len", "learning_units", "char_length(closing_message) <= 400"
    )
    op.create_check_constraint(
        "ck_learning_units_title_emphasis_len", "learning_units", "char_length(title_emphasis) <= 40"
    )

    op.create_table(
        _TABLE,
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("org_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("unit_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("respondent_hash", sa.CHAR(64), nullable=False),
        sa.Column("understood", sa.Boolean(), nullable=True),
        sa.Column("useful", sa.Boolean(), nullable=True),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["org_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["unit_id"], ["learning_units.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("unit_id", "respondent_hash", name="uq_unit_content_feedback_respondent"),
        sa.CheckConstraint("char_length(comment) <= 500", name="ck_unit_content_feedback_comment_len"),
    )
    op.create_index("ix_unit_content_feedback_org_id", _TABLE, ["org_id"])

    op.execute(f"ALTER TABLE {_TABLE} ENABLE ROW LEVEL SECURITY")
    op.execute(f"ALTER TABLE {_TABLE} FORCE ROW LEVEL SECURITY")
    op.execute(
        f"CREATE POLICY tenant_isolation ON {_TABLE} "
        "USING (org_id = current_setting('app.current_org_id', true)::uuid) "
        "WITH CHECK (org_id = current_setting('app.current_org_id', true)::uuid)"
    )
    op.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE ON {_TABLE} TO hg_app, hg_superadmin")


def downgrade() -> None:
    op.execute(f"DROP TABLE IF EXISTS {_TABLE} CASCADE")
    op.drop_constraint("ck_learning_units_title_emphasis_len", "learning_units", type_="check")
    op.drop_constraint("ck_learning_units_closing_message_len", "learning_units", type_="check")
    op.drop_column("learning_units", "title_emphasis")
    op.drop_column("learning_units", "closing_message")
