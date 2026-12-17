"""Forma de cada dinámica y cómo se evalúa su respuesta (UR-11 en adelante · ADR-0019)."""
from __future__ import annotations

from typing import Any

import pytest

from hg.modules.learning_units.interactive import validate_config
from hg.modules.learning_units.services import _block_to_create

from ._interactive_helpers import Dynamics, dyn

__all__ = ["dyn"]

BREATH = {"kind": "breath", "pattern": "box", "cycles": 4}
CONTEMPLATION = {"kind": "contemplation", "question": "¿Qué ==depende== de vos?", "seconds": 60}
GROUNDING = {"kind": "grounding", "steps": ["Cosas que ves", "Que tocás", "Que oís", "Que olés", "Que saboreás"]}
REHEARSAL = {"kind": "rehearsal", "steps": [{"title": "Antes", "prompt": "Entrás."}, {"title": "Durante", "prompt": "Hablás."}]}

CARDS = [{"text": f"Tarjeta {i}", "answer": i % 2, "explanation": "Porque sí."} for i in range(4)]
SORT_CARDS = {"labels": ["Observación", "Veredicto"], "cards": CARDS}
SORT_GAME = {"mechanic": "sort", "title": "A su lugar", "categories": ["Hoy", "Después", "Nunca"], "cards": CARDS}

VALID: list[tuple[str, dict[str, Any]]] = [
    ("respiro", BREATH),
    ("respiro", CONTEMPLATION),
    ("respiro", GROUNDING),
    ("respiro", REHEARSAL),
    ("sort_cards", SORT_CARDS),
    ("game", SORT_GAME | {"timed": True}),
]
INVALID: list[tuple[str, dict[str, Any]]] = [
    ("respiro", {"kind": "siesta"}),
    ("respiro", BREATH | {"cycles": 7}),
    ("respiro", BREATH | {"pattern": "fuego"}),
    ("respiro", CONTEMPLATION | {"seconds": 10}),
    ("respiro", CONTEMPLATION | {"audio_url": "http://inseguro.test/a.mp3"}),
    ("respiro", GROUNDING | {"steps": ["uno"]}),
    ("respiro", REHEARSAL | {"steps": [{"title": "Solo uno", "prompt": "x"}]}),
    ("sort_cards", SORT_CARDS | {"labels": ["Uno"]}),
    ("sort_cards", SORT_CARDS | {"cards": CARDS[:2]}),
    ("sort_cards", SORT_CARDS | {"cards": [*CARDS, CARDS[0] | {"answer": 2}]}),
    ("sort_cards", SORT_CARDS | {"cards": [*CARDS, CARDS[0] | {"answer": "Veredicto"}]}),
    ("game", SORT_GAME | {"mechanic": "ruleta"}),
    ("game", SORT_GAME | {"title": ""}),
]


@pytest.mark.parametrize(("type_", "config"), VALID)
def test_valid_configs_are_stable(type_: str, config: dict[str, Any]) -> None:
    """Lo guardado se vuelve a validar al leer: normalizar dos veces no cambia nada."""
    once = validate_config(type_, config | {"eyebrow": "Pausa", "clave_nueva": 1})
    assert once == validate_config(type_, once)
    assert once["eyebrow"] == "Pausa"
    assert "clave_nueva" not in once


@pytest.mark.parametrize(("type_", "config"), INVALID)
def test_invalid_configs_fail_with_the_type_name(type_: str, config: dict[str, Any]) -> None:
    with pytest.raises(ValueError, match=f"^{type_}: "):
        validate_config(type_, config)


def test_respiro_is_never_required_and_stores_nothing(dyn: Dynamics) -> None:
    block = _block_to_create({"type": "respiro", "required": True, **BREATH}, 3, {})
    assert (block.position, block.required) == (3, False)
    b = dyn.block("respiro", BREATH, required=False)
    assert dyn.submit(b, {"mood": "bien"}).status_code == 422
    assert dyn.client.post(f"{b.base}/complete", headers=dyn.headers()).status_code == 200
    assert dyn.rows(b) == []


def test_sort_cards_is_graded_by_the_server(dyn: Dynamics) -> None:
    b = dyn.block("sort_cards", SORT_CARDS)
    assert dyn.saved(b, {"answers": [0, 1, 0, 0]}) == {"answers": [0, 1, 0, 0], "score": 3, "total": 4}
    for bad in ([0, 1], [0, 1, 0, 2], [0, 1, 0, -1]):
        assert dyn.submit(b, {"answers": bad}).status_code == 422


def test_game_keeps_the_best_own_score_only(dyn: Dynamics) -> None:
    b = dyn.block("game", SORT_GAME, required=False)
    assert dyn.saved(b, {"answers": [0, 1, 0, 1]}) == {"score": 4, "total": 4, "best": 4}
    assert dyn.saved(b, {"answers": [1, 1, 0, 1]}) == {"score": 3, "total": 4, "best": 4}
    (row,) = dyn.rows(b)
    assert row.payload == {"score": 3, "total": 4, "best": 4}
    # Con otra cantidad de tarjetas la marca vieja no es comparable.
    b.content.config = SORT_GAME | {"cards": CARDS[:3]}
    dyn.s.commit()
    assert dyn.saved(b, {"answers": [0, 0, 1]})["best"] == 1
