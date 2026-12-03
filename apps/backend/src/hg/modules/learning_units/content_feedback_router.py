"""Feedback de contenido (UR-05): ``/me/units/{id}/content-feedback`` y su resumen
para superadmin. Anónimo: ver ``content_feedback``."""
from __future__ import annotations

from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from hg.config import get_settings
from hg.core.deps import get_current_user, get_db_as_superadmin, require_role
from hg.db import get_db
from hg.modules.identity.models import User
from hg.modules.learning_units import content_feedback as service
from hg.modules.learning_units.models import LearningUnit, UnitContentFeedback
from hg.modules.learning_units.schemas import (
    ContentFeedbackIn,
    ContentFeedbackOut,
    ContentFeedbackSummaryItem,
)

me_router = APIRouter()
admin_router = APIRouter()


def _secret() -> str:
    secret = get_settings().content_feedback_secret
    if not secret:
        # Sin secreto no hay anonimato posible: nunca se usa un default.
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="content_feedback_not_configured")
    return secret


def _unit_or_404(db: Session, unit_id: UUID) -> None:
    if db.get(LearningUnit, unit_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="unit not found")


@me_router.get("/units/{unit_id}/content-feedback", response_model=ContentFeedbackOut | None)
def get_my_content_feedback(
    unit_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UnitContentFeedback | None:
    secret = _secret()
    _unit_or_404(db, unit_id)
    return service.find_own(db, secret, user, unit_id)


@me_router.put("/units/{unit_id}/content-feedback", response_model=ContentFeedbackOut)
def put_my_content_feedback(
    unit_id: UUID,
    body: ContentFeedbackIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UnitContentFeedback:
    secret = _secret()
    _unit_or_404(db, unit_id)
    if not service.has_completed(db, user, unit_id):
        raise HTTPException(status.HTTP_409_CONFLICT, detail="unit_not_completed")
    return service.save_own(db, secret, user, unit_id, body)


@admin_router.get("/learning-units/content-feedback", response_model=list[ContentFeedbackSummaryItem])
def content_feedback_summary(
    dimension_code: str | None = None,
    level_code: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    db: Session = Depends(get_db_as_superadmin),
    _: User = Depends(require_role("superadmin")),
) -> list[ContentFeedbackSummaryItem]:
    return service.summary(
        db, dimension_code=dimension_code, level_code=level_code, date_from=date_from, date_to=date_to
    )
