"""Progreso actual de las units de Carrera L1 a L3 antes de Wave 3 (W3-11).

**Solo lectura y sin datos de personas.** Pensado para correr contra producción con
una conexión de solo lectura: la URL se pasa explícita (``--database-url`` o
``NEON_READONLY_URL``), nunca sale de ``DATABASE_URL``. Todo corre en una transacción
``READ ONLY`` que siempre se revierte.

Por unit escribe solo agregados: personas que la empezaron y la completaron, cuántas
empresas, última actividad y uso en rutas custom y asignaciones. Ningún nombre,
correo, id ni empresa sale del script.

El código de Wave 3 de cada unit se arma con el pilar equivalente (``AI`` →
``FNDAI``; ``FNDESP`` y ``FNDETH`` no tienen units anteriores) y se busca en el
``inventario.csv`` de W3-00. Las que no tienen código en Wave 3 van además a un
archivo aparte.

Salida en ``--out`` (default: ``Docs/wave3`` junto al repo, fuera de git):

- ``progreso_actual.csv``: una fila por unit.
- ``progreso_sin_codigo_wave3.csv``: las mismas filas, solo las que no tienen código en Wave 3.

Uso::

    NEON_READONLY_URL=postgresql+psycopg://… python -m hg.scripts.wave3_progress_report
"""
from __future__ import annotations

import argparse
import csv
import logging
import os
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from sqlalchemy import create_engine, distinct, func, select, text
from sqlalchemy.orm import Session

from hg.modules.identity.models import Organization
from hg.modules.learning_units.models import (
    BlockProgress,
    LearningUnit,
    LearningUnitAttempt,
    ModuleAssignment,
    OrgModuleAssignment,
)
from hg.modules.learning_units.unit_code import UnitCode, format_unit_code
from hg.modules.paths.models import CustomPath, CustomPathItem

log = logging.getLogger("hg.wave3_progress_report")

DIMENSION = "CP"
LEVELS = ("L1", "L2", "L3")
# Pilar actual → pilar de Wave 3. El resto (P1…P5) se llama igual.
WAVE3_PILLAR = {"AI": "FNDAI"}
DEFAULT_OUT = Path(__file__).resolve().parents[6] / "Docs" / "wave3"

CSV_FIELDS = (
    "slug", "codigo", "pilar", "codigo_wave3", "en_wave3", "estado",
    "personas_empezaron", "personas_completaron", "empresas", "ultima_actividad",
    "rutas_custom", "asignaciones_personas", "asignaciones_orgs",
)


@dataclass(frozen=True)
class UnitRow:
    slug: str
    codigo: str
    pilar: str
    codigo_wave3: str
    en_wave3: bool
    estado: str
    personas_empezaron: int
    personas_completaron: int
    empresas: int
    ultima_actividad: datetime | None
    rutas_custom: int
    asignaciones_personas: int
    asignaciones_orgs: int

    def as_csv(self) -> dict[str, Any]:
        return {
            **self.__dict__,
            "en_wave3": "si" if self.en_wave3 else "no",
            "ultima_actividad": self.ultima_actividad.date().isoformat() if self.ultima_actividad else "",
        }


# ─────────────────────────── Puras ───────────────────────────


def wave3_pillar(pillar: str | None) -> str | None:
    return WAVE3_PILLAR.get(pillar, pillar) if pillar else None


def unit_codes(unit: LearningUnit) -> tuple[str, str]:
    """(código actual, código de Wave 3) de la unit; vacíos si le falta pilar o número."""
    if unit.unit_number is None or unit.pillar_code is None:
        return "", ""
    level = int(unit.level_code[1:])

    def fmt(pillar: str | None) -> str:
        return format_unit_code(
            UnitCode(dimension=unit.dimension_code, level=level, pillar=pillar, number=unit.unit_number or 0)
        )

    return fmt(unit.pillar_code), fmt(wave3_pillar(unit.pillar_code))


def unit_status(unit: LearningUnit) -> str:
    if unit.superseded_by_unit_id is not None:
        return "reemplazada"
    return "publicada" if unit.published_at is not None else "borrador"


def read_wave3_codes(inventory: Path) -> set[str]:
    """Códigos de Wave 3 del ``inventario.csv`` de W3-00 (columna ``codigo``)."""
    with inventory.open(encoding="utf-8", newline="") as fh:
        return {row["codigo"].strip() for row in csv.DictReader(fh) if row.get("codigo")}


# ─────────────────────────── Base ───────────────────────────


def _by_unit(db: Session, stmt: Any) -> dict[Any, Any]:
    """``unit_id`` → valor, de una consulta de dos columnas agrupada por unit."""
    return {row[0]: row[1] for row in db.execute(stmt)}


