"""Tipos de dinámica implementados (ADR-0019): la forma de su ``config``, la de su
respuesta y cómo se evalúa.

Un tipo está **implementado** si tiene su entrada en :data:`DYNAMICS`. Agregar uno es
agregar esa entrada y su vista en el frontend (``blocks/dynamics/``). Un tipo sin entrada
lo rechazan el importador y el CMS.
"""
from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, TypeAdapter

Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Line = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
Paragraph = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=600)]


class DynamicConfig(BaseModel):
    """Base de la ``config`` de cada tipo. Las claves desconocidas se ignoran, igual que
    en el resto del ``unit.json``."""

    model_config = ConfigDict(populate_by_name=True)

    eyebrow: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] | None = None


class DynamicAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")


class AnswerError(ValueError):
    """La respuesta no corresponde a la ``config`` del bloque (→ 422)."""


@dataclass(frozen=True)
class Dynamic:
    config: TypeAdapter[Any]
    # Sin ``answer`` no se guarda nada: el bloque se completa con ``/complete``.
    answer: type[DynamicAnswer] | None = None
    # (config, respuesta) → lo que se guarda. Levanta :class:`AnswerError`.
    evaluate: Callable[[Any, Any], dict[str, Any]] | None = None
    # Una fila por respuesta en vez de pisar la anterior.
    history: bool = False
    # Va al plan de acción (``saved_tips``) y no a las respuestas.
    to_action_plan: bool = False


# ─────────────────────────── Respiro (UR-11) ───────────────────────────
# Solo completitud: no guarda respuestas ni registra cómo se sintió la persona.


class BreathConfig(DynamicConfig):
    kind: Literal["breath"]
    pattern: Literal["box", "double_sigh", "slow"]
    cycles: int = Field(ge=2, le=6)


class ContemplationConfig(DynamicConfig):
    kind: Literal["contemplation"]
    question: Line
    seconds: int = Field(ge=30, le=120)
    audio_url: Annotated[str, StringConstraints(pattern=r"^https://\S+$", max_length=500)] | None = None


class GroundingConfig(DynamicConfig):
    """Cuenta regresiva por los sentidos: con 5 pasos, 5-4-3-2-1."""

    kind: Literal["grounding"]
    steps: list[Line] = Field(min_length=3, max_length=5)


class RehearsalStep(BaseModel):
    title: Short
    prompt: Line


class RehearsalConfig(DynamicConfig):
    kind: Literal["rehearsal"]
    steps: list[RehearsalStep] = Field(min_length=2, max_length=3)


RespiroConfig = Annotated[
    BreathConfig | ContemplationConfig | GroundingConfig | RehearsalConfig, Field(discriminator="kind")
]


DYNAMICS: dict[str, Dynamic] = {
    "respiro": Dynamic(TypeAdapter(RespiroConfig)),
}
