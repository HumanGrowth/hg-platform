"""Learning Units v2 — contenido modular por bloques (Fase 1).

Dos familias de tablas:

- **Contenido** (``learning_units`` + templates de bloque + quiz): catálogo
  global HG, sin ``org_id`` ni RLS — mismo patrón que ``career_paths`` /
  ``courses`` (ver ``hg.modules.learning.models``).
- **Progreso** (``learning_unit_attempts`` + hijas): privado por user x org.
  Solo ``LearningUnitAttempt`` lleva RLS (``tenant_isolation`` por
  ``org_id``); ``BlockProgress`` / ``QuizResponse`` / ``ReflectionText``
  cuelgan de ``attempt_id`` sin RLS propio — el aislamiento lo impone el
  router verificando ``attempt.user_id == current_user.id`` (ver
  ``hg.modules.learning_units.router``).

``UnitBlock.block_id`` es un FK **polimórfico** (sin constraint de DB — no
existe una única tabla de destino): el ``block_type`` indica a qué tabla de
template resolver. La resolución vive en la capa de schemas/router, no en
SQLAlchemy (ver ``BLOCK_TYPE_TO_MODEL`` al final de este archivo).
"""
from __future__ import annotations

import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    CHAR,
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from hg.db import Base
from hg.modules.learning.models import CompetencyCode


class UnitBlockType(str, enum.Enum):
    video_intro = "video_intro"
    video_teaching = "video_teaching"
    video_closing = "video_closing"
    text_context = "text_context"
    text_evidence = "text_evidence"
    text_solution = "text_solution"
    text_reflection = "text_reflection"
    quiz_recall = "quiz_recall"
    reflection_write = "reflection_write"
    # Dinámicas, Respiro y mini juegos (UR-10 · ADR-0019): ver `interactive.py`.
    commitment = "commitment"
    predict_reveal = "predict_reveal"
    scenario = "scenario"
    sort_cards = "sort_cards"
    reframe = "reframe"
    dialogue = "dialogue"
    perspective = "perspective"
    spectrum = "spectrum"
    teach_back = "teach_back"
    respiro = "respiro"
    game = "game"


class TextBlockVariant(str, enum.Enum):
    context = "context"
    evidence = "evidence"
    solution = "solution"
    reflection = "reflection"


class QuizQuestionType(str, enum.Enum):
    single_choice = "single_choice"
    multiple_choice = "multiple_choice"
    true_false = "true_false"
    ordering = "ordering"
    matching = "matching"
    fill_blank = "fill_blank"


class QuizScoringMode(str, enum.Enum):
    all_or_nothing = "all_or_nothing"
    partial = "partial"


class BlockProgressStatus(str, enum.Enum):
    started = "started"
    completed = "completed"


