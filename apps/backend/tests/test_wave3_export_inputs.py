"""W3-00 · insumos de Wave 3: selección de guiones, guarda de host y formato exportado."""
from __future__ import annotations

from typing import Any

import pytest
from sqlalchemy.orm import Session

from hg.modules.learning_units.services import upsert_unit_from_dict
from hg.scripts.sync_units_from_drive import sanitize_unit_json
from hg.scripts.wave3_export_inputs import (
    check_database_host,
    latest_scripts,
    script_code,
    unit_code_of,
    unit_to_dict,
)

_MD = "text/markdown"


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("CP-L2-P5-009_La-hora-de-cierre.md", "CP-L2-P5-009"),
        ("CP-L1-IA-001_Titulo.md", "CP-L1-AI-001"),
        ("CP-L1-P1-002 - What You Heard.md", None),  # versión en inglés
        ("CP-L1-P1-002.md", None),
        ("SB_CP-L1-P1-002.jpg", None),
    ],
)
def test_script_code(name: str, expected: str | None) -> None:
    assert script_code(name) == expected


def test_latest_scripts_keeps_the_newest_text_file() -> None:
    files = [
        {"id": "viejo", "name": "CP-L1-P1-002_Lo.md", "mimeType": _MD, "modifiedTime": "2026-09-20T19:00:00Z"},
        {"id": "nuevo", "name": "CP-L1-P1-002_Lo.md", "mimeType": _MD, "modifiedTime": "2026-12-02T20:00:00Z"},
        {"id": "jpg", "name": "CP-L1-P1-002_storyboard.jpg", "mimeType": "image/jpeg",
         "modifiedTime": "2026-12-10T20:00:00Z"},
    ]
    assert {code: f["id"] for code, f in latest_scripts(files).items()} == {"CP-L1-P1-002": "nuevo"}


def test_check_database_host() -> None:
    check_database_host("postgresql+psycopg://u:p@localhost:5432/hg_dev", None)
    check_database_host("postgresql+psycopg://u:p@staging.example/db", "staging.example")
    with pytest.raises(SystemExit):
        check_database_host("postgresql+psycopg://u:p@prod.example/db", None)
    with pytest.raises(SystemExit):
        check_database_host("postgresql+psycopg://u:p@prod.example/db", "staging.example")


_QUESTIONS: list[dict[str, Any]] = [
    {"type": "single_choice", "prompt": "¿A?", "options": [
        {"text": "sí", "is_correct": True, "explanation": "bien"},
        {"text": "no", "is_correct": False, "explanation": "mal"}]},
    {"type": "true_false", "prompt": "¿V?", "correct_answer": True,
     "explanation_true": "v", "explanation_false": "f"},
    {"type": "ordering", "prompt": "Ordená", "items": [
        {"text": "uno", "explanation": None}, {"text": "dos", "explanation": None}]},
    {"type": "matching", "prompt": "Uní", "pairs": [
        {"left_text": "a", "right_text": "1", "is_distractor": False},
        {"left_text": "b", "right_text": "2", "is_distractor": False}]},
    {"type": "fill_blank", "prompt": "___", "answers": [
        {"correct_text": "x", "accept_variants": ["X"], "case_sensitive": False}]},
]
_UNIT: dict[str, Any] = {
    "slug": "w3-export-ida-y-vuelta", "title": "Antes de seguir", "title_emphasis": "seguir",
    "dimension_code": "CP", "pillar_code": "P1", "unit_number": 2, "level_code": "L1",
    "keywords": ["foco"], "closing_message": "Listo, {nombre}.",
    "blocks": [
        {"type": "video_teaching", "required": True, "video_url": "https://cdn.test/v.mp4", "duration_seconds": 90},
        {"type": "text_evidence", "required": True, "eyebrow": "DATO", "body": "Dato", "template": "stat",
         "tone": "cream", "hero_stat": {"value": "80%", "label": "de algo", "source": None},
         "citation": {"text": "t", "source": "s", "year": 2020, "doi_or_url": "x", "tier": "rct"}},
        {"type": "text_solution", "required": False, "eyebrow": "PROBÁ", "body": "Hacé",
         "requires_evidence_position": 2, "checklist_items": [{"title": "uno", "detail": None}]},
        {"type": "quiz_recall", "required": True, "eyebrow": "QUIZ", "questions": _QUESTIONS},
        {"type": "reflection_write", "required": True, "eyebrow": "VOS", "prompt": "¿Qué?",
         "min_chars": 30, "max_chars": 300},
    ],
}


def test_unit_to_dict_round_trips(db: Session) -> None:
    unit = upsert_unit_from_dict(db, sanitize_unit_json(_UNIT))
    db.refresh(unit)
    assert unit_to_dict(db, unit) == _UNIT
    assert unit_code_of(unit) == "CP-L1-P1-002"
