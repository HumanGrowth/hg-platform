"""Pydantic v2 schemas — Learning Units v2 (Fase 1).

Dos familias de discriminated unions (``Field(discriminator=...)``):

- ``BlockUnion`` por ``block_type`` (4 sub-vistas: video/text/quiz/reflection)
- ``QuizQuestionUnion`` por ``question_type`` (6 tipos)
- ``QuizSubmitPayload`` también discrimina por ``question_type`` en el submit
  (cada tipo espera una forma de respuesta distinta — no tiene sentido un
  payload plano con todos los campos opcionales).
"""
from __future__ import annotations

from datetime import date as date_type
from datetime import datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, model_validator

# ─── Capa visual opcional (Sprint UI Identidad · TASK 12) — backward compat ───

NarrativeTone = Literal["active", "contemplative", "analytical", "warm"]


class Chapter(BaseModel):
    """Capítulo de un video largo (TASK 3)."""

    start_sec: int = Field(ge=0)
    label: str = Field(min_length=1, max_length=30)


class HeroStat(BaseModel):
    """Data-point destacado de un text_evidence (TASK 5)."""

    value: str = Field(min_length=1, max_length=20)
    label: str = Field(min_length=1, max_length=80)
    source: str | None = Field(default=None, max_length=120)


class ChecklistItem(BaseModel):
    """Paso accionable de un text_solution (TASK 6)."""

    title: str = Field(min_length=1, max_length=120)
    detail: str | None = Field(default=None, max_length=500)


# ─── Tags de presentación por bloque (plantillas sociales) ───
# Espejo de HG_LearningUnits_Dinamicas_Social_Estrategia_y_Tags.md §4.A/C. Sólo los
# tags SIN columna propia (eyebrow/hero_stat/checklist_items/keywords ya la tienen).

PresentationTemplate = Literal[
    "editorial", "stat", "quote", "tip", "steps", "interactive", "video", "announce", "data",
    "contrast", "recap", "model",
]
PresentationFormat = Literal["story", "feed", "wide", "portrait", "li-infographic"]
PresentationTone = Literal["cream", "green", "charcoal", "dimension"]
PresentationAccent = Literal["auto", "green", "amber", "orange"]
PresentationMotif = Literal["mosaic", "pencil", "quote", "none"]
PresentationEmphasis = Literal["calm", "bold"]


class PullQuote(BaseModel):
    """Cita destacada de la plantilla Quote."""

    text: str = Field(min_length=1, max_length=400)
    attribution: str | None = Field(default=None, max_length=120)


class PresentationCta(BaseModel):
    """Botón de la plantilla Announce."""

    label: str = Field(min_length=1, max_length=40)
    href: str | None = Field(default=None, max_length=500)


ShortLabel = Annotated[str, Field(min_length=1, max_length=30)]
ContrastSide = Annotated[str, Field(min_length=1, max_length=160)]
RecapItems = Annotated[list[Annotated[str, Field(min_length=1, max_length=24)]], Field(min_length=2, max_length=4)]
ModelMarks = Annotated[list[ShortLabel], Field(max_length=4)]
# Los límites van en el tipo (no en `Field` del campo): `sanitize_presentation` valida
# cada tag con un `TypeAdapter` de la anotación y no vería los del campo.
RecapEmphasis = Annotated[int, Field(ge=0, le=3)]  # índice en `items`
ModelSpeaker = Annotated[str, Field(min_length=1, max_length=40)]
ModelText = Annotated[str, Field(min_length=1, max_length=400)]


class BlockPresentation(BaseModel):
    """Tags de presentación opcionales de un text_block. Todo nullable: sin tags →
    el frontend auto-detecta la plantilla (look actual)."""

    template: PresentationTemplate | None = None
    format: PresentationFormat | None = None
    tone: PresentationTone | None = None
    accent: PresentationAccent | None = None
    motif: PresentationMotif | None = None
    emphasis_level: PresentationEmphasis | None = None
    pull_quote: PullQuote | None = None
    cta: PresentationCta | None = None
    # W3-06 · campos de las plantillas contrast, recap y model. Cada uno se valida
    # por separado: si falta uno que la plantilla necesita, el frontend cae a Editorial.
    left_label: ShortLabel | None = None
    left: ContrastSide | None = None
    right_label: ShortLabel | None = None
    right: ContrastSide | None = None
    items: RecapItems | None = None
    emphasis: RecapEmphasis | None = None
    speaker: ModelSpeaker | None = None
    text: ModelText | None = None
    marks: ModelMarks | None = None