def collect(db: Session, wave3_codes: set[str]) -> list[UnitRow]:
    units = list(
        db.scalars(
            select(LearningUnit)
            .where(LearningUnit.dimension_code == DIMENSION, LearningUnit.level_code.in_(LEVELS))
            .order_by(LearningUnit.slug)
        )
    )
    ids = [u.id for u in units]
    if not ids:
        return []
    attempt = LearningUnitAttempt
    started = _by_unit(db, select(attempt.unit_id, func.count(distinct(attempt.user_id)))
                             .where(attempt.unit_id.in_(ids)).group_by(attempt.unit_id))
    completed = _by_unit(db, select(attempt.unit_id, func.count(distinct(attempt.user_id)))
                               .where(attempt.unit_id.in_(ids), attempt.completed_at.is_not(None))
                               .group_by(attempt.unit_id))
    companies = _by_unit(db, select(attempt.unit_id, func.count(distinct(Organization.company_id)))
                               .join(Organization, Organization.id == attempt.org_id)
                               .where(attempt.unit_id.in_(ids)).group_by(attempt.unit_id))
    last_attempt = _by_unit(db,
        select(attempt.unit_id, func.max(func.greatest(attempt.started_at, attempt.completed_at)))
        .where(attempt.unit_id.in_(ids)).group_by(attempt.unit_id)
    )
    last_block = _by_unit(db,
        select(attempt.unit_id, func.max(BlockProgress.submitted_at))
        .join(BlockProgress, BlockProgress.attempt_id == attempt.id)
        .where(attempt.unit_id.in_(ids)).group_by(attempt.unit_id)
    )
    paths = _by_unit(db, select(CustomPathItem.learning_unit_id, func.count(distinct(CustomPath.id)))
                           .join(CustomPath, CustomPath.id == CustomPathItem.custom_path_id)
                           .where(CustomPathItem.learning_unit_id.in_(ids), CustomPath.is_active.is_(True))
                           .group_by(CustomPathItem.learning_unit_id))
    assigned = _by_unit(db, select(ModuleAssignment.learning_unit_id, func.count())
                              .where(ModuleAssignment.learning_unit_id.in_(ids))
                              .group_by(ModuleAssignment.learning_unit_id))
    org_assigned = _by_unit(db, select(OrgModuleAssignment.learning_unit_id, func.count())
                                  .where(OrgModuleAssignment.learning_unit_id.in_(ids))
                                  .group_by(OrgModuleAssignment.learning_unit_id))

    rows = []
    for u in units:
        code, code_w3 = unit_codes(u)
        last = [d for d in (last_attempt.get(u.id), last_block.get(u.id)) if d is not None]
        rows.append(UnitRow(
            slug=u.slug, codigo=code, pilar=u.pillar_code or "", codigo_wave3=code_w3,
            en_wave3=bool(code_w3) and code_w3 in wave3_codes, estado=unit_status(u),
            personas_empezaron=started.get(u.id, 0), personas_completaron=completed.get(u.id, 0),
            empresas=companies.get(u.id, 0), ultima_actividad=max(last) if last else None,
            rutas_custom=paths.get(u.id, 0), asignaciones_personas=assigned.get(u.id, 0),
            asignaciones_orgs=org_assigned.get(u.id, 0),
        ))
    return rows


def _warn_if_rls_hides_rows(db: Session) -> None:
    bypass = db.scalar(text("SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user"))
    if not bypass:
        log.warning("El rol de la base no ve a través de RLS: intentos y asignaciones van a salir en 0.")


# ─────────────────────────── Corrida ───────────────────────────


def write_csv(path: Path, rows: list[UnitRow]) -> None:
    with path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=CSV_FIELDS)
        writer.writeheader()
        writer.writerows(r.as_csv() for r in rows)


def report(db: Session, wave3_codes: set[str], out: Path) -> list[UnitRow]:
    out.mkdir(parents=True, exist_ok=True)
    _warn_if_rls_hides_rows(db)
    rows = collect(db, wave3_codes)
    missing = [r for r in rows if not r.en_wave3]
    write_csv(out / "progreso_actual.csv", rows)
    write_csv(out / "progreso_sin_codigo_wave3.csv", missing)
    log.info("units=%d · con progreso=%d · sin código en Wave 3=%d → %s", len(rows),
             sum(r.personas_empezaron > 0 for r in rows), len(missing), out)
    for r in missing:
        log.info("sin código en Wave 3: %s (%s) · empezaron=%d", r.slug, r.codigo or "sin código",
                 r.personas_empezaron)
    return rows


def main(argv: list[str] | None = None) -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--database-url", default=os.environ.get("NEON_READONLY_URL"),
                        help="conexión de solo lectura (default: NEON_READONLY_URL)")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--inventory", type=Path, help="inventario.csv de W3-00 (default: <out>/inventario.csv)")
    args = parser.parse_args(argv)
    if not args.database_url:
        raise SystemExit("Falta la conexión: pasá --database-url o definí NEON_READONLY_URL.")
    inventory = args.inventory or args.out / "inventario.csv"
    if not inventory.exists():
        raise SystemExit(f"No encuentro {inventory}: corré antes wave3_export_inputs o pasá --inventory.")

    engine = create_engine(args.database_url, pool_pre_ping=True)
    try:
        with Session(engine) as db:
            db.execute(text("SET TRANSACTION READ ONLY"))
            try:
                report(db, read_wave3_codes(inventory), args.out)
            finally:
                db.rollback()
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
