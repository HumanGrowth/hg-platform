"""Dos units reales de Wave 3 con dinámicas: se importan, se publican y se sirven (UR-14)."""
from __future__ import annotations

import json
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

from hg.modules.learning_units.models import UnitBlock
from hg.modules.learning_units.services import (
    try_publish,
    update_unit_in_place,
    upsert_unit_from_dict,
)
from hg.scripts.sync_units_from_drive import assemble_unit_dict, sanitize_unit_json

from ._interactive_helpers import Dynamics, dyn

__all__ = ["dyn"]

FIXTURES = Path(__file__).parent / "fixtures" / "wave3"
CODES = ["CP-L1-P1-002", "CP-L2-P5-009"]
META = {"type", "required", "position"}


def _source(code: str) -> dict[str, Any]:
    return json.loads((FIXTURES / f"{code}.json").read_text())


def _import(dyn: Dynamics, source: dict[str, Any]) -> Any:
    """El mismo recorrido que el importador, con una URL de video de prueba."""
    unit_dict = assemble_unit_dict(sanitize_unit_json(source), ["https://cdn.test/v.mp4"])
    unit = upsert_unit_from_dict(dyn.s, unit_dict)
    dyn.unit_ids.append(unit.id)
    errors = try_publish(dyn.s, unit)
    dyn.s.commit()
    return unit, errors


@pytest.mark.parametrize("code", CODES)
def test_unit_imports_publishes_and_serves_every_block(dyn: Dynamics, code: str) -> None:
    source = _source(code)
    unit, errors = _import(dyn, deepcopy(source))
    assert errors == []
    assert unit.published_at is not None

    dyn.graduate(SimpleNamespace(unit=unit), dyn.user)
    r = dyn.client.get(f"/api/v1/modulos/{unit.slug}", headers=dyn.headers())
    assert r.status_code == 200, r.text
    blocks = r.json()["blocks"]
    assert [b["block_type"] for b in blocks] == [b["type"] for b in source["blocks"]]
    for served, original in zip(blocks, source["blocks"], strict=True):
        if "config" in served:
            assert served["required"] is False
            assert served["config"] == {k: v for k, v in original.items() if k not in META}


def test_dynamics_do_not_count_for_publishing(dyn: Dynamics) -> None:
    source = _source("CP-L1-P1-002")
    source["blocks"] = [b for b in source["blocks"] if b["type"] not in ("quiz_recall", "reflection_write")]
    for b in source["blocks"]:
        if b["type"] == "sort_cards":
            b["required"] = True
    _, errors = _import(dyn, source)
    assert any("quiz_recall o reflection_write" in e for e in errors)


def test_update_in_place_keeps_answers(dyn: Dynamics) -> None:
    source = _source("CP-L2-P5-009")
    unit, _ = _import(dyn, deepcopy(source))
    ub = dyn.s.query(UnitBlock).filter_by(unit_id=unit.id, block_type="spectrum").one()
    b = SimpleNamespace(unit=unit, ub=ub, base=f"/api/v1/modulos/{unit.slug}/blocks/{ub.id}")
    dyn.start(b)
    dyn.saved(b, {"value": 70})

    spectrum = next(x for x in source["blocks"] if x["type"] == "spectrum")
    spectrum["question"] = "¿Y hoy?"
    new = assemble_unit_dict(sanitize_unit_json(source), ["https://cdn.test/v.mp4"])
    report = update_unit_in_place(dyn.s, unit, new)
    dyn.s.commit()
    assert report.interactive_responses_lost == 0
    assert dyn.last(b)["payload"] == {"value": 70}

    source["blocks"].remove(spectrum)
    next(x for x in source["blocks"] if x["type"] == "text_solution")["requires_evidence_position"] = 3
    new = assemble_unit_dict(sanitize_unit_json(source), ["https://cdn.test/v.mp4"])
    report = update_unit_in_place(dyn.s, unit, new)
    dyn.s.commit()
    assert report.interactive_responses_lost == 1
