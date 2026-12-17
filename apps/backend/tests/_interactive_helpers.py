"""Siembra de units con dinámicas (ADR-0019) para los tests de UR-10 en adelante."""
from __future__ import annotations

from collections.abc import Callable, Generator
from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from hg.modules.learning_units.models import (
    InteractiveBlock,
    InteractiveBlockResponse,
    LearningUnitAttempt,
    ModuleAssignment,
    UnitBlock,
    UnitBlockType,
)

from ._lu_helpers import cleanup_units, make_unit


class Dynamics:
    """Una unit publicada por dinámica, con una persona que ya la empezó."""

    def __init__(self, client: TestClient, factory: Any, auth_headers: Callable[..., dict[str, str]]) -> None:
        self.client, self.factory, self.s, self._auth = client, factory, factory.session, auth_headers
        self.org = factory.make_org()
        self.user = factory.make_user(org=self.org)
        self.unit_ids: list[UUID] = []

    def block(self, type_: str, config: dict[str, Any], *, required: bool = True) -> SimpleNamespace:
        unit = make_unit(self.s, n_blocks=0)
        self.unit_ids.append(unit.id)
        content = InteractiveBlock(type=UnitBlockType(type_), config=config)
        self.s.add(content)
        self.s.flush()
        ub = UnitBlock(
            unit_id=unit.id, position=1, block_type=UnitBlockType(type_), block_id=content.id, required=required
        )
        self.s.add(ub)
        self.s.commit()
        b = SimpleNamespace(unit=unit, ub=ub, content=content, base=f"/api/v1/modulos/{unit.slug}/blocks/{ub.id}")
        self.start(b)
        return b

    def start(self, b: SimpleNamespace, user: Any = None) -> None:
        u = user or self.user
        self.graduate(b, u)
        self.s.add(LearningUnitAttempt(user_id=u.id, unit_id=b.unit.id, org_id=u.org_id, started_at=datetime.now(UTC)))
        self.s.commit()

    def graduate(self, b: SimpleNamespace, user: Any) -> None:
        """Con algo asignado, la persona sale de la restricción de onboarding."""
        self.s.add(ModuleAssignment(org_id=user.org_id, user_id=user.id, learning_unit_id=b.unit.id))
        self.s.commit()

    def headers(self, user: Any = None) -> dict[str, str]:
        return self._auth(user or self.user)

    def submit(self, b: SimpleNamespace, answer: dict[str, Any], user: Any = None) -> Any:
        return self.client.post(
            f"{b.base}/interactive/submit", json={"answer": answer}, headers=self.headers(user)
        )

    def saved(self, b: SimpleNamespace, answer: dict[str, Any]) -> dict[str, Any]:
        r = self.submit(b, answer)
        assert r.status_code == 200, r.text
        return r.json()["payload"]

    def last(self, b: SimpleNamespace, user: Any = None) -> Any:
        r = self.client.get(f"{b.base}/interactive", headers=self.headers(user))
        assert r.status_code == 200, r.text
        return r.json()

    def rows(self, b: SimpleNamespace) -> list[InteractiveBlockResponse]:
        self.s.expire_all()
        return list(self.s.scalars(
            select(InteractiveBlockResponse)
            .where(InteractiveBlockResponse.unit_block_id == b.ub.id)
            .order_by(InteractiveBlockResponse.created_at)
        ))


@pytest.fixture
def dyn(client: TestClient, factory: Any, auth_headers: Any) -> Generator[Dynamics, None, None]:
    d = Dynamics(client, factory, auth_headers)
    yield d
    s: Session = d.s
    s.rollback()
    cleanup_units(s, d.unit_ids)
