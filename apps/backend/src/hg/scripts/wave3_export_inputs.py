"""Insumos de Wave 3 (Carrera L1 a L3) en disco, para producir los ``unit.json`` (W3-00).

**Solo lectura**: Drive con scope ``drive.readonly`` y la base en una transacción
``READ ONLY`` que siempre se revierte. Solo corre contra una base local o de staging:
con cualquier otro host aborta, salvo que se nombre explícito con ``--staging-host``.

Escribe en ``--out`` (default: ``Docs/wave3`` junto al repo, fuera de git):

- ``inventario.csv``: una fila por carpeta de unidad (video, unit.json, guion, slugs
  actuales del mismo código y cuántos intentos/progreso tienen).
- ``guiones/<CÓDIGO>.md``: el guion en español más reciente de cada código.
- ``actual/<slug>.json``: las units actuales de Carrera L1 a L3, en el formato del
  ``unit.json`` (reimportables con ``upsert_unit_from_dict``).

Uso (``GOOGLE_APPLICATION_CREDENTIALS`` = la service account del sync)::

    DATABASE_URL=postgresql+psycopg://hg:hg@localhost:5432/hg_dev \\
        python -m hg.scripts.wave3_export_inputs
"""
from __future__ import annotations

import argparse
import csv
import json
import logging
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from hg.config import get_settings
from hg.modules.learning_units.models import (
    BLOCK_TYPE_TO_MODEL,
    BlockProgress,
    InteractiveBlock,
    LearningUnit,
    LearningUnitAttempt,
    QuizBlock,
    QuizQuestion,
    QuizQuestionType,
    ReflectionBlock,
    TextBlock,
    UnitBlock,
    VideoBlock,
)
from hg.modules.learning_units.unit_code import UnitCode, format_unit_code, parse_unit_code
from hg.scripts.sync_units_from_drive import (
    _DOC_MIME,
    _FOLDER_MIME,
    _VIDEO_MIME,
    _drive_export_doc,
    _drive_read_text,
    _drive_service,
    _find_unit_json,
    _vid_sort_key,
    parse_folder_name,
)

log = logging.getLogger("hg.wave3_export_inputs")

WAVE3_FOLDER_ID = "1FDnGzL_FxQ9LkSb-ZFmqWxCANPYPyZAT"
DIMENSION = "CP"
LEVELS = ("L1", "L2", "L3")
LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1", "::1", "postgres"})
# <repo>/apps/backend/src/hg/scripts/este_archivo.py → carpeta que contiene al repo.
DEFAULT_OUT = Path(__file__).resolve().parents[6] / "Docs" / "wave3"

# Guion en español: `CP-L2-P5-009_La-hora-de-cierre.md`. Las versiones en inglés llevan
# ` - ` después del código y no matchean. Un storyboard u otro adjunto no es .md ni Doc.
_SCRIPT_NAME_RE = re.compile(r"^([A-Z]{2}-L\d{1,2}-[A-Z]{1,6}\d{0,2}-\d{1,4})_", re.IGNORECASE)

CSV_FIELDS = (
    "codigo", "carpeta_id", "mp4", "mp4_duracion_s", "mp4_cantidad", "tiene_unit_json",
    "guion_id", "guion_nombre", "guion_fecha", "slugs_actuales", "intentos", "bloques_completados",
)


@dataclass
class Report:
    without_script: list[str] = field(default_factory=list)
    without_mp4: list[str] = field(default_factory=list)
    unparsed: list[str] = field(default_factory=list)


# ─────────────────────────── Puras ───────────────────────────


def check_database_host(url: str, staging_host: str | None) -> None:
    """Aborta si la base no es local ni el host de staging nombrado a mano."""
    host = make_url(url).host or "localhost"
    if host in LOCAL_HOSTS or (staging_host and host == staging_host):
        return
    raise SystemExit(
        f"La base apunta a {host!r}, que no es local. Este script solo corre contra local o "
        "staging: si es staging, pasá --staging-host con ese mismo host."
    )


def script_code(file_name: str) -> str | None:
    """Código canónico de un guion en español por su nombre, o ``None``."""
    m = _SCRIPT_NAME_RE.match(file_name.strip())
    code = parse_unit_code(m.group(1)) if m else None
    return format_unit_code(code) if code else None


