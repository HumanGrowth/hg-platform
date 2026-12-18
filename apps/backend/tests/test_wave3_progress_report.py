"""W3-11 · reporte de progreso de CP L1 a L3: agregados, equivalencia de pilar y sin datos de personas."""
from __future__ import annotations

import csv
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import uuid4

import pytest
from sqlalchemy.orm import Session

from hg.core.security import hash_password
from hg.modules.identity.models import Company, Organization, User, UserRole
from hg.modules.learning_units.models import (
    BlockProgress,
    BlockProgressStatus,
    LearningUnit,
    LearningUnitAttempt,
    ModuleAssignment,
    OrgModuleAssignment,
    UnitBlock,
    UnitBlockType,
)
from hg.modules.paths.models import CustomPath, CustomPathItem, CustomPathScope
from hg.scripts.wave3_progress_report import (
    CSV_FIELDS,
    collect,
    main,
    read_wave3_codes,
    report,
    unit_codes,
    wave3_pillar,
)

_NOW = datetime(2026, 12, 1, 15, tzinfo=UTC)


def _org(db: Session) -> Organization:
    company = Company(name="Empresa de prueba", slug=f"c-{uuid4().hex[:10]}", licenses_total=10)
    db.add(company)
    db.flush()
    org = Organization(name="Org de prueba", slug=f"o-{uuid4().hex[:10]}", company_id=company.id)
    db.add(org)
    db.flush()
    return org


def _user(db: Session, org: Organization) -> User:
    user = User(
        org_id=org.id, company_id=org.company_id, email=f"u-{uuid4().hex[:10]}@hgtest.test",
        hashed_password=hash_password("Passw0rd!!"), full_name="Persona de prueba",
        role=UserRole.collaborator,
    )
    db.add(user)
    db.flush()
    return user


def _unit(db: Session, slug: str, pillar: str, number: int, level: str = "L1") -> LearningUnit:
    unit = LearningUnit(
        slug=f"{slug}-{uuid4().hex[:6]}", title="T", dimension_code="CP", pillar_code=pillar,
        unit_number=number, level_code=level, published_at=_NOW,
    )
    db.add(unit)
    db.flush()
    return unit


def _attempt(db: Session, unit: LearningUnit, user: User, *, done: bool, at: datetime) -> LearningUnitAttempt:
    attempt = LearningUnitAttempt(
        unit_id=unit.id, user_id=user.id, org_id=user.org_id, started_at=at,
        completed_at=at + timedelta(minutes=5) if done else None,
    )
    db.add(attempt)
    db.flush()
    return attempt


def test_wave3_pillar_and_codes() -> None:
    assert wave3_pillar("AI") == "FNDAI"
    assert wave3_pillar("P3") == "P3"
    assert wave3_pillar(None) is None
    unit = LearningUnit(dimension_code="CP", level_code="L1", pillar_code="AI", unit_number=4)
    assert unit_codes(unit) == ("CP-L1-AI-004", "CP-L1-FNDAI-004")
    assert unit_codes(LearningUnit(dimension_code="CP", level_code="L2", pillar_code=None, unit_number=1)) == ("", "")


def test_collect_aggregates_per_unit(db: Session) -> None:
    org_a, org_b = _org(db), _org(db)
    ana, beto, caro = _user(db, org_a), _user(db, org_a), _user(db, org_b)
    ai = _unit(db, "w311-ai", "AI", 901)
    p4 = _unit(db, "w311-p4", "P4", 902, level="L3")

    _attempt(db, ai, ana, done=True, at=_NOW - timedelta(days=10))
    _attempt(db, ai, beto, done=False, at=_NOW - timedelta(days=20))
    late = _attempt(db, ai, caro, done=False, at=_NOW - timedelta(days=30))
    # La última actividad sale también del progreso por bloque, no solo del intento.
    block = UnitBlock(unit_id=ai.id, position=1, block_type=UnitBlockType.text_context, block_id=uuid4())
    db.add(block)
    db.flush()
    db.add(BlockProgress(
        attempt_id=late.id, unit_block_id=block.id, status=BlockProgressStatus.completed, submitted_at=_NOW,
    ))
    path = CustomPath(name="Ruta", scope=CustomPathScope.company, company_id=org_a.company_id)
    db.add(path)
    db.flush()
    db.add_all([
        CustomPathItem(custom_path_id=path.id, learning_unit_id=ai.id),
        ModuleAssignment(org_id=org_a.id, user_id=ana.id, learning_unit_id=ai.id),
        OrgModuleAssignment(org_id=org_b.id, learning_unit_id=ai.id),
    ])
    db.flush()

    rows = {r.slug: r for r in collect(db, {"CP-L1-FNDAI-901"})}
    row = rows[ai.slug]
    assert (row.codigo, row.pilar, row.codigo_wave3, row.en_wave3) == (
        "CP-L1-AI-901", "AI", "CP-L1-FNDAI-901", True,
    )
    assert (row.personas_empezaron, row.personas_completaron, row.empresas) == (3, 1, 2)
    assert row.ultima_actividad == _NOW
    assert (row.rutas_custom, row.asignaciones_personas, row.asignaciones_orgs) == (1, 1, 1)
    assert row.estado == "publicada"

    empty = rows[p4.slug]
    assert (empty.codigo_wave3, empty.en_wave3, empty.personas_empezaron, empty.ultima_actividad) == (
        "CP-L3-P4-902", False, 0, None,
    )


def test_report_writes_only_aggregates(db: Session, tmp_path: Path) -> None:
    org = _org(db)
    user = _user(db, org)
    unit = _unit(db, "w311-solo", "P5", 903, level="L2")
    _attempt(db, unit, user, done=True, at=_NOW)

    report(db, set(), tmp_path)

    with (tmp_path / "progreso_actual.csv").open(encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    assert tuple(rows[0]) == CSV_FIELDS
    mine = next(r for r in rows if r["slug"] == unit.slug)
    assert (mine["personas_completaron"], mine["empresas"], mine["en_wave3"], mine["ultima_actividad"]) == (
        "1", "1", "no", "2026-12-01",
    )
    text = (tmp_path / "progreso_actual.csv").read_text(encoding="utf-8")
    for private in (str(user.id), user.email, user.full_name, str(org.id), org.name, str(unit.id)):
        assert private not in text
    with (tmp_path / "progreso_sin_codigo_wave3.csv").open(encoding="utf-8") as fh:
        assert unit.slug in {r["slug"] for r in csv.DictReader(fh)}


def test_read_wave3_codes(tmp_path: Path) -> None:
    inventory = tmp_path / "inventario.csv"
    inventory.write_text("codigo,carpeta_id\nCP-L1-FNDAI-001,x\nCP-L2-P5-009,y\n", encoding="utf-8")
    assert read_wave3_codes(inventory) == {"CP-L1-FNDAI-001", "CP-L2-P5-009"}


def test_main_requires_an_explicit_connection(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("NEON_READONLY_URL", raising=False)
    with pytest.raises(SystemExit, match="NEON_READONLY_URL"):
        main(["--out", str(tmp_path)])
