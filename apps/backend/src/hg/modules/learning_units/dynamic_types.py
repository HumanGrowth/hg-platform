"""Tipos de dinámica implementados (ADR-0019): la forma de su ``config``, la de su
respuesta y cómo se evalúa.

Un tipo está **implementado** si tiene su entrada en :data:`DYNAMICS`. Agregar uno es
agregar esa entrada y su vista en el frontend (``blocks/dynamics/``). Un tipo sin entrada
lo rechazan el importador y el CMS.
"""
from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, StringConstraints, TypeAdapter


class DynamicConfig(BaseModel):
    """Base de la ``config`` de cada tipo. Las claves desconocidas se ignoran, igual que
    en el resto del ``unit.json``."""

    model_config = ConfigDict(populate_by_name=True)

    eyebrow: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] | None = None


class DynamicAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")


class AnswerError(ValueError):
    """La respuesta no corresponde a la ``config`` del bloque (→ 422)."""


@dataclass(frozen=True)
class Dynamic:
    config: TypeAdapter[Any]
    # Sin ``answer`` no se guarda nada: el bloque se completa con ``/complete``.
    answer: type[DynamicAnswer] | None = None
    # (config, respuesta) → lo que se guarda. Levanta :class:`AnswerError`.
    evaluate: Callable[[Any, Any], dict[str, Any]] | None = None
    # Una fila por respuesta en vez de pisar la anterior.
    history: bool = False
    # Va al plan de acción (``saved_tips``) y no a las respuestas.
    to_action_plan: bool = False


DYNAMICS: dict[str, Dynamic] = {}
