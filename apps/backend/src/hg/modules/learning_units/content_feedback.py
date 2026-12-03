"""Feedback de contenido por unit (UR-05).

Sirve para saber qué contenido se entiende y es útil, nunca para evaluar personas.
La fila no lleva ``user_id``: ``respondent_hash`` es un HMAC de persona + unit
canónica y solo permite que cada persona tenga una respuesta y pueda cambiarla.
``org_id`` existe para el aislamiento RLS y no se reporta.
"""
from __future__ import annotations

import hashlib
import hmac
import uuid
from collections import defaultdict
from datetime import date, datetime, time, timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from hg.modules.identity.models import User
from hg.modules.learning_units.completion import (
    canonical_unit_id,
    completed_canonical_by_users,
    unit_successors,
)
from hg.modules.learning_units.models import LearningUnit, UnitContentFeedback
from hg.modules.learning_units.schemas import (
    ContentFeedbackComment,
    ContentFeedbackIn,
    ContentFeedbackSummaryItem,
)


def respondent_hash(secret: str, user_id: uuid.UUID, canonical_id: uuid.UUID) -> str:
    return hmac.new(secret.encode(), f"{user_id}:{canonical_id}".encode(), hashlib.sha256).hexdigest()


def has_completed(db: Session, user: User, unit_id: uuid.UUID) -> bool:
    """¿Completó la unit, o su versión legacy / su reemplazo?"""
    canonical = canonical_unit_id(unit_successors(db), unit_id)
    return canonical in completed_canonical_by_users(db, [user.id])[user.id]


def find_own(db: Session, secret: str, user: User, unit_id: uuid.UUID) -> UnitContentFeedback | None:
    """Respuesta propia. Busca también bajo las units que ``unit_id`` reemplazó: si la
    persona respondió antes del reemplazo, esa fila tiene el hash de la unit vieja."""
    successors = unit_successors(db)
    canonical = canonical_unit_id(successors, unit_id)
    ids = [canonical, *(old for old, new in successors.items() if new == canonical)]
    hashes = [respondent_hash(secret, user.id, i) for i in ids]
    return db.scalar(
        select(UnitContentFeedback)
        .where(UnitContentFeedback.unit_id.in_(ids), UnitContentFeedback.respondent_hash.in_(hashes))
        .order_by(UnitContentFeedback.updated_at.desc())
        .limit(1)
    )


def save_own(
    db: Session, secret: str, user: User, unit_id: uuid.UUID, body: ContentFeedbackIn
) -> UnitContentFeedback:
    """Upsert por (unit canónica, hash). Sólo flush (ver invariante del commit)."""
    canonical = canonical_unit_id(unit_successors(db), unit_id)
    digest = respondent_hash(secret, user.id, canonical)
    previous = find_own(db, secret, user, unit_id)
    if previous is not None and previous.unit_id != canonical:
        # Respondida antes de que reemplazaran la unit: se muda a la vigente.
        db.delete(previous)
        db.flush()
    values = body.model_dump()
    row_id = db.execute(
        pg_insert(UnitContentFeedback)
        .values(id=uuid.uuid4(), org_id=user.org_id, unit_id=canonical, respondent_hash=digest, **values)
        .on_conflict_do_update(
            constraint="uq_unit_content_feedback_respondent", set_={**values, "updated_at": func.now()}
        )
        .returning(UnitContentFeedback.id)
    ).scalar_one()
    row = db.get(UnitContentFeedback, row_id, populate_existing=True)
    assert row is not None  # recién escrita en esta transacción
    return row


def summary(
    db: Session,
    *,
    dimension_code: str | None = None,
    level_code: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
) -> list[ContentFeedbackSummaryItem]:
    """Agregado por unit canónica, peor ``% útil`` primero (sin respuestas de utilidad,
    al final). Sin org ni hash: lo consume solo superadmin."""
    query = select(UnitContentFeedback).order_by(UnitContentFeedback.updated_at.desc())
    if date_from is not None:
        query = query.where(UnitContentFeedback.updated_at >= datetime.combine(date_from, time.min))
    if date_to is not None:
        query = query.where(
            UnitContentFeedback.updated_at < datetime.combine(date_to + timedelta(days=1), time.min)
        )
    successors = unit_successors(db)
    rows: dict[uuid.UUID, list[UnitContentFeedback]] = defaultdict(list)
    for row in db.scalars(query):
        if row.understood is None and row.useful is None and row.comment is None:
            continue  # deseleccionó todo: no es una respuesta
        rows[canonical_unit_id(successors, row.unit_id)].append(row)
    if not rows:
        return []

    units = select(LearningUnit).where(LearningUnit.id.in_(rows))
    if dimension_code:
        units = units.where(LearningUnit.dimension_code == dimension_code)
    if level_code:
        units = units.where(LearningUnit.level_code == level_code)

    items = [
        ContentFeedbackSummaryItem(
            unit_id=u.id,
            slug=u.slug,
            title=u.title,
            dimension_code=u.dimension_code,
            level_code=u.level_code,
            pillar_code=u.pillar_code,
            unit_number=u.unit_number,
            responses=len(rows[u.id]),
            understood_yes=sum(r.understood is True for r in rows[u.id]),
            understood_no=sum(r.understood is False for r in rows[u.id]),
            useful_yes=sum(r.useful is True for r in rows[u.id]),
            useful_no=sum(r.useful is False for r in rows[u.id]),
            comments=[
                ContentFeedbackComment(text=r.comment, date=r.updated_at.date()) for r in rows[u.id] if r.comment
            ],
        )
        for u in db.scalars(units)
    ]

    def useful_rate(i: ContentFeedbackSummaryItem) -> float:
        total = i.useful_yes + i.useful_no
        return i.useful_yes / total if total else 2.0

    return sorted(items, key=lambda i: (useful_rate(i), -i.responses, i.title))
