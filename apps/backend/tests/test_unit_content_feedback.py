"""Feedback de contenido por unit (UR-05)."""
from __future__ import annotations

from collections.abc import Generator
from datetime import UTC, datetime
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from hg.config import get_settings
from hg.modules.identity.models import UserRole
from hg.modules.learning_units.content_feedback import respondent_hash
from hg.modules.learning_units.models import LearningUnit, UnitContentFeedback

from ._lu_helpers import cleanup_units, make_unit, seed_attempt

NOW = datetime(2026, 12, 1, tzinfo=UTC)


@pytest.fixture(autouse=True)
def _secret(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "content_feedback_secret", "test-secret")


@pytest.fixture
def ctx(factory) -> Generator[SimpleNamespace, None, None]:
    s: Session = factory.session
    org = factory.make_org()
    user = factory.make_user(org=org)
    unit = make_unit(s)
    ids = [unit.id]

    def complete(u, lu: LearningUnit) -> None:
        seed_attempt(s, org_id=u.org_id, user_id=u.id, unit=lu, when=NOW, completed=True)

    def unit_(**kw) -> LearningUnit:
        u = make_unit(s, **kw)
        ids.append(u.id)
        return u

    yield SimpleNamespace(s=s, org=org, user=user, unit=unit, complete=complete, make_unit=unit_, factory=factory)
    cleanup_units(s, ids)


def _url(unit: LearningUnit) -> str:
    return f"/api/v1/me/units/{unit.id}/content-feedback"


def _rows(s: Session, unit: LearningUnit) -> list[UnitContentFeedback]:
    s.expire_all()
    return list(s.scalars(select(UnitContentFeedback).where(UnitContentFeedback.unit_id == unit.id)))


def _summary(client: TestClient, ctx, auth_headers, **params) -> list[dict]:
    admin = ctx.factory.make_user(org=ctx.org, role=UserRole.superadmin)
    r = client.get(
        "/api/v1/admin/learning-units/content-feedback", params=params, headers=auth_headers(admin)
    )
    assert r.status_code == 200, r.text
    return r.json()


def test_upsert_is_idempotent_and_editable(client: TestClient, ctx, auth_headers) -> None:
    ctx.complete(ctx.user, ctx.unit)
    h = auth_headers(ctx.user)
    assert client.get(_url(ctx.unit), headers=h).json() is None

    body = {"understood": True, "useful": False, "comment": "  Un ejemplo más cercano  "}
    for _ in range(2):
        r = client.put(_url(ctx.unit), json=body, headers=h)
        assert r.status_code == 200, r.text
    assert r.json()["comment"] == "Un ejemplo más cercano"
    assert len(_rows(ctx.s, ctx.unit)) == 1

    client.put(_url(ctx.unit), json={"understood": None, "useful": True, "comment": "   "}, headers=h)
    got = client.get(_url(ctx.unit), headers=h).json()
    assert (got["understood"], got["useful"], got["comment"]) == (None, True, None)


def test_row_has_no_user_id(client: TestClient, ctx, auth_headers) -> None:
    ctx.complete(ctx.user, ctx.unit)
    client.put(_url(ctx.unit), json={"useful": True}, headers=auth_headers(ctx.user))
    assert "user_id" not in UnitContentFeedback.__table__.columns
    (row,) = _rows(ctx.s, ctx.unit)
    assert row.respondent_hash == respondent_hash("test-secret", ctx.user.id, ctx.unit.id)


def test_requires_completed_attempt(client: TestClient, ctx, auth_headers) -> None:
    h = auth_headers(ctx.user)
    assert client.put(_url(ctx.unit), json={"useful": True}, headers=h).status_code == 409
    seed_attempt(ctx.s, org_id=ctx.org.id, user_id=ctx.user.id, unit=ctx.unit, when=NOW, completed=False)
    assert client.put(_url(ctx.unit), json={"useful": True}, headers=h).status_code == 409


def test_validation_and_errors(client: TestClient, ctx, auth_headers, monkeypatch) -> None:
    ctx.complete(ctx.user, ctx.unit)
    h = auth_headers(ctx.user)
    assert client.put(_url(ctx.unit), json={"comment": "x" * 501}, headers=h).status_code == 422
    assert client.put(_url(ctx.unit), json={"comment": "x" * 500}, headers=h).status_code == 200
    missing = f"/api/v1/me/units/{uuid4()}/content-feedback"
    assert client.get(missing, headers=h).status_code == 404
    monkeypatch.setattr(get_settings(), "content_feedback_secret", "")
    assert client.put(_url(ctx.unit), json={"useful": True}, headers=h).status_code == 503
    assert client.get(_url(ctx.unit), headers=h).status_code == 503


def test_legacy_and_replacement_are_one_unit(client: TestClient, ctx, auth_headers) -> None:
    """Respondió la legacy antes del reemplazo: la respuesta se ve y se edita desde la nueva."""
    legacy, new = ctx.unit, ctx.make_unit()
    ctx.complete(ctx.user, legacy)
    h = auth_headers(ctx.user)
    client.put(_url(legacy), json={"useful": False}, headers=h)

    legacy.superseded_by_unit_id = new.id
    ctx.s.commit()
    assert client.get(_url(new), headers=h).json()["useful"] is False
    items = {i["unit_id"]: i for i in _summary(client, ctx, auth_headers)}
    assert items[str(new.id)]["useful_no"] == 1
    assert str(legacy.id) not in items

    assert client.put(_url(new), json={"useful": True}, headers=h).status_code == 200
    assert client.put(_url(legacy), json={"useful": True}, headers=h).status_code == 200
    assert (len(_rows(ctx.s, legacy)), len(_rows(ctx.s, new))) == (0, 1)