# ─────────────────────────── Bloques · read ───────────────────────────


class BlockRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    position: int
    required: bool
    block_type: str


class VideoBlockRead(BlockRead):
    block_type: Literal["video_intro", "video_teaching", "video_closing"]
    video_url: str
    poster_url: str | None
    duration_seconds: int
    subtitle_url: str | None
    transcript_text: str | None
    eyebrow_label: str | None
    chapters: list[Chapter] | None = None


class CitationOut(BaseModel):
    text: str
    source: str
    year: int
    doi_or_url: str
    tier: Literal["meta_analysis", "rct", "observational", "expert_opinion"]


class TextBlockRead(BlockRead):
    block_type: Literal["text_context", "text_evidence", "text_solution", "text_reflection"]
    variant: Literal["context", "evidence", "solution", "reflection"]
    eyebrow: str
    body: str
    citation: CitationOut | None
    applies_to: list[str] | None
    requires_evidence_block_id: UUID | None
    hero_stat: HeroStat | None = None
    checklist_items: list[ChecklistItem] | None = None
    # Lectura laxa (dict) a propósito: un valor viejo/desconocido en DB no debe
    # romper el feed — el frontend ignora lo que no reconoce.
    presentation: dict[str, Any] | None = None


# ─────────────────────────── Quiz · 6 tipos ───────────────────────────


class QuizOptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    position: int
    text: str


class QuizQuestionBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    position: int
    prompt: str


class QuizQuestionSingleChoice(QuizQuestionBase):
    question_type: Literal["single_choice"]
    options: list[QuizOptionOut]


class QuizQuestionMultipleChoice(QuizQuestionBase):
    question_type: Literal["multiple_choice"]
    options: list[QuizOptionOut]
    scoring: Literal["all_or_nothing", "partial"]


class QuizQuestionTrueFalse(QuizQuestionBase):
    question_type: Literal["true_false"]
    # correct_answer NO se expone acá — solo en el feedback post-submit.


class OrderingItemOut(BaseModel):
    id: UUID
    text: str


class QuizQuestionOrdering(QuizQuestionBase):
    question_type: Literal["ordering"]
    items: list[OrderingItemOut]  # shuffled por el router, sin correct_position


class MatchingItemOut(BaseModel):
    id: str
    text: str


class QuizQuestionMatching(QuizQuestionBase):
    question_type: Literal["matching"]
    left_items: list[MatchingItemOut]
    right_items: list[MatchingItemOut]


class QuizQuestionFillBlank(QuizQuestionBase):
    question_type: Literal["fill_blank"]
    blanks_count: int


QuizQuestionUnion = Annotated[
    QuizQuestionSingleChoice
    | QuizQuestionMultipleChoice
    | QuizQuestionTrueFalse
    | QuizQuestionOrdering
    | QuizQuestionMatching
    | QuizQuestionFillBlank,
    Field(discriminator="question_type"),
]


class QuizBlockRead(BlockRead):
    block_type: Literal["quiz_recall"]
    eyebrow: str
    questions: list[QuizQuestionUnion]


class ReflectionBlockRead(BlockRead):
    block_type: Literal["reflection_write"]
    eyebrow: str
    prompt: str
    min_chars: int
    max_chars: int
    example: str | None


DynamicBlockType = Literal[
    "commitment", "predict_reveal", "scenario", "sort_cards", "reframe", "dialogue",
    "perspective", "spectrum", "teach_back", "respiro", "game",
]


class InteractiveBlockRead(BlockRead):
    """Dinámica (ADR-0019). La forma de ``config`` depende de ``block_type``; ``None`` si lo
    guardado ya no es válido: el player muestra un error discreto."""

    block_type: DynamicBlockType
    config: dict[str, Any] | None


BlockUnion = Annotated[
    VideoBlockRead | TextBlockRead | QuizBlockRead | ReflectionBlockRead | InteractiveBlockRead,
    Field(discriminator="block_type"),
]


# ─────────────────────────── Unit · read ───────────────────────────


