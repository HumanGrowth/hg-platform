"""Bloques interactivos: dinámicas, Respiro y mini juegos (ADR-0019, opción A).

Acá viven la validación de la ``config`` y el guardado de respuestas. Qué tipos existen y
qué forma tienen está en ``dynamic_types.py``.

``config`` se valida al escribir (importador y CMS) y otra vez al leer: una fila inválida
llega al player como ``config: null`` y muestra un error discreto, nunca rompe la unit.

La ``config`` viaja completa, con respuestas y explicaciones: el feedback es inmediato,
tarjeta por tarjeta, y nada de esto se usa para evaluar a la persona. La nota que se
guarda la calcula siempre el servidor.

Privacidad: las respuestas las lee solo su dueño. Ninguna consulta de líderes, RRHH ni
analytics usa ``interactive_block_responses``.
"""
from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime
from typing import Any

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from hg.modules.identity.models import User
from hg.modules.learning_units.dynamic_types import DYNAMICS, AnswerError
from hg.modules.learning_units.models import (
    DYNAMIC_BLOCK_TYPES,
    InteractiveBlockResponse,
    LearningUnit,
    SavedTip,
    UnitBlock,
)

log = logging.getLogger("hg.learning_units.interactive")

# Siempre opcionales, aunque el contenido diga otra cosa.
NEVER_REQUIRED = frozenset({"respiro", "game"})
_BLOCK_KEYS = frozenset({"type", "required", "position"})


# ─────────────────────────── Config: validar al escribir y al leer ───────────────────────────


def is_dynamic(block_type: object) -> bool:
    return block_type in DYNAMIC_BLOCK_TYPES


def split_flat_block(block: dict[str, Any]) -> dict[str, Any]:
    """Los campos de contenido de un bloque del ``unit.json``, que van planos."""
    return {k: v for k, v in block.items() if k not in _BLOCK_KEYS}


def validate_config(block_type: str, config: object) -> dict[str, Any]:
    """``config`` normalizada, lista para guardar. Levanta ``ValueError`` con un mensaje
    legible si el tipo no está implementado o la forma es inválida."""
    dynamic = DYNAMICS.get(block_type)
    if dynamic is None:
        raise ValueError(f"tipo de bloque no soportado: {block_type!r}")
    try:
        model = dynamic.config.validate_python(config)
    except ValidationError as exc:
        err = exc.errors()[0]
        where = ".".join(str(p) for p in err["loc"])
        raise ValueError(f"{block_type}: {where + ': ' if where else ''}{err['msg']}") from exc
    return dynamic.config.dump_python(model, mode="json", by_alias=True, exclude_none=True)  # type: ignore[no-any-return]


def readable_config(block_type: str, config: object, unit_block_id: uuid.UUID) -> dict[str, Any] | None:
    """La ``config`` si sigue siendo válida; si no, ``None`` (y un warning)."""
    try:
        return validate_config(block_type, config)
    except ValueError as exc:
        log.warning("config inválida en el bloque %s: %s", unit_block_id, exc)
        return None


# ─────────────────────────── Respuestas ───────────────────────────


def last_response(db: Session, user: User, unit_block: UnitBlock) -> InteractiveBlockResponse | None:
    return db.scalar(
        select(InteractiveBlockResponse)
        .where(
            InteractiveBlockResponse.user_id == user.id,
            InteractiveBlockResponse.unit_block_id == unit_block.id,
        )
        .order_by(InteractiveBlockResponse.created_at.desc())
        .limit(1)
    )


def save_answer(
    db: Session, user: User, unit: LearningUnit, unit_block: UnitBlock, raw_config: object, raw_answer: object
) -> dict[str, Any]:
    """Valida, evalúa y guarda la respuesta. Devuelve lo guardado. Solo hace flush."""
    block_type = unit_block.block_type.value
    dynamic = DYNAMICS.get(block_type)
    if dynamic is None or dynamic.answer is None or dynamic.evaluate is None:
        raise AnswerError("este bloque no guarda respuestas")
    try:
        config = dynamic.config.validate_python(raw_config)
        answer = dynamic.answer.model_validate(raw_answer)
    except ValidationError as exc:
        raise AnswerError(exc.errors()[0]["msg"]) from exc
    payload = dynamic.evaluate(config, answer)

    if dynamic.to_action_plan:
        _save_to_action_plan(db, user, unit, unit_block, payload["tip_text"])
        return payload

    previous = None if dynamic.history else last_response(db, user, unit_block)
    if previous is None:
        db.add(InteractiveBlockResponse(
            org_id=user.org_id, user_id=user.id, unit_block_id=unit_block.id, payload=payload,
            # `now()` de Postgres es la hora de la transacción: dos respuestas en la misma
            # quedarían empatadas y el historial necesita orden.
            created_at=datetime.now(UTC),
        ))
    else:
        payload = keep_best(previous.payload, payload)
        previous.payload = payload
        previous.updated_at = datetime.now(UTC)
    db.flush()
    return payload


def keep_best(previous: dict[str, Any], current: dict[str, Any]) -> dict[str, Any]:
    """Arrastra la mejor marca propia. Si el juego cambió de tamaño, la marca vieja no es
    comparable y se descarta."""
    if "best" not in current:
        return current
    old = previous.get("best")
    comparable = old is not None and previous.get("total") == current.get("total")
    if not comparable:
        return current
    pick = min if current.get("lower_is_better") else max
    return {**current, "best": pick(old, current["best"])}


def _save_to_action_plan(
    db: Session, user: User, unit: LearningUnit, unit_block: UnitBlock, tip_text: str
) -> None:
    """Un compromiso pendiente por bloque: repetirlo lo reescribe. Si ya lo marcó como
    hecho, queda en su historial y se crea uno nuevo."""
    tip = db.scalar(
        select(SavedTip).where(
            SavedTip.user_id == user.id, SavedTip.block_id == unit_block.block_id,
            SavedTip.source == "commitment", SavedTip.is_completed.is_(False),
        ).limit(1)
    )
    if tip is None:
        db.add(SavedTip(
            org_id=user.org_id, user_id=user.id, learning_unit_id=unit.id, block_id=unit_block.block_id,
            tip_text=tip_text, source="commitment", dimension_code=unit.dimension_code,
        ))
    else:
        tip.tip_text = tip_text
    db.flush()