def test_summary_aggregates_without_identity(client: TestClient, ctx, auth_headers) -> None:
    good, empty = ctx.make_unit(level_code="L2"), ctx.make_unit()
    other = ctx.factory.make_user(org=ctx.factory.make_org())  # otra org: mismo agregado
    for u in (ctx.user, other):
        for lu in (ctx.unit, good, empty):
            ctx.complete(u, lu)
    h, ho = auth_headers(ctx.user), auth_headers(other)
    client.put(_url(ctx.unit), json={"understood": True, "useful": False, "comment": "Muy largo"}, headers=h)
    client.put(_url(ctx.unit), json={"understood": False, "useful": True}, headers=ho)
    client.put(_url(good), json={"useful": True}, headers=h)
    client.put(_url(empty), json={}, headers=h)  # deseleccionó todo

    ids = {str(ctx.unit.id), str(good.id), str(empty.id)}
    items = [i for i in _summary(client, ctx, auth_headers) if i["unit_id"] in ids]
    assert [i["unit_id"] for i in items] == [str(ctx.unit.id), str(good.id)]  # peor % útil primero
    first = items[0]
    assert (first["responses"], first["understood_yes"], first["understood_no"]) == (2, 1, 1)
    assert (first["useful_yes"], first["useful_no"]) == (1, 1)
    assert [c["text"] for c in first["comments"]] == ["Muy largo"]
    assert set(first["comments"][0]) == {"text", "date"}
    dumped = str(items)
    for leak in (str(ctx.org.id), str(ctx.user.id), "hash", "org"):
        assert leak not in dumped

    l2 = [i["unit_id"] for i in _summary(client, ctx, auth_headers, level_code="L2") if i["unit_id"] in ids]
    assert l2 == [str(good.id)]
    assert _summary(client, ctx, auth_headers, date_to="2020-01-01") == []


@pytest.mark.parametrize("role", [UserRole.collaborator, UserRole.manager, UserRole.admin, UserRole.company_admin])
def test_summary_is_superadmin_only(client: TestClient, ctx, auth_headers, role: UserRole) -> None:
    u = ctx.factory.make_user(org=ctx.org, role=role)
    r = client.get("/api/v1/admin/learning-units/content-feedback", headers=auth_headers(u))
    assert r.status_code == 403


def test_rls_isolates_orgs(db: Session, factory) -> None:
    org_a, org_b = factory.make_org(), factory.make_org()
    unit = LearningUnit(slug=f"lu-{uuid4().hex[:12]}", title="T", dimension_code="CP", level_code="L1")
    db.add(unit)
    db.flush()
    for org in (org_a, org_b):
        db.add(UnitContentFeedback(org_id=org.id, unit_id=unit.id, respondent_hash=uuid4().hex * 2, useful=True))
    db.flush()

    db.execute(text("SET LOCAL ROLE hg_app"))
    db.execute(text("SELECT set_config('app.current_org_id', :o, true)"), {"o": str(org_a.id)})
    orgs = db.execute(text("SELECT org_id FROM unit_content_feedback")).scalars().all()
    assert orgs == [org_a.id]
    with pytest.raises(DBAPIError):
        db.execute(
            text(
                "INSERT INTO unit_content_feedback (id, org_id, unit_id, respondent_hash) "
                "VALUES (gen_random_uuid(), :o, :u, :h)"
            ),
            {"o": str(org_b.id), "u": str(unit.id), "h": "a" * 64},
        )


def test_handlers_never_commit(client: TestClient, ctx, auth_headers, monkeypatch) -> None:
    """Un commit a mitad de handler revierte ``SET LOCAL ROLE hg_app`` (P0 #57): tras
    guardar, la transacción tiene que seguir como ``hg_app``."""
    from hg.modules.learning_units import content_feedback as service

    ctx.complete(ctx.user, ctx.unit)
    roles: list[str] = []
    original = service.save_own

    def spy(db: Session, *a, **kw):
        row = original(db, *a, **kw)
        roles.append(db.execute(text("SELECT current_user")).scalar_one())
        return row

    monkeypatch.setattr(service, "save_own", spy)
    r = client.put(_url(ctx.unit), json={"useful": True}, headers=auth_headers(ctx.user))
    assert r.status_code == 200
    assert roles == ["hg_app"]


def test_title_emphasis_must_be_in_title(client: TestClient, ctx, auth_headers) -> None:
    h = auth_headers(ctx.factory.make_user(org=ctx.org, role=UserRole.superadmin))
    url = f"/api/v1/admin/learning-units/{ctx.make_unit(n_blocks=0).id}"  # el detalle exige bloques reales
    assert client.patch(url, json={"title_emphasis": "otra cosa"}, headers=h).status_code == 422
    r = client.patch(url, json={"title_emphasis": "Unit", "closing_message": "Bien, {nombre}."}, headers=h)
    assert r.status_code == 200, r.text
    assert (r.json()["title_emphasis"], r.json()["closing_message"]) == ("Unit", "Bien, {nombre}.")
    assert client.patch(url, json={"title": "Sin el fragmento"}, headers=h).status_code == 422
    assert client.patch(url, json={"closing_message": "x" * 401}, headers=h).status_code == 422
    assert client.patch(url, json={"title_emphasis": ""}, headers=h).json()["title_emphasis"] is None

    body = {"slug": f"t-{uuid4().hex[:8]}", "title": "Hola", "dimension_code": "CP", "level_code": "L1"}
    r = client.post("/api/v1/admin/learning-units", json={**body, "title_emphasis": "chau"}, headers=h)
    assert r.status_code == 422
