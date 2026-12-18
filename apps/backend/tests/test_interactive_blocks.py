"""Base de los bloques interactivos (UR-10 · ADR-0019): guardado, privacidad, importador."""
from __future__ import annotations

from typing import Any, get_args

import pytest
from pydantic import TypeAdapter
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from hg.modules.learning_units import dynamic_types
from hg.modules.learning_units.dynamic_types import (
    AnswerError,
    Dynamic,
    DynamicAnswer,
    DynamicConfig,
)
from hg.modules.learning_units.models import DYNAMIC_BLOCK_TYPES, InteractiveBlock
from hg.modules.learning_units.schemas import DynamicBlockType
from hg.modules.learning_units.services import UnitDictError, check_block_types

from ._interactive_helpers import Dynamics, dyn

__all__ = ["dyn"]


class _Config(DynamicConfig):
    question: str


class _Answer(DynamicAnswer):
    value: int


def _evaluate(_c: _Config, a: _Answer) -> dict[str, Any]:
    if a.value > 100:
        raise AnswerError("fuera de rango")
    return {"value": a.value}


@pytest.fixture(autouse=True)
def _types(monkeypatch: pytest.MonkeyPatch) -> None:
    """Tres tipos de prueba: última respuesta, historial y solo completitud."""
    adapter = TypeAdapter(_Config)
    fakes = {
        "scenario": Dynamic(adapter, _Answer, _evaluate),
        "spectrum": Dynamic(adapter, _Answer, _evaluate, history=True),
        "respiro": Dynamic(adapter),
    }
    monkeypatch.setattr(dynamic_types, "DYNAMICS", fakes)
    for module in ("interactive", "router", "services"):
        monkeypatch.setattr(f"hg.modules.learning_units.{module}.DYNAMICS", fakes)


CONFIG = {"question": "¿Dónde estás?", "eyebrow": "Hoy"}


def test_types_are_the_same_everywhere() -> None:
    assert set(get_args(DynamicBlockType)) == DYNAMIC_BLOCK_TYPES


def test_latest_answer_replaces_and_completes_the_unit(dyn: Dynamics) -> None:
    b = dyn.block("scenario", CONFIG)
    assert dyn.last(b) is None
    for value in (10, 20):
        r = dyn.submit(b, {"value": value})
        assert r.json() == {"payload": {"value": value}, "block_completed": True}
    assert [row.payload for row in dyn.rows(b)] == [{"value": 20}]
    assert dyn.last(b)["payload"] == {"value": 20}
    attempt = dyn.client.get(f"/api/v1/modulos/{b.unit.slug}/attempt", headers=dyn.headers()).json()
    assert attempt["completed_at"] is not None


def test_history_keeps_one_row_per_answer(dyn: Dynamics) -> None:
    b = dyn.block("spectrum", CONFIG)
    for value in (10, 70):
        dyn.saved(b, {"value": value})
    assert [row.payload["value"] for row in dyn.rows(b)] == [10, 70]
    assert dyn.last(b)["payload"] == {"value": 70}


def test_answers_are_private(dyn: Dynamics) -> None:
    b = dyn.block("scenario", CONFIG)
    dyn.saved(b, {"value": 10})
    peer = dyn.factory.make_user(org=dyn.org)
    dyn.graduate(b, peer)
    assert dyn.last(b, peer) is None


def test_responses_are_isolated_by_org(dyn: Dynamics) -> None:
    b = dyn.block("scenario", CONFIG)
    dyn.saved(b, {"value": 10})
    other = dyn.factory.make_org()
    s = dyn.s
    count = text("SELECT count(*) FROM interactive_block_responses WHERE unit_block_id = :b")
    try:
        s.execute(text("SET LOCAL ROLE hg_app"))
        for org_id, expected in ((dyn.org.id, 1), (other.id, 0)):
            s.execute(text("SELECT set_config('app.current_org_id', :o, true)"), {"o": str(org_id)})
            assert s.scalar(count, {"b": b.ub.id}) == expected
        with pytest.raises(DBAPIError):
            s.execute(
                text(
                    "INSERT INTO interactive_block_responses (id, org_id, user_id, unit_block_id, payload) "
                    "VALUES (gen_random_uuid(), :o, :u, :b, '{}')"
                ),
                {"o": dyn.org.id, "u": dyn.user.id, "b": b.ub.id},
            )
    finally:
        s.rollback()


@pytest.mark.parametrize("answer", [{}, {"value": "x"}, {"value": 1, "extra": 1}, {"value": 500}])
def test_invalid_answers_are_rejected(dyn: Dynamics, answer: dict[str, Any]) -> None:
    b = dyn.block("scenario", CONFIG)
    assert dyn.submit(b, answer).status_code == 422
    assert dyn.rows(b) == []


def test_answer_types_cannot_be_completed_without_answering(dyn: Dynamics) -> None:
    b = dyn.block("scenario", CONFIG)
    assert dyn.client.post(f"{b.base}/complete", headers=dyn.headers()).status_code == 400
    respiro = dyn.block("respiro", CONFIG)
    assert dyn.client.post(f"{respiro.base}/complete", headers=dyn.headers()).status_code == 200
    assert dyn.submit(respiro, {"value": 1}).status_code == 422  # no guarda respuestas


def test_broken_config_never_breaks_the_unit(dyn: Dynamics) -> None:
    b = dyn.block("scenario", {"otra": "forma"})
    detail = dyn.client.get(f"/api/v1/modulos/{b.unit.slug}", headers=dyn.headers())
    assert detail.status_code == 200
    (block,) = detail.json()["blocks"]
    assert (block["block_type"], block["config"]) == ("scenario", None)
    # Obligatorio y sin forma de responder: se puede completar para no trabar a la persona.
    assert dyn.client.post(f"{b.base}/complete", headers=dyn.headers()).status_code == 200


def test_requires_an_attempt_and_an_interactive_block(dyn: Dynamics) -> None:
    b = dyn.block("scenario", CONFIG)
    peer = dyn.factory.make_user(org=dyn.org)
    dyn.graduate(b, peer)
    assert dyn.submit(b, {"value": 1}, peer).status_code == 404


def test_importer_rejects_unimplemented_and_malformed_types() -> None:
    check_block_types([{"type": "scenario", "required": False, "eyebrow": "Hoy", "question": "¿?"}])
    with pytest.raises(UnitDictError, match=r"no soportado.*'holograma'.*posición 2"):
        check_block_types([{"type": "text_context"}, {"type": "holograma"}])
    with pytest.raises(UnitDictError, match=r"no soportado.*'game'"):  # sin entrada en el registro de prueba
        check_block_types([{"type": "game"}])
    with pytest.raises(UnitDictError, match=r"posición 1 · scenario: question"):
        check_block_types([{"type": "scenario"}])


def test_admin_validates_config(dyn: Dynamics) -> None:
    from hg.modules.identity.models import UserRole

    b = dyn.block("scenario", CONFIG)
    h = dyn.headers(dyn.factory.make_user(org=dyn.org, role=UserRole.superadmin))
    url = f"/api/v1/admin/blocks/scenario/{b.content.id}"
    assert dyn.client.patch(url, json={"config": {"mal": 1}}, headers=h).status_code == 422
    r = dyn.client.patch(url, json={"config": {"question": "Nueva"}}, headers=h)
    assert r.status_code == 200, r.text
    dyn.s.expire_all()
    assert dyn.s.get(InteractiveBlock, b.content.id).config == {"question": "Nueva"}
