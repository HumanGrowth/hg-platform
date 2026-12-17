"""Tipos de dinámica implementados (ADR-0019): la forma de su ``config``, la de su
respuesta y cómo se evalúa.

Un tipo está **implementado** si tiene su entrada en :data:`DYNAMICS`. Agregar uno es
agregar esa entrada y su vista en el frontend (``blocks/dynamics/``). Un tipo sin entrada
lo rechazan el importador y el CMS.
"""
from __future__ import annotations

import re
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, TypeAdapter, model_validator

from hg.modules.learning_units.schemas import CitationOut

Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Line = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
Paragraph = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=600)]


def normalize(text: str) -> str:
    """Minúsculas, sin acentos ni puntuación, con un solo espacio entre palabras. Espejo de
    ``normalize`` en ``blocks/dynamics/text.ts``."""
    plain = "".join(ch for ch in unicodedata.normalize("NFD", text.lower()) if not unicodedata.combining(ch))
    return " ".join(re.findall(r"[^\W_]+", plain))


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


class AssociateRound(BaseModel):
    clues: list[Short] = Field(min_length=2, max_length=4)
    answer: Short
    accept_variants: list[Short] = Field(default=[], max_length=10)
    hint: Line | None = None


class AssociatePair(BaseModel):
    left: Short
    right: Short


class AssociateGameConfig(GameConfig):
    """Palabra puente (``rounds``) o pares (``pairs``): uno de los dos."""

    mechanic: Literal["associate"]
    rounds: list[AssociateRound] | None = Field(default=None, min_length=1, max_length=8)
    pairs: list[AssociatePair] | None = Field(default=None, min_length=3, max_length=6)

    @model_validator(mode="after")
    def _one_of(self) -> AssociateGameConfig:
        if (self.rounds is None) == (self.pairs is None):
            raise ValueError("associate lleva `rounds` o `pairs`, uno de los dos")
        return self


class AllocateReference(BaseModel):
    values: list[int]
    source: Line


class AllocateGameConfig(GameConfig):
    mechanic: Literal["allocate"]
    total: int = Field(ge=2, le=1000)
    options: list[Short] = Field(min_length=2, max_length=6)
    reference: AllocateReference

    @model_validator(mode="after")
    def _reference(self) -> AllocateGameConfig:
        values = self.reference.values
        if len(values) != len(self.options) or min(values) < 0 or sum(values) != self.total:
            raise ValueError("reference.values lleva un número por opción y suma `total`")
        return self


AnyGame = Annotated[SortGameConfig | AssociateGameConfig | AllocateGameConfig, Field(discriminator="mechanic")]


class GameAnswer(DynamicAnswer):
    """El campo que corresponde a la mecánica; los demás van vacíos."""

    answers: list[int] | None = None  # sort
    texts: list[str] | None = None  # associate · rounds
    tries: int | None = Field(default=None, ge=1, le=1000)  # associate · pairs
    amounts: list[int] | None = None  # allocate


def _mark(score: int, total: int) -> dict[str, Any]:
    return {"score": score, "total": total, "best": score}


def _evaluate_game(c: SortGameConfig | AssociateGameConfig | AllocateGameConfig, a: GameAnswer) -> dict[str, Any]:
    if isinstance(c, SortGameConfig):
        return _mark(_grade_cards(c.cards, len(c.categories), a.answers or []), len(c.cards))
    if isinstance(c, AllocateGameConfig):
        amounts = a.amounts or []
        if len(amounts) != len(c.options) or min(amounts) < 0 or sum(amounts) != c.total:
            raise AnswerError(f"hace falta repartir {c.total} entre todas las opciones")
        # Cuánto coincide con la referencia: 100 = igual.
        moved = sum(abs(x - y) for x, y in zip(amounts, c.reference.values, strict=True)) / 2
        return _mark(round(100 * (1 - moved / c.total)), 100)
    if c.rounds is not None:
        texts = a.texts or []
        if len(texts) != len(c.rounds):
            raise AnswerError("hace falta una respuesta por ronda")
        hits = sum(
            normalize(text) in {normalize(v) for v in (r.answer, *r.accept_variants)}
            for text, r in zip(texts, c.rounds, strict=True)
        )
        return _mark(hits, len(c.rounds))
    pairs = len(c.pairs or [])
    if a.tries is None or a.tries < pairs:
        raise AnswerError("hacen falta al menos tantos intentos como pares")
    return {**_mark(a.tries, pairs), "lower_is_better": True}


# ─────────────────────────── Dinámicas de una pantalla (UR-13) ───────────────────────────


class CommitmentConfig(DynamicConfig):
    if_options: list[Line] = Field(min_length=2, max_length=4)
    then_options: list[Line] = Field(min_length=2, max_length=4)
    allow_custom: bool = False


class CommitmentAnswer(DynamicAnswer):
    situation: Line
    action: Line


def _evaluate_commitment(c: CommitmentConfig, a: CommitmentAnswer) -> dict[str, Any]:
    if not c.allow_custom and (a.situation not in c.if_options or a.action not in c.then_options):
        raise AnswerError("este compromiso solo admite las opciones dadas")
    # Se copian tal cual: pasar a minúscula rompería nombres y siglas.
    tip = f"Si pasa esto: {a.situation.rstrip('.')}. Hago esto: {a.action.rstrip('.')}."
    return {"situation": a.situation, "action": a.action, "tip_text": tip}


class PredictRevealConfig(DynamicConfig):
    question: Line
    value: float = Field(ge=0, le=100)
    explanation: Paragraph
    citation: CitationOut  # sin fuente no hay cifra


class PredictAnswer(DynamicAnswer):
    guess: int = Field(ge=0, le=100)


