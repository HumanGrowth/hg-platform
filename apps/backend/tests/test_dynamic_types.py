"""Forma de cada dinámica y cómo se evalúa su respuesta (UR-11 en adelante · ADR-0019)."""
from __future__ import annotations

from typing import Any

import pytest
from sqlalchemy import select

from hg.modules.learning_units.dynamic_types import DYNAMICS
from hg.modules.learning_units.interactive import validate_config
from hg.modules.learning_units.models import DYNAMIC_BLOCK_TYPES, SavedTip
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

CITATION = {"text": "Encuesta", "source": "WEF", "year": 2025, "doi_or_url": "https://x.test", "tier": "observational"}
COMMITMENT = {"if_options": ["Abro el chat tarde", "Me escriben de noche"], "then_options": ["Cierro", "Espero"]}
PREDICT = {"question": "¿Cuántas?", "value": 41.5, "explanation": "Menos de la mitad.", "citation": CITATION}
SCENARIO = {"situation": "Llega un mail.", "options": [{"text": "A", "consequence": "B"}, {"text": "C", "consequence": "D"}]}
PERSPECTIVE = {
    "message": "¿Tenés un minuto?", "from": "Andrés", "emotions": ["Apuro", "Duda", "Calma", "Enojo"], "max_pick": 2,
    "lesson": "Preguntá antes de suponer.",
}
SPECTRUM = {"question": "¿Cuándo termina tu día?", "left": "A la hora", "right": "Nunca"}

DIALOGUE = {"character": "Andrés", "turns": [
    {"line": "¿Cómo venís?", "replies": [
        {"text": "Bien", "reaction": "Dale.", "note": "Cierra."}, {"text": "Trabado", "reaction": "¿Con qué?", "note": "Abre."},
    ]},
]}
REFRAME = {"sentence": "Siempre llego tarde a todo.", "flagged_words": ["siempre", "a todo"], "tags": ["Generalizar"]}
TEACH_BACK = {"prompt": "Explicalo en una frase.", "key_ideas": ["hora fija", "línea de cierre"], "model_answer": "Corto a mi hora."}
BRIDGE = {"mechanic": "associate", "title": "Puente", "rounds": [
    {"clues": ["Mar", "Café"], "answer": "Espuma", "accept_variants": ["la espuma"], "hint": "Es blanca"},
    {"clues": ["Sol", "Reloj"], "answer": "Hora"},
]}
PAIRS = {"mechanic": "associate", "title": "Pares", "pairs": [{"left": f"L{i}", "right": f"R{i}"} for i in range(3)]}
ALLOCATE = {
    "mechanic": "allocate", "title": "Tu semana", "total": 10, "options": ["Reuniones", "Foco", "Mails"],
    "reference": {"values": [3, 5, 2], "source": "Estudio X, 2024"},
}

