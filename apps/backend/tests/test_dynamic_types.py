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

VALID: list[tuple[str, dict[str, Any]]] = [
    ("respiro", BREATH),
    ("respiro", CONTEMPLATION),
    ("respiro", GROUNDING),
    ("respiro", REHEARSAL),
]
INVALID: list[tuple[str, dict[str, Any]]] = [
    ("respiro", {"kind": "siesta"}),
    ("respiro", BREATH | {"cycles": 7}),
    ("respiro", BREATH | {"pattern": "fuego"}),
    ("respiro", CONTEMPLATION | {"seconds": 10}),
    ("respiro", CONTEMPLATION | {"audio_url": "http://inseguro.test/a.mp3"}),
    ("respiro", GROUNDING | {"steps": ["uno"]}),
    ("respiro", REHEARSAL | {"steps": [{"title": "Solo uno", "prompt": "x"}]}),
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