class ScenarioOption(BaseModel):
    text: Line
    consequence: Line


class ScenarioConfig(DynamicConfig):
    situation: Paragraph
    character: Short | None = None
    options: list[ScenarioOption] = Field(min_length=2, max_length=4)


class ScenarioAnswer(DynamicAnswer):
    option: int = Field(ge=0)


def _evaluate_scenario(c: ScenarioConfig, a: ScenarioAnswer) -> dict[str, Any]:
    if a.option >= len(c.options):
        raise AnswerError("esa opción no existe")
    return {"option": a.option}


class PerspectiveConfig(DynamicConfig):
    message: Paragraph
    sender: Short = Field(alias="from")
    emotions: list[Short] = Field(min_length=4, max_length=6)
    max_pick: int = Field(ge=1)
    lesson: Paragraph

    @model_validator(mode="after")
    def _max_pick(self) -> PerspectiveConfig:
        if self.max_pick > len(self.emotions):
            raise ValueError("max_pick no puede superar la cantidad de emotions")
        return self


class PerspectiveAnswer(DynamicAnswer):
    picks: list[int] = Field(min_length=1)


def _evaluate_perspective(c: PerspectiveConfig, a: PerspectiveAnswer) -> dict[str, Any]:
    picks = sorted(set(a.picks))
    if len(picks) > c.max_pick or any(not 0 <= p < len(c.emotions) for p in picks):
        raise AnswerError(f"elegí entre 1 y {c.max_pick} emociones de la lista")
    return {"picks": picks}


class SpectrumConfig(DynamicConfig):
    question: Line
    left: Short
    right: Short
    note: Line | None = None


class SpectrumAnswer(DynamicAnswer):
    value: int = Field(ge=0, le=100)


# ─────────────────────────── Dinámicas de más contenido (UR-14) ───────────────────────────


class DialogueReply(BaseModel):
    text: Line
    reaction: Line
    note: Line


class DialogueTurn(BaseModel):
    line: Line
    replies: list[DialogueReply] = Field(min_length=2, max_length=4)


class DialogueConfig(DynamicConfig):
    """Guion fijo, sin AI: la conversación sigue igual sea cual sea la respuesta."""

    character: Short
    turns: list[DialogueTurn] = Field(min_length=1, max_length=4)


class DialogueAnswer(DynamicAnswer):
    replies: list[int]


def _evaluate_dialogue(c: DialogueConfig, a: DialogueAnswer) -> dict[str, Any]:
    if len(a.replies) != len(c.turns) or any(
        not 0 <= r < len(t.replies) for r, t in zip(a.replies, c.turns, strict=True)
    ):
        raise AnswerError("hace falta una respuesta válida por turno")
    return {"replies": a.replies}


class ReframeConfig(DynamicConfig):
    sentence: Line
    flagged_words: list[Short] = Field(min_length=1, max_length=8)
    tags: list[Short] = Field(default=[], max_length=6)
    example: Line | None = None

    @model_validator(mode="after")
    def _flagged_are_in_the_sentence(self) -> ReframeConfig:
        sentence = f" {normalize(self.sentence)} "
        for word in self.flagged_words:
            if f" {normalize(word)} " not in sentence:
                raise ValueError(f"{word!r} está en flagged_words pero no en sentence")
        return self


class ReframeAnswer(DynamicAnswer):
    marked: list[Short] = Field(max_length=60)
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


def _evaluate_reframe(c: ReframeConfig, a: ReframeAnswer) -> dict[str, Any]:
    words = set(normalize(c.sentence).split())
    if any(not set(normalize(m).split()) <= words for m in a.marked):
        raise AnswerError("se marcó una palabra que no está en la frase")
    return {"marked": a.marked, "text": a.text}


class TeachBackConfig(DynamicConfig):
    prompt: Line
    max_chars: int = Field(default=140, ge=60, le=280)
    key_ideas: list[Short] = Field(min_length=2, max_length=3)
    model_answer: Line


class TeachBackAnswer(DynamicAnswer):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


def _evaluate_teach_back(c: TeachBackConfig, a: TeachBackAnswer) -> dict[str, Any]:
    if len(a.text) > c.max_chars:
        raise AnswerError(f"hasta {c.max_chars} caracteres")
    return {"text": a.text}


DYNAMICS: dict[str, Dynamic] = {
    "dialogue": Dynamic(TypeAdapter(DialogueConfig), DialogueAnswer, _evaluate_dialogue),
    "reframe": Dynamic(TypeAdapter(ReframeConfig), ReframeAnswer, _evaluate_reframe),
    "teach_back": Dynamic(TypeAdapter(TeachBackConfig), TeachBackAnswer, _evaluate_teach_back),
    "commitment": Dynamic(
        TypeAdapter(CommitmentConfig), CommitmentAnswer, _evaluate_commitment, to_action_plan=True
    ),
    "predict_reveal": Dynamic(
        TypeAdapter(PredictRevealConfig), PredictAnswer, lambda _c, a: {"guess": a.guess}
    ),
    "scenario": Dynamic(TypeAdapter(ScenarioConfig), ScenarioAnswer, _evaluate_scenario),
    "perspective": Dynamic(TypeAdapter(PerspectiveConfig), PerspectiveAnswer, _evaluate_perspective),
    "spectrum": Dynamic(
        TypeAdapter(SpectrumConfig), SpectrumAnswer, lambda _c, a: {"value": a.value}, history=True
    ),
    "sort_cards": Dynamic(TypeAdapter(SortCardsConfig), SortAnswer, _evaluate_sort),
    "game": Dynamic(TypeAdapter(AnyGame), GameAnswer, _evaluate_game),
    "respiro": Dynamic(TypeAdapter(RespiroConfig)),
}