VALID: list[tuple[str, dict[str, Any]]] = [
    ("respiro", BREATH),
    ("respiro", CONTEMPLATION),
    ("respiro", GROUNDING),
    ("respiro", REHEARSAL),
    ("sort_cards", SORT_CARDS),
    ("game", SORT_GAME | {"timed": True}),
    ("commitment", COMMITMENT | {"allow_custom": True}),
    ("predict_reveal", PREDICT),
    ("scenario", SCENARIO | {"character": "Seba"}),
    ("perspective", PERSPECTIVE),
    ("spectrum", SPECTRUM | {"note": "Solo lo ves vos."}),
    ("dialogue", DIALOGUE),
    ("reframe", REFRAME | {"example": "A veces llego tarde."}),
    ("teach_back", TEACH_BACK),
    ("game", BRIDGE),
    ("game", PAIRS),
    ("game", ALLOCATE),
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
    ("commitment", COMMITMENT | {"if_options": ["Una sola"]}),
    ("predict_reveal", PREDICT | {"value": 120}),
    ("predict_reveal", {k: v for k, v in PREDICT.items() if k != "citation"}),
    ("scenario", SCENARIO | {"options": SCENARIO["options"] * 3}),
    ("perspective", PERSPECTIVE | {"max_pick": 5}),
    ("spectrum", {k: v for k, v in SPECTRUM.items() if k != "right"}),
    ("dialogue", DIALOGUE | {"turns": DIALOGUE["turns"] * 5}),
    ("reframe", REFRAME | {"flagged_words": ["nunca"]}),
    ("teach_back", TEACH_BACK | {"key_ideas": ["una"]}),
    ("game", BRIDGE | {"pairs": PAIRS["pairs"]}),
    ("game", {"mechanic": "associate", "title": "Vacío"}),
    ("game", ALLOCATE | {"reference": {"values": [3, 5, 3], "source": "X"}}),
    ("game", ALLOCATE | {"reference": {"values": [3, 5, 2]}}),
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


@pytest.mark.parametrize(
    ("type_", "config", "answer", "payload"),
    [
        ("predict_reveal", PREDICT, {"guess": 70}, {"guess": 70}),
        ("scenario", SCENARIO, {"option": 1}, {"option": 1}),
        ("perspective", PERSPECTIVE, {"picks": [2, 0, 2]}, {"picks": [0, 2]}),
        ("spectrum", SPECTRUM, {"value": 35}, {"value": 35}),
        ("dialogue", DIALOGUE, {"replies": [1]}, {"replies": [1]}),
        ("reframe", REFRAME, {"marked": ["Siempre"], "text": " Hoy llegué tarde. "},
         {"marked": ["Siempre"], "text": "Hoy llegué tarde."}),
        ("teach_back", TEACH_BACK, {"text": "Corto a una hora fija."}, {"text": "Corto a una hora fija."}),
        ("game", BRIDGE, {"texts": ["  LA ESPUMA ", "minuto"]}, {"score": 1, "total": 2, "best": 1}),
        ("game", ALLOCATE, {"amounts": [5, 3, 2]}, {"score": 80, "total": 100, "best": 80}),
        ("game", PAIRS, {"tries": 5}, {"score": 5, "total": 3, "best": 5, "lower_is_better": True}),
    ],
)
def test_answers_are_stored_as_evaluated(
    dyn: Dynamics, type_: str, config: dict[str, Any], answer: dict[str, Any], payload: dict[str, Any]
) -> None:
    b = dyn.block(type_, config)
    assert dyn.saved(b, answer) == payload
    assert [r.payload for r in dyn.rows(b)] == [payload]


@pytest.mark.parametrize(
    ("type_", "config", "answer"),
    [
        ("predict_reveal", PREDICT, {"guess": 101}),
        ("scenario", SCENARIO, {"option": 2}),
        ("perspective", PERSPECTIVE, {"picks": [0, 1, 2]}),
        ("perspective", PERSPECTIVE, {"picks": [9]}),
        ("spectrum", SPECTRUM, {"value": -1}),
        ("commitment", COMMITMENT, {"situation": "Otra cosa", "action": "Cierro"}),
        ("dialogue", DIALOGUE, {"replies": [2]}),
        ("dialogue", DIALOGUE, {"replies": []}),
        ("reframe", REFRAME, {"marked": ["nunca"], "text": "x"}),
        ("reframe", REFRAME, {"marked": [], "text": "  "}),
        ("teach_back", TEACH_BACK, {"text": "x" * 141}),
        ("game", BRIDGE, {"tries": 4}),
        ("game", PAIRS, {"tries": 2}),
        ("game", ALLOCATE, {"amounts": [5, 5, 5]}),
    ],
)
def test_answers_out_of_the_config_are_rejected(
    dyn: Dynamics, type_: str, config: dict[str, Any], answer: dict[str, Any]
) -> None:
    assert dyn.submit(dyn.block(type_, config), answer).status_code == 422


def test_spectrum_keeps_a_private_history(dyn: Dynamics) -> None:
    b = dyn.block("spectrum", SPECTRUM)
    for value in (80, 30):
        dyn.saved(b, {"value": value})
    assert [r.payload["value"] for r in dyn.rows(b)] == [80, 30]
    assert dyn.last(b)["payload"] == {"value": 30}


def test_commitment_goes_to_the_action_plan_once(dyn: Dynamics) -> None:
    b = dyn.block("commitment", COMMITMENT | {"allow_custom": True})
    tips = select(SavedTip).where(SavedTip.user_id == dyn.user.id).order_by(SavedTip.saved_at)
    dyn.saved(b, {"situation": "Abro el chat tarde", "action": "Cierro"})
    dyn.saved(b, {"situation": "Abro el chat tarde", "action": "Le aviso a Andrés."})
    (tip,) = dyn.s.scalars(tips)
    assert tip.tip_text == "Si pasa esto: Abro el chat tarde. Hago esto: Le aviso a Andrés."
    assert (tip.source, tip.learning_unit_id, tip.dimension_code) == ("commitment", b.unit.id, "CP")
    assert dyn.rows(b) == []  # vive solo en el plan de acción

    # Uno ya cumplido no se pisa.
    tip.is_completed = True
    dyn.s.commit()
    dyn.saved(b, {"situation": "Me escriben de noche", "action": "Espero"})
    assert len(dyn.s.scalars(tips).all()) == 2
    listed = dyn.client.get("/api/v1/me/tips", headers=dyn.headers()).json()
    assert {t["source"] for t in listed} == {"commitment"}


def test_fewer_tries_is_a_better_mark(dyn: Dynamics) -> None:
    b = dyn.block("game", PAIRS, required=False)
    assert [dyn.saved(b, {"tries": t})["best"] for t in (6, 4, 9)] == [6, 4, 4]


def test_every_type_is_implemented() -> None:
    assert set(DYNAMICS) == DYNAMIC_BLOCK_TYPES
    assert {t for t, _ in VALID} == {t for t, _ in INVALID} == DYNAMIC_BLOCK_TYPES
