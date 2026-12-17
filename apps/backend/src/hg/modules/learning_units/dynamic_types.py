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

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, TypeAdapter, model_validator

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


# ─────────────────────────── Clasificar: sort_cards y game/sort (UR-12) ───────────────────────────


class Card(BaseModel):
    text: Line
    answer: int = Field(ge=0)  # índice en `labels` / `categories`
    explanation: Line


def _check_answers(cards: list[Card], groups: int) -> None:
    for n, card in enumerate(cards, start=1):
        if card.answer >= groups:
            raise ValueError(f"la tarjeta {n} tiene answer={card.answer} y solo hay {groups} grupos (0 a {groups - 1})")


class SortCardsConfig(DynamicConfig):
    labels: list[Short] = Field(min_length=2, max_length=2)
    cards: list[Card] = Field(min_length=3, max_length=8)

    @model_validator(mode="after")
    def _answers(self) -> SortCardsConfig:
        _check_answers(self.cards, len(self.labels))
        return self


class SortAnswer(DynamicAnswer):
    answers: list[int]


def _grade_cards(cards: list[Card], groups: int, answers: list[int]) -> int:
    if len(answers) != len(cards) or any(not 0 <= a < groups for a in answers):
        raise AnswerError("hace falta un grupo válido por tarjeta")
    return sum(a == card.answer for a, card in zip(answers, cards, strict=True))


def _evaluate_sort(c: SortCardsConfig, a: SortAnswer) -> dict[str, Any]:
    score = _grade_cards(c.cards, len(c.labels), a.answers)
    return {"answers": a.answers, "score": score, "total": len(c.cards)}


# ─────────────────────────── Mini juegos ───────────────────────────
# Se guarda solo la mejor marca propia: ni las respuestas ni el tiempo, y sin rankings.


class GameConfig(DynamicConfig):
    title: Short
    timed: bool = False


class SortGameConfig(GameConfig):
    mechanic: Literal["sort"]
    categories: list[Short] = Field(min_length=2, max_length=4)
    cards: list[Card] = Field(min_length=3, max_length=12)

    @model_validator(mode="after")
    def _answers(self) -> SortGameConfig:
        _check_answers(self.cards, len(self.categories))
        return self


def _evaluate_game(c: SortGameConfig, a: SortAnswer) -> dict[str, Any]:
    score = _grade_cards(c.cards, len(c.categories), a.answers)
    return {"score": score, "total": len(c.cards), "best": score}


DYNAMICS: dict[str, Dynamic] = {
    "sort_cards": Dynamic(TypeAdapter(SortCardsConfig), SortAnswer, _evaluate_sort),
    "game": Dynamic(TypeAdapter(SortGameConfig), SortAnswer, _evaluate_game),
    "respiro": Dynamic(TypeAdapter(RespiroConfig)),
}