def latest_scripts(files: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Código → guion más reciente (``modifiedTime`` es ISO 8601 UTC: ordena como texto)."""
    out: dict[str, dict[str, Any]] = {}
    for f in files:
        is_text = f["mimeType"] == _DOC_MIME or f["name"].lower().endswith(".md")
        code = script_code(f["name"]) if is_text else None
        if code and (code not in out or f["modifiedTime"] > out[code]["modifiedTime"]):
            out[code] = f
    return out


# ─────────────────────────── Drive ───────────────────────────


def _drive_query(service: Any, query: str, fields: str) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    token = None
    while True:
        resp = service.files().list(
            q=f"{query} and trashed=false", fields=f"nextPageToken, files({fields})",
            pageToken=token, pageSize=200, corpora="allDrives",
            supportsAllDrives=True, includeItemsFromAllDrives=True,
        ).execute()
        items.extend(resp.get("files", []))
        token = resp.get("nextPageToken")
        if not token:
            return items


def _mp4_seconds(mp4: dict[str, Any]) -> float | None:
    millis = (mp4.get("videoMediaMetadata") or {}).get("durationMillis")
    return round(int(millis) / 1000, 1) if millis else None


# ─────────────────────────── Base ───────────────────────────


def _question_to_dict(q: QuizQuestion) -> dict[str, Any]:
    out: dict[str, Any] = {"type": q.question_type.value, "prompt": q.prompt}
    if q.question_type in (QuizQuestionType.single_choice, QuizQuestionType.multiple_choice):
        out["options"] = [
            {"text": o.text, "is_correct": o.is_correct, "explanation": o.explanation} for o in q.options
        ]
        if q.multiple_choice_config is not None:
            out["scoring"] = q.multiple_choice_config.scoring.value
    elif q.question_type == QuizQuestionType.true_false and q.true_false is not None:
        out |= {
            "correct_answer": q.true_false.correct_answer,
            "explanation_true": q.true_false.explanation_true,
            "explanation_false": q.true_false.explanation_false,
        }
    elif q.question_type == QuizQuestionType.ordering:
        out["items"] = [{"text": i.text, "explanation": i.explanation} for i in q.ordering_items]
    elif q.question_type == QuizQuestionType.matching:
        out["pairs"] = [
            {"left_text": p.left_text, "right_text": p.right_text, "is_distractor": p.is_distractor}
            for p in q.matching_pairs
        ]
    elif q.question_type == QuizQuestionType.fill_blank:
        out["answers"] = [
            {
                "correct_text": a.correct_text, "accept_variants": a.accept_variants,
                "case_sensitive": a.case_sensitive,
            }
            for a in q.fill_blank_answers
        ]
    return out


def _drop_none(d: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in d.items() if v is not None}


def _block_to_dict(db: Session, ub: UnitBlock, evidence_positions: dict[Any, int]) -> dict[str, Any] | None:
    row = db.get(BLOCK_TYPE_TO_MODEL[ub.block_type], ub.block_id)
    if row is None:
        return None  # referencia colgante: no hay contenido que exportar
    out: dict[str, Any] = {"type": ub.block_type.value, "required": ub.required}
    if isinstance(row, VideoBlock):
        out |= {
            "video_url": row.video_url, "duration_seconds": row.duration_seconds,
            "eyebrow_label": row.eyebrow_label, "subtitle_url": row.subtitle_url,
            "transcript_text": row.transcript_text,
        }
    elif isinstance(row, TextBlock):
        out |= {
            "eyebrow": row.eyebrow, "body": row.body, "citation": row.citation,
            "applies_to": row.applies_to, "hero_stat": row.hero_stat,
            "checklist_items": row.checklist_items,
            "requires_evidence_position": evidence_positions.get(row.requires_evidence_block_id),
            # El unit.json lleva los tags de presentación planos en el bloque.
            **(row.presentation or {}),
        }
    elif isinstance(row, QuizBlock):
        out |= {"eyebrow": row.eyebrow, "questions": [_question_to_dict(q) for q in row.questions]}
    elif isinstance(row, ReflectionBlock):
        out |= {
            "eyebrow": row.eyebrow, "prompt": row.prompt, "min_chars": row.min_chars,
            "max_chars": row.max_chars, "example": row.example,
        }
    elif isinstance(row, InteractiveBlock):
        out |= row.config
    return _drop_none(out)


def unit_to_dict(db: Session, unit: LearningUnit) -> dict[str, Any]:
    """La unit en el formato del ``unit.json`` (inverso de ``upsert_unit_from_dict``)."""
    blocks = sorted(unit.blocks, key=lambda b: b.position)
    # text_blocks.id de cada evidencia → posición 1-indexada, para requires_evidence_position.
    evidence = {b.block_id: i for i, b in enumerate(blocks, start=1) if b.block_type.value == "text_evidence"}
    head = {
        "slug": unit.slug, "title": unit.title, "title_emphasis": unit.title_emphasis,
        "dimension_code": unit.dimension_code, "area_code": unit.area_code,
        "pillar_code": unit.pillar_code, "unit_number": unit.unit_number,
        "competency_code": unit.competency_code.value if unit.competency_code else None,
        "level_code": unit.level_code, "estimated_duration_seconds": unit.estimated_duration_seconds,
        "narrative_tone": unit.narrative_tone, "keywords": unit.keywords,
        "closing_message": unit.closing_message,
    }
    dicts = [_block_to_dict(db, b, evidence) for b in blocks]
    return {**_drop_none(head), "blocks": [d for d in dicts if d is not None]}


def unit_code_of(unit: LearningUnit) -> str | None:
    """Código del Drive (``CP-L1-P2-003``) de una unit de la base; sin Área."""
    if unit.unit_number is None:
        return None
    return format_unit_code(
        UnitCode(
            dimension=unit.dimension_code, level=int(unit.level_code[1:]),
            pillar=unit.pillar_code, number=unit.unit_number,
        )
    )


def _usage(db: Session, units: list[LearningUnit]) -> tuple[int, int]:
    """(intentos, bloques completados) de esas units."""
    ids = [u.id for u in units]
    attempts = db.scalar(
        select(func.count()).select_from(LearningUnitAttempt).where(LearningUnitAttempt.unit_id.in_(ids))
    )
    blocks = db.scalar(
        select(func.count()).select_from(BlockProgress)
        .join(LearningUnitAttempt, LearningUnitAttempt.id == BlockProgress.attempt_id)
        .where(LearningUnitAttempt.unit_id.in_(ids), BlockProgress.submitted_at.is_not(None))
    )
    return attempts or 0, blocks or 0


def _warn_if_rls_hides_attempts(db: Session) -> None:
    bypass = db.scalar(
        text("SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user")
    )
    if not bypass:
        log.warning("El rol de la base no ve a través de RLS: los intentos van a salir en 0.")


# ─────────────────────────── Corrida ───────────────────────────


def export(db: Session, service: Any, root_folder_id: str, out: Path) -> Report:
    report = Report()
    for sub in ("guiones", "actual"):
        (out / sub).mkdir(parents=True, exist_ok=True)

    _warn_if_rls_hides_attempts(db)
    units = list(
        db.scalars(
            select(LearningUnit)
            .where(LearningUnit.dimension_code == DIMENSION, LearningUnit.level_code.in_(LEVELS))
            .order_by(LearningUnit.slug)
        )
    )
    by_code: dict[str | None, list[LearningUnit]] = {}
    for unit in units:
        by_code.setdefault(unit_code_of(unit), []).append(unit)
        (out / "actual" / f"{unit.slug}.json").write_text(
            json.dumps(unit_to_dict(db, unit), ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    scripts = latest_scripts(
        _drive_query(service, f"name contains '{DIMENSION}-L'", "id,name,mimeType,modifiedTime")
    )
    folders = _drive_query(
        service, f"'{root_folder_id}' in parents and mimeType='{_FOLDER_MIME}'", "id,name,mimeType"
    )
    rows: list[dict[str, Any]] = []
    for folder in sorted(folders, key=lambda f: f["name"]):
        parsed = parse_folder_name(folder["name"])
        if parsed is None:
            report.unparsed.append(folder["name"])
            continue
        code = format_unit_code(parsed)
        children = _drive_query(
            service, f"'{folder['id']}' in parents", "id,name,mimeType,videoMediaMetadata(durationMillis)"
        )
        mp4s = sorted((c for c in children if c["mimeType"] == _VIDEO_MIME), key=lambda c: _vid_sort_key(c["name"]))
        if not mp4s:
            report.without_mp4.append(code)
        script = scripts.get(code)
        if script is None:
            report.without_script.append(code)
        else:
            read = _drive_export_doc if script["mimeType"] == _DOC_MIME else _drive_read_text
            (out / "guiones" / f"{code}.md").write_text(read(service, script["id"]), encoding="utf-8")
        current = by_code.get(code, [])
        attempts, completed = _usage(db, current) if current else (0, 0)
        rows.append({
            "codigo": code,
            "carpeta_id": folder["id"],
            "mp4": mp4s[0]["name"] if mp4s else "",
            "mp4_duracion_s": (_mp4_seconds(mp4s[0]) or "") if mp4s else "",
            "mp4_cantidad": len(mp4s),
            "tiene_unit_json": "si" if _find_unit_json(children) else "no",
            "guion_id": script["id"] if script else "",
            "guion_nombre": script["name"] if script else "",
            "guion_fecha": script["modifiedTime"] if script else "",
            "slugs_actuales": " ".join(u.slug for u in current),
            "intentos": attempts,
            "bloques_completados": completed,
        })

    with (out / "inventario.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=CSV_FIELDS)
        writer.writeheader()
        writer.writerows(rows)

    log.info("carpetas=%d · con unit.json=%d · guiones=%d · units actuales=%d → %s", len(rows),
             sum(r["tiene_unit_json"] == "si" for r in rows),
             len(rows) - len(report.without_script), len(units), out)
    for label, codes in (
        ("sin guion", report.without_script), ("sin MP4", report.without_mp4),
        ("carpetas que no parsean", report.unparsed),
    ):
        log.info("%s (%d): %s", label, len(codes), ", ".join(codes) or "—")
    return report


def main(argv: list[str] | None = None) -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--root-folder-id", default=WAVE3_FOLDER_ID)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--staging-host", help="host de la base de staging, si no es local")
    args = parser.parse_args(argv)

    check_database_host(get_settings().database_url, args.staging_host)
    from hg.db import SessionLocal

    with SessionLocal() as db:
        db.execute(text("SET TRANSACTION READ ONLY"))
        try:
            export(db, _drive_service(), args.root_folder_id, args.out)
        finally:
            db.rollback()


if __name__ == "__main__":
    main()