class Area(Base):
    """Área de contenido (vertical funcional/industria: Manufactura, IT, Cost
    center, …) · Capa Empresa TASK 8. Catálogo global sin RLS (gobernado por
    superadmin). ``LearningUnit.area_code = NULL`` es contenido **general**,
    visible para todas las empresas; un código restringe la unit a las empresas
    con acceso a esa Área (``company_area_access``)."""

    __tablename__ = "areas"

    code: Mapped[str] = mapped_column(String(10), primary_key=True)  # ej. MFG / IT / CC
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class LearningUnit(Base):
    """Cabecera de un módulo de aprendizaje: meta + secuencia ordenada de bloques."""

    __tablename__ = "learning_units"
    __table_args__ = (
        CheckConstraint(
            "narrative_tone IS NULL OR narrative_tone IN "
            "('active', 'contemplative', 'analytical', 'warm')",
            name="ck_learning_units_narrative_tone",
        ),
        CheckConstraint("char_length(closing_message) <= 400", name="ck_learning_units_closing_message_len"),
        CheckConstraint("char_length(title_emphasis) <= 40", name="ck_learning_units_title_emphasis_len"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    # Dimensión del Drive (CP, PR, …). TASK 1: antes se llamaba `dimension_code` y
    # (mal) guardaba el PILAR del Drive; ahora guarda la DIMENSIÓN, sin FK a
    # career_paths (los códigos Drive no viven en esa tabla). El mapeo
    # dimensión→color/label del DS se resuelve en el frontend.
    dimension_code: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    # Área de contenido (Capa Empresa · TASK 8). NULL = general (visible a todas
    # las empresas); un código de `areas` restringe la unit a las empresas con
    # acceso a esa Área (ver company_area_access). Naming Drive:
    # `<AREA>-<DIM>-L<n>-P<n>-<seq>` (GEN → NULL).
    area_code: Mapped[str | None] = mapped_column(
        String(10), ForeignKey("areas.code", ondelete="SET NULL"), index=True
    )
    # Pilar como CÓDIGO (P1…P5, AI, ETH…) — se deriva de la jerarquía del Drive
    # (segmento antes del número de unidad). Antes era un int (pillar_number);
    # pasó a string para soportar pilares nombrados (CE-07).
    pillar_code: Mapped[str | None] = mapped_column(String(12), nullable=True)
    unit_number: Mapped[int | None] = mapped_column(nullable=True)
    competency_code: Mapped[CompetencyCode | None] = mapped_column(
        Enum(CompetencyCode, name="competency_code", create_type=False), nullable=True
    )
    level_code: Mapped[str] = mapped_column(String(10), nullable=False)  # L1..L6
    mentor_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    superseded_by_unit_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("learning_units.id", ondelete="SET NULL")
    )
    estimated_duration_seconds: Mapped[int | None] = mapped_column(Integer)
    # Capa visual opcional (Sprint UI Identidad · TASK 12) — backward compat.
    # narrative_tone: escala la duración de las transiciones entre bloques.
    narrative_tone: Mapped[str | None] = mapped_column(String(20))
    # keywords: tags unit-level (search / AI futuro).
    keywords: Mapped[list[str] | None] = mapped_column(JSONB)
    # UR-05 · vienen del unit.json. closing_message: despedida de Hugie (admite
    # `{nombre}` y un acento `==…==`). title_emphasis: fragmento literal del título.
    closing_message: Mapped[str | None] = mapped_column(Text)
    title_emphasis: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    blocks: Mapped[list[UnitBlock]] = relationship(
        "UnitBlock", back_populates="unit", order_by="UnitBlock.position", cascade="all, delete-orphan"
    )


class UnitBlock(Base):
    """Índice ordenado de bloques de una unit. ``block_id`` es polimórfico (sin FK)."""

    __tablename__ = "unit_blocks"
    __table_args__ = (UniqueConstraint("unit_id", "position"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    unit_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("learning_units.id", ondelete="CASCADE"), nullable=False, index=True
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    block_type: Mapped[UnitBlockType] = mapped_column(
        Enum(UnitBlockType, name="unit_block_type", create_type=False), nullable=False
    )
    block_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    required: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    unit: Mapped[LearningUnit] = relationship("LearningUnit", back_populates="blocks")


class VideoBlock(Base):
    """Template ``video_intro`` / ``video_teaching`` / ``video_closing``.

    ``video_url`` apunta a un MP4 servido desde R2 (mismo pattern que
    ``events``/``event_streams``) — YouTube embed salió de scope
    (lu-refine-A-01/A-02): un ``<video src>` nativo no depende de un host
    externo ni de su iframe/JSAPI.
    """

    __tablename__ = "video_blocks"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    video_url: Mapped[str] = mapped_column(Text, nullable=False)
    poster_url: Mapped[str | None] = mapped_column(String(2048))
    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    subtitle_url: Mapped[str | None] = mapped_column(String(2048))
    transcript_text: Mapped[str | None] = mapped_column(Text)
    eyebrow_label: Mapped[str | None] = mapped_column(String(60))
    # Capítulos opcionales para videos largos (Sprint UI · TASK 3/12) —
    # [{start_sec: int, label: str}], max 5 (validado en el schema).
    chapters: Mapped[list[dict] | None] = mapped_column(JSONB)


class TextBlock(Base):
    """Template ``text_context`` / ``text_evidence`` / ``text_solution``.

    ``citation`` (JSONB) solo aplica a ``variant=evidence``. ``applies_to`` y
    ``requires_evidence_block_id`` solo a ``variant=solution``.
    """

    __tablename__ = "text_blocks"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    variant: Mapped[TextBlockVariant] = mapped_column(
        Enum(TextBlockVariant, name="text_block_variant", create_type=False), nullable=False
    )
    eyebrow: Mapped[str] = mapped_column(String(60), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    citation: Mapped[dict | None] = mapped_column(JSONB)
    applies_to: Mapped[list[str] | None] = mapped_column(ARRAY(String(10)))
    requires_evidence_block_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("text_blocks.id", ondelete="SET NULL")
    )
    # Capa visual opcional (Sprint UI · TASK 5/6/12) — backward compat.
    # hero_stat: {value, label, source} para el data-point de variant=evidence.
    hero_stat: Mapped[dict | None] = mapped_column(JSONB)
    # checklist_items: [{title, detail?}] para el checklist de variant=solution.
    checklist_items: Mapped[list[dict] | None] = mapped_column(JSONB)
    # Tags de presentación SIN columna propia (plantillas sociales): {template,
    # tone, accent, motif, format, emphasis_level, pull_quote, cta}. NULL = el
    # frontend auto-detecta la plantilla (backward compat, look actual).
    presentation: Mapped[dict | None] = mapped_column(JSONB)


class QuizBlock(Base):
    """Template ``quiz_recall`` — contenedor de 1..N ``QuizQuestion``."""

    __tablename__ = "quiz_blocks"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    eyebrow: Mapped[str] = mapped_column(String(60), nullable=False, default="COMPROBÁ TU COMPRENSIÓN")

    questions: Mapped[list[QuizQuestion]] = relationship(
        "QuizQuestion", back_populates="quiz_block", order_by="QuizQuestion.position",
        cascade="all, delete-orphan",
    )


class QuizQuestion(Base):
    """Una pregunta dentro de un ``quiz_recall``. Polimórfica por ``question_type``
    (6 tipos) — cada tipo apunta a su propia tabla hija."""

    __tablename__ = "quiz_questions"
    __table_args__ = (UniqueConstraint("quiz_block_id", "position"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    quiz_block_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("quiz_blocks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    question_type: Mapped[QuizQuestionType] = mapped_column(
        Enum(QuizQuestionType, name="quiz_question_type", create_type=False), nullable=False
    )
    prompt: Mapped[str] = mapped_column(Text, nullable=False)

    quiz_block: Mapped[QuizBlock] = relationship("QuizBlock", back_populates="questions")
    options: Mapped[list[QuizOption]] = relationship(
        "QuizOption", back_populates="question", order_by="QuizOption.position",
        cascade="all, delete-orphan",
    )
    true_false: Mapped[QuizTrueFalse | None] = relationship(
        "QuizTrueFalse", back_populates="question", cascade="all, delete-orphan", uselist=False
    )
    ordering_items: Mapped[list[QuizOrderingItem]] = relationship(
        "QuizOrderingItem", back_populates="question", order_by="QuizOrderingItem.correct_position",
        cascade="all, delete-orphan",
    )
    matching_pairs: Mapped[list[QuizMatchingPair]] = relationship(
        "QuizMatchingPair", back_populates="question", cascade="all, delete-orphan"
    )
    fill_blank_answers: Mapped[list[QuizFillBlankAnswer]] = relationship(
        "QuizFillBlankAnswer", back_populates="question", order_by="QuizFillBlankAnswer.position",
        cascade="all, delete-orphan",
    )
    multiple_choice_config: Mapped[QuizMultipleChoiceConfig | None] = relationship(
        "QuizMultipleChoiceConfig", back_populates="question", cascade="all, delete-orphan", uselist=False
    )


class QuizOption(Base):
    """Opción de una pregunta ``single_choice`` o ``multiple_choice``."""

    __tablename__ = "quiz_options"
    __table_args__ = (UniqueConstraint("question_id", "position"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("quiz_questions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)

    question: Mapped[QuizQuestion] = relationship("QuizQuestion", back_populates="options")


class QuizTrueFalse(Base):
    """Extensión 1:1 para preguntas ``true_false``."""

    __tablename__ = "quiz_true_false"

    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("quiz_questions.id", ondelete="CASCADE"), primary_key=True
    )
    correct_answer: Mapped[bool] = mapped_column(Boolean, nullable=False)
    explanation_true: Mapped[str] = mapped_column(Text, nullable=False)
    explanation_false: Mapped[str] = mapped_column(Text, nullable=False)

    question: Mapped[QuizQuestion] = relationship("QuizQuestion", back_populates="true_false")


class QuizOrderingItem(Base):
    """Item reordenable de una pregunta ``ordering``."""

    __tablename__ = "quiz_ordering_items"
    __table_args__ = (UniqueConstraint("question_id", "correct_position"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("quiz_questions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    text: Mapped[str] = mapped_column(Text, nullable=False)
    correct_position: Mapped[int] = mapped_column(Integer, nullable=False)
    explanation: Mapped[str | None] = mapped_column(Text)

    question: Mapped[QuizQuestion] = relationship("QuizQuestion", back_populates="ordering_items")


class QuizMatchingPair(Base):
    """Par izquierda↔derecha de una pregunta ``matching``. ``is_distractor`` fuerza
    discriminación (item sin pareja correcta)."""

    __tablename__ = "quiz_matching_pairs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("quiz_questions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    left_text: Mapped[str] = mapped_column(Text, nullable=False)
    right_text: Mapped[str] = mapped_column(Text, nullable=False)
    is_distractor: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    question: Mapped[QuizQuestion] = relationship("QuizQuestion", back_populates="matching_pairs")


class QuizFillBlankAnswer(Base):
    """Respuesta correcta (+ variantes aceptadas) de un blank en ``fill_blank``."""

    __tablename__ = "quiz_fill_blank_answers"
    __table_args__ = (UniqueConstraint("question_id", "position"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("quiz_questions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    correct_text: Mapped[str] = mapped_column(Text, nullable=False)
    accept_variants: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list, nullable=False)
    case_sensitive: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    question: Mapped[QuizQuestion] = relationship("QuizQuestion", back_populates="fill_blank_answers")


class QuizMultipleChoiceConfig(Base):
    """Extensión 1:1 para preguntas ``multiple_choice`` — modo de scoring."""

    __tablename__ = "quiz_multiple_choice_config"

    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("quiz_questions.id", ondelete="CASCADE"), primary_key=True
    )
    scoring: Mapped[QuizScoringMode] = mapped_column(
        Enum(QuizScoringMode, name="quiz_scoring_mode", create_type=False),
        nullable=False, default=QuizScoringMode.partial,
    )

    question: Mapped[QuizQuestion] = relationship("QuizQuestion", back_populates="multiple_choice_config")


class ReflectionBlock(Base):
    """Template ``reflection_write``."""

    __tablename__ = "reflection_blocks"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    eyebrow: Mapped[str] = mapped_column(String(60), nullable=False, default="APLICALO ESTA SEMANA")
    prompt: Mapped[str] = mapped_column(Text, nullable=False)
    min_chars: Mapped[int] = mapped_column(Integer, nullable=False, default=30)
    max_chars: Mapped[int] = mapped_column(Integer, nullable=False, default=500)
    example: Mapped[str | None] = mapped_column(Text)


class InteractiveBlock(Base):
    """Template de las dinámicas (ADR-0019, opción A): una tabla para todos los tipos.
    ``config`` la valida ``interactive.validate_config`` al escribir y al leer. Catálogo
    global, sin RLS."""

    __tablename__ = "interactive_blocks"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    type: Mapped[UnitBlockType] = mapped_column(
        Enum(UnitBlockType, name="unit_block_type", create_type=False), nullable=False
    )
    config: Mapped[dict] = mapped_column(JSONB, nullable=False)


class InteractiveBlockResponse(Base):
    """Respuesta de una persona a una dinámica. **Privada**: la lee solo su dueño. RLS por
    org (tenant_isolation) más filtro por ``user_id`` en ``interactive.py``."""

    __tablename__ = "interactive_block_responses"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    unit_block_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("unit_blocks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    payload: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class LearningUnitAttempt(Base):
    """Intento de un user sobre una unit. Único por ``(user_id, unit_id)`` —
    los replays reusan la misma row (ver reglas de completion en el router).
    RLS por ``org_id`` (única tabla de Learning Units con RLS)."""

    __tablename__ = "learning_unit_attempts"
    __table_args__ = (UniqueConstraint("user_id", "unit_id", name="uq_attempt_user_unit"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    unit_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("learning_units.id", ondelete="CASCADE"), nullable=False, index=True
    )
    org_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    block_progress: Mapped[list[BlockProgress]] = relationship(
        "BlockProgress", back_populates="attempt", cascade="all, delete-orphan"
    )
    quiz_responses: Mapped[list[QuizResponse]] = relationship(
        "QuizResponse", back_populates="attempt", cascade="all, delete-orphan"
    )
    reflection_texts: Mapped[list[ReflectionText]] = relationship(
        "ReflectionText", back_populates="attempt", cascade="all, delete-orphan"
    )


class BlockProgress(Base):
    """Progreso de un user en un bloque puntual de su attempt actual."""

    __tablename__ = "block_progress"
    __table_args__ = (UniqueConstraint("attempt_id", "unit_block_id"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("learning_unit_attempts.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    unit_block_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("unit_blocks.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[BlockProgressStatus] = mapped_column(
        Enum(BlockProgressStatus, name="block_progress_status", create_type=False), nullable=False
    )
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    attempt: Mapped[LearningUnitAttempt] = relationship("LearningUnitAttempt", back_populates="block_progress")


class QuizResponse(Base):
    """Respuesta enviada a una ``QuizQuestion``. ``response_data`` guarda el
    payload crudo (forma depende de ``question_type`` — ver
    ``hg.modules.learning_units.schemas.QuizSubmitPayload``)."""

    __tablename__ = "quiz_responses"
    __table_args__ = (UniqueConstraint("attempt_id", "question_id"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("learning_unit_attempts.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("quiz_questions.id", ondelete="CASCADE"), nullable=False
    )
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    response_data: Mapped[dict] = mapped_column(JSONB, nullable=False)
    responded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    attempt: Mapped[LearningUnitAttempt] = relationship("LearningUnitAttempt", back_populates="quiz_responses")


class ReflectionText(Base):
    """Texto de reflexión enviado. Privado — solo visible al user y agregados
    anónimos para manager/RRHH (Fase 6)."""

    __tablename__ = "reflection_texts"
    __table_args__ = (
        UniqueConstraint("attempt_id", "reflection_block_id"),
        CheckConstraint("char_length(text) BETWEEN 30 AND 500", name="ck_reflection_texts_length"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("learning_unit_attempts.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    reflection_block_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("reflection_blocks.id", ondelete="CASCADE"), nullable=False
    )
    text: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    attempt: Mapped[LearningUnitAttempt] = relationship(
        "LearningUnitAttempt", back_populates="reflection_texts"
    )


MODULE_ASSIGNMENT_STATUSES = ("assigned", "in_progress", "completed", "skipped")


class ModuleAssignment(Base):
    """Asignación de una learning unit a un colaborador por su manager/admin
    (cierre-beta TASK 3). Es ADITIVA: no restringe qué módulos ve el usuario,
    solo los marca ("Asignado por tu manager") y los prioriza. RLS por org
    (tenant_isolation), igual que enrollments."""

    __tablename__ = "module_assignments"
    __table_args__ = (
        UniqueConstraint("user_id", "learning_unit_id", name="uq_module_assignment_user_unit"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    learning_unit_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("learning_units.id", ondelete="CASCADE"), nullable=False, index=True
    )
    assigned_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL")
    )
    # "assigned" | "in_progress" | "completed" | "skipped" (validado en el schema).
    status: Mapped[str] = mapped_column(String(20), server_default="assigned", nullable=False)
    note: Mapped[str | None] = mapped_column(Text)
    due_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class OrgModuleAssignment(Base):
    """Módulo asignado a una ORGANIZACIÓN: cada miembro que entra a la org recibe
    un `ModuleAssignment` por cada fila (ver `org_modules.apply_org_modules`). RLS
    por org (tenant_isolation)."""

    __tablename__ = "org_module_assignments"
    __table_args__ = (
        UniqueConstraint("org_id", "learning_unit_id", name="uq_org_module_assignment_org_unit"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    learning_unit_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("learning_units.id", ondelete="CASCADE"), nullable=False, index=True
    )
    assigned_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL")
    )
    note: Mapped[str | None] = mapped_column(Text)
    due_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# "commitment" lo escribe solo el bloque `commitment` (interactive.py), no POST /me/tips.
SAVED_TIP_SOURCES = ("solution", "reflection", "custom", "commitment")


class SavedTip(Base):
    """Tip guardado por el usuario en su Plan de Acción (cierre-beta TASK 5).
    Viene del botón "Guardar en mi cuaderno" de un módulo, o custom. RLS por org."""

    __tablename__ = "saved_tips"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    learning_unit_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("learning_units.id", ondelete="SET NULL"), index=True
    )
    block_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    tip_text: Mapped[str] = mapped_column(Text, nullable=False)
    # Ver SAVED_TIP_SOURCES (validado en el schema).
    source: Mapped[str] = mapped_column(String(20), server_default="custom", nullable=False)
    dimension_code: Mapped[str | None] = mapped_column(String(10), index=True)
    is_completed: Mapped[bool] = mapped_column(Boolean, server_default="false", nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    order_index: Mapped[int] = mapped_column(Integer, server_default="0", nullable=False)
    saved_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class UnitContentFeedback(Base):
    """¿La unit se entendió y sirvió? (UR-05). Sin ``user_id`` a propósito: ver
    ``content_feedback``. RLS por org; ``org_id`` nunca se reporta."""

    __tablename__ = "unit_content_feedback"
    __table_args__ = (
        UniqueConstraint("unit_id", "respondent_hash", name="uq_unit_content_feedback_respondent"),
        CheckConstraint("char_length(comment) <= 500", name="ck_unit_content_feedback_comment_len"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    unit_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("learning_units.id", ondelete="CASCADE"), nullable=False
    )
    respondent_hash: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    understood: Mapped[bool | None] = mapped_column(Boolean)
    useful: Mapped[bool | None] = mapped_column(Boolean)
    comment: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


DYNAMIC_BLOCK_TYPES = frozenset({
    "commitment", "predict_reveal", "scenario", "sort_cards", "reframe", "dialogue",
    "perspective", "spectrum", "teach_back", "respiro", "game",
})

# Resolución del FK polimórfico de UnitBlock.block_id → tabla de template.
BLOCK_TYPE_TO_MODEL: dict[UnitBlockType, type] = {
    UnitBlockType.video_intro: VideoBlock,
    UnitBlockType.video_teaching: VideoBlock,
    UnitBlockType.video_closing: VideoBlock,
    UnitBlockType.text_context: TextBlock,
    UnitBlockType.text_evidence: TextBlock,
    UnitBlockType.text_solution: TextBlock,
    UnitBlockType.text_reflection: TextBlock,
    UnitBlockType.quiz_recall: QuizBlock,
    UnitBlockType.reflection_write: ReflectionBlock,
    **{UnitBlockType(t): InteractiveBlock for t in DYNAMIC_BLOCK_TYPES},
}