class LearningUnitDetail(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    slug: str
    title: str
    dimension_code: str
    pillar_code: str | None = None
    unit_number: int | None = None
    competency_code: str | None
    level_code: str
    mentor_id: UUID | None
    published_at: datetime | None
    estimated_duration_seconds: int | None
    narrative_tone: NarrativeTone | None = None
    keywords: list[str] | None = None
    closing_message: str | None = None
    title_emphasis: str | None = None
    blocks: list[BlockUnion]


class LearningUnitFeedItem(BaseModel):
    id: UUID
    slug: str
    title: str
    dimension_code: str
    pillar_code: str | None = None
    unit_number: int | None = None
    level_code: str
    estimated_duration_seconds: int | None
    blocks_count: int
    attempt_status: Literal["not_started", "in_progress", "completed"]
    poster_url: str | None
    video_url: str | None = None  # primer video → preview con su primer frame
    # Skills (columna `keywords`) — fuente del filtro/toggle por Skill de
    # "Explorá por dimensión" (Mi Ruta) y de los pickers de asignación.
    keywords: list[str] | None = None
    # Orden estricto: True si el usuario todavía no puede abrirla (hay una unit
    # anterior de su dimensión sin completar). Ver `sequencing.UnitSequence`.
    locked: bool = False
    lock_reason: Literal["order", "level", "scope"] | None = None


class LearningUnitFeed(BaseModel):
    hero: LearningUnitFeedItem | None
    next: list[LearningUnitFeedItem]


# ─────────────────────────── Onboarding ("capa 0") ───────────────────────────


class OnboardingUnitOut(BaseModel):
    unit_id: UUID
    slug: str
    title: str
    estimated_minutes: int | None
    completed: bool


class OnboardingStatusOut(BaseModel):
    is_restricted: bool
    units: list[OnboardingUnitOut]
    completed_count: int
    total_count: int
    all_completed: bool


# ─────────────────────────── Attempts + progress ───────────────────────────


class BlockProgressOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    unit_block_id: UUID
    status: Literal["started", "completed"]
    submitted_at: datetime | None


class LearningUnitAttemptOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    unit_id: UUID
    started_at: datetime | None
    completed_at: datetime | None
    block_progress: list[BlockProgressOut] = []


# ─────────────────────────── Quiz submit ───────────────────────────


class QuizSubmitSingleChoice(BaseModel):
    question_id: UUID
    question_type: Literal["single_choice"]
    selected_option_ids: list[UUID] = Field(min_length=1)


class QuizSubmitMultipleChoice(BaseModel):
    question_id: UUID
    question_type: Literal["multiple_choice"]
    selected_option_ids: list[UUID]


class QuizSubmitTrueFalse(BaseModel):
    question_id: UUID
    question_type: Literal["true_false"]
    boolean_answer: bool


class QuizSubmitOrdering(BaseModel):
    question_id: UUID
    question_type: Literal["ordering"]
    ordering: list[UUID] = Field(min_length=1)


class QuizSubmitMatching(BaseModel):
    question_id: UUID
    question_type: Literal["matching"]
    matching: list[tuple[UUID, UUID]]


class QuizSubmitFillBlank(BaseModel):
    question_id: UUID
    question_type: Literal["fill_blank"]
    fill_blank_answers: list[str] = Field(min_length=1)


QuizSubmitPayload = Annotated[
    QuizSubmitSingleChoice
    | QuizSubmitMultipleChoice
    | QuizSubmitTrueFalse
    | QuizSubmitOrdering
    | QuizSubmitMatching
    | QuizSubmitFillBlank,
    Field(discriminator="question_type"),
]


class QuizSubmitResult(BaseModel):
    question_id: UUID
    is_correct: bool
    explanation: str | None
    correct_answer: dict | None


class QuizSubmitRequest(BaseModel):
    responses: list[QuizSubmitPayload]


class QuizSubmitResponse(BaseModel):
    results: list[QuizSubmitResult]
    block_completed: bool


# ─────────────────────────── Reflection submit ───────────────────────────


class ReflectionSubmitIn(BaseModel):
    text: str = Field(min_length=1, max_length=5000)


class ReflectionSubmitOut(BaseModel):
    ok: bool = True


# ─────────────────────────── Dinámicas (UR-10) ───────────────────────────


class InteractiveSubmitIn(BaseModel):
    """``answer`` la valida el schema del tipo (``interactive.DYNAMICS``)."""

    answer: dict[str, Any]


class InteractiveSubmitOut(BaseModel):
    payload: dict[str, Any]
    block_completed: bool


class InteractiveLastOut(BaseModel):
    """Última respuesta propia; ``null`` si nunca respondió."""

    payload: dict[str, Any]
    answered_at: datetime


# ─────────────────────────── Admin CMS · create/update (TASK A-05) ───────────────────────────

_LEVEL_CODE_RE = r"^L[1-6]$"


def _blank_to_none(value: object) -> object:
    """Recorta strings; vacío → ``None``."""
    return (value.strip() or None) if isinstance(value, str) else value


CLOSING_MESSAGE_MAX = 400
TITLE_EMPHASIS_MAX = 40
ClosingMessage = Annotated[
    Annotated[str, Field(max_length=CLOSING_MESSAGE_MAX)] | None, BeforeValidator(_blank_to_none)
]
TitleEmphasis = Annotated[
    Annotated[str, Field(max_length=TITLE_EMPHASIS_MAX)] | None, BeforeValidator(_blank_to_none)
]


class LearningUnitCreate(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", min_length=3, max_length=120)
    title: str = Field(min_length=1, max_length=200)
    dimension_code: str
    # Área de contenido (Capa Empresa · TASK 8). None = general.
    area_code: str | None = None
    pillar_code: str | None = None
    unit_number: int | None = None
    competency_code: str | None = None
    level_code: str = Field(pattern=_LEVEL_CODE_RE)
    mentor_id: UUID | None = None
    estimated_duration_seconds: int | None = Field(default=None, ge=0)
    narrative_tone: NarrativeTone | None = None
    keywords: list[str] | None = Field(default=None, max_length=20)
    closing_message: ClosingMessage = None
    title_emphasis: TitleEmphasis = None

    @model_validator(mode="after")
    def _emphasis_in_title(self) -> LearningUnitCreate:
        if self.title_emphasis and self.title_emphasis not in self.title:
            raise ValueError("title_emphasis debe ser un fragmento exacto del título")
        return self


class LearningUnitUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    dimension_code: str | None = None
    pillar_code: str | None = None
    unit_number: int | None = None
    competency_code: str | None = None
    level_code: str | None = Field(default=None, pattern=_LEVEL_CODE_RE)
    mentor_id: UUID | None = None
    estimated_duration_seconds: int | None = Field(default=None, ge=0)
    narrative_tone: NarrativeTone | None = None
    keywords: list[str] | None = Field(default=None, max_length=20)
    closing_message: ClosingMessage = None
    # Que sea subcadena del título se valida en el handler: el PATCH es parcial.
    title_emphasis: TitleEmphasis = None


class QuizOptionCreate(BaseModel):
    text: str = Field(min_length=1)
    is_correct: bool
    explanation: str = Field(min_length=1)


class QuizQuestionSingleChoiceCreate(BaseModel):
    question_type: Literal["single_choice"]
    prompt: str = Field(min_length=1)
    options: list[QuizOptionCreate] = Field(min_length=2)


class QuizQuestionMultipleChoiceCreate(BaseModel):
    question_type: Literal["multiple_choice"]
    prompt: str = Field(min_length=1)
    options: list[QuizOptionCreate] = Field(min_length=2)
    scoring: Literal["all_or_nothing", "partial"] = "partial"


class QuizQuestionTrueFalseCreate(BaseModel):
    question_type: Literal["true_false"]
    prompt: str = Field(min_length=1)
    correct_answer: bool
    explanation_true: str = Field(min_length=1)
    explanation_false: str = Field(min_length=1)


class OrderingItemCreate(BaseModel):
    text: str = Field(min_length=1)
    explanation: str | None = None


class QuizQuestionOrderingCreate(BaseModel):
    question_type: Literal["ordering"]
    prompt: str = Field(min_length=1)
    items: list[OrderingItemCreate] = Field(min_length=2)  # en el orden correcto


class MatchingPairCreate(BaseModel):
    left_text: str = Field(min_length=1)
    right_text: str = Field(min_length=1)
    is_distractor: bool = False


class QuizQuestionMatchingCreate(BaseModel):
    question_type: Literal["matching"]
    prompt: str = Field(min_length=1)
    pairs: list[MatchingPairCreate] = Field(min_length=2)


class FillBlankAnswerCreate(BaseModel):
    correct_text: str = Field(min_length=1)
    accept_variants: list[str] = []
    case_sensitive: bool = False


class QuizQuestionFillBlankCreate(BaseModel):
    question_type: Literal["fill_blank"]
    prompt: str = Field(min_length=1)
    answers: list[FillBlankAnswerCreate] = Field(min_length=1)


QuizQuestionCreateUnion = Annotated[
    QuizQuestionSingleChoiceCreate
    | QuizQuestionMultipleChoiceCreate
    | QuizQuestionTrueFalseCreate
    | QuizQuestionOrderingCreate
    | QuizQuestionMatchingCreate
    | QuizQuestionFillBlankCreate,
    Field(discriminator="question_type"),
]


class VideoBlockCreate(BaseModel):
    block_type: Literal["video_intro", "video_teaching", "video_closing"]
    position: int
    required: bool = True
    # http(s) completa a un MP4 (R2) — validado acá con un pattern en vez de
    # pydantic.AnyHttpUrl para no introducir un tipo Url distinto al resto
    # de los campos *_url de este archivo (todos son str; AnyHttpUrl exige
    # str(url) antes de persistir y tiene su propia forma de serializar).
    video_url: str = Field(min_length=1, pattern=r"^https?://")
    poster_url: str | None = None
    duration_seconds: int = Field(gt=0)
    subtitle_url: str | None = None
    transcript_text: str | None = None
    eyebrow_label: str | None = None
    chapters: list[Chapter] | None = Field(default=None, max_length=5)


class TextBlockCreate(BaseModel):
    block_type: Literal["text_context", "text_evidence", "text_solution", "text_reflection"]
    position: int
    required: bool = True
    variant: Literal["context", "evidence", "solution", "reflection"]
    eyebrow: str = Field(min_length=1)
    body: str = Field(min_length=1)
    citation: CitationOut | None = None
    applies_to: list[str] | None = None
    requires_evidence_block_id: UUID | None = None
    hero_stat: HeroStat | None = None
    checklist_items: list[ChecklistItem] | None = Field(default=None, max_length=5)
    presentation: BlockPresentation | None = None


class QuizBlockCreate(BaseModel):
    block_type: Literal["quiz_recall"] = "quiz_recall"
    position: int
    required: bool = True
    eyebrow: str = "COMPROBÁ TU COMPRENSIÓN"
    questions: list[QuizQuestionCreateUnion] = Field(min_length=1)


class ReflectionBlockCreate(BaseModel):
    block_type: Literal["reflection_write"] = "reflection_write"
    position: int
    required: bool = True
    eyebrow: str = "APLICALO ESTA SEMANA"
    prompt: str = Field(min_length=1)
    min_chars: int = Field(default=30, ge=1)
    max_chars: int = Field(default=500, ge=1)
    example: str | None = None


class InteractiveBlockCreate(BaseModel):
    block_type: DynamicBlockType
    position: int
    required: bool = True
    config: dict[str, Any]

    @model_validator(mode="after")
    def _validate_config(self) -> InteractiveBlockCreate:
        from hg.modules.learning_units.interactive import NEVER_REQUIRED, validate_config

        self.config = validate_config(self.block_type, self.config)
        if self.block_type in NEVER_REQUIRED:
            self.required = False
        return self


BlockCreate = Annotated[
    VideoBlockCreate | TextBlockCreate | QuizBlockCreate | ReflectionBlockCreate | InteractiveBlockCreate,
    Field(discriminator="block_type"),
]


class BlockReorderRequest(BaseModel):
    block_ids: list[UUID] = Field(min_length=1)


class PublishValidationError(BaseModel):
    errors: list[str]


# ─────────────────────────── Feedback de contenido (UR-05) ───────────────────────────


class ContentFeedbackIn(BaseModel):
    """Estado completo de la respuesta (PUT): ``null`` = sin elegir."""

    understood: bool | None = None
    useful: bool | None = None
    comment: Annotated[Annotated[str, Field(max_length=500)] | None, BeforeValidator(_blank_to_none)] = None


class ContentFeedbackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    understood: bool | None
    useful: bool | None
    comment: str | None
    updated_at: datetime


class ContentFeedbackComment(BaseModel):
    text: str
    date: date_type


class ContentFeedbackSummaryItem(BaseModel):
    """Agregado por unit. Nunca incluye org, persona ni hash."""

    unit_id: UUID
    slug: str
    title: str
    dimension_code: str
    level_code: str
    pillar_code: str | None
    unit_number: int | None
    responses: int
    understood_yes: int
    understood_no: int
    useful_yes: int
    useful_no: int
    comments: list[ContentFeedbackComment]
