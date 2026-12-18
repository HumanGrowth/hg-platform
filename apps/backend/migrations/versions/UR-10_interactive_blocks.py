"""UR-10 bloques interactivos: dinámicas, Respiro y mini juegos (ADR-0019, opción A)

- ``unit_block_type`` += los 11 tipos de dinámica.
- ``interactive_blocks``: contenido global (sin RLS, como el resto de los bloques):
  ``type`` + ``config JSONB``, validado por Pydantic al escribir y al leer.
- ``interactive_block_responses``: lo que responde la persona, solo en los tipos que
  guardan algo. ``org_id`` + RLS ``tenant_isolation``. Sin UNIQUE por persona y bloque:
  ``spectrum`` guarda una fila por respuesta (historial privado).

``ADD VALUE`` no corre dentro de una transacción, de ahí el ``autocommit_block``.

Downgrade: se borran los bloques de estos tipos (su progreso y sus respuestas caen en
cascada) y las dos tablas. Postgres no permite quitar valores de un enum: quedan sin uso.

Revision ID: ur10interactive
Revises: ur05contentfeedback
Create Date: 2026-12-17 00:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "ur10interactive"
down_revision: str | None = "ur05contentfeedback"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TYPES = (
    "commitment", "predict_reveal", "scenario", "sort_cards", "reframe", "dialogue",
    "perspective", "spectrum", "teach_back", "respiro", "game",
)
_CONTENT = "interactive_blocks"
_RESPONSES = "interactive_block_responses"


def upgrade() -> None:
    with op.get_context().autocommit_block():
        for value in _TYPES:
            op.execute(f"ALTER TYPE unit_block_type ADD VALUE IF NOT EXISTS '{value}'")

    op.create_table(
        _CONTENT,
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("type", postgresql.ENUM(name="unit_block_type", create_type=False), nullable=False),
        sa.Column("config", postgresql.JSONB(), nullable=False),
    )
    op.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE ON {_CONTENT} TO hg_app, hg_superadmin")

    op.create_table(
        _RESPONSES,
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("org_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("unit_block_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["org_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["unit_block_id"], ["unit_blocks.id"], ondelete="CASCADE"),
    )
    op.create_index(f"ix_{_RESPONSES}_org_id", _RESPONSES, ["org_id"])
    op.create_index(f"ix_{_RESPONSES}_unit_block_id", _RESPONSES, ["unit_block_id"])
    op.create_index(f"ix_{_RESPONSES}_user_block", _RESPONSES, ["user_id", "unit_block_id", "created_at"])

    op.execute(f"ALTER TABLE {_RESPONSES} ENABLE ROW LEVEL SECURITY")
    op.execute(f"ALTER TABLE {_RESPONSES} FORCE ROW LEVEL SECURITY")
    op.execute(
        f"CREATE POLICY tenant_isolation ON {_RESPONSES} "
        "USING (org_id = current_setting('app.current_org_id', true)::uuid) "
        "WITH CHECK (org_id = current_setting('app.current_org_id', true)::uuid)"
    )
    op.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE ON {_RESPONSES} TO hg_app, hg_superadmin")


def downgrade() -> None:
    types = ", ".join(f"'{t}'" for t in _TYPES)
    op.execute(f"DROP TABLE IF EXISTS {_RESPONSES} CASCADE")
    op.execute(f"DELETE FROM unit_blocks WHERE block_type::text IN ({types})")
    op.execute(f"DROP TABLE IF EXISTS {_CONTENT} CASCADE")
