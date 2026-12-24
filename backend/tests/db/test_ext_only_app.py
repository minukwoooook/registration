"""EXT_ONLY: an instance that serves only the external read API (P9zzx, architecture.md →
외부 조회 API 전용 인스턴스). The screen API trusts X-User-Id alone, so it must not be there."""

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.services import sync_worker
from tests.db.helpers import ADMIN, PM, make_settings, publish_system, section, text_input

SYSTEMS = "/api/v1/ext/systems"


def _settings(**over):
    s = make_settings()
    return s.model_copy(update={"ext_only": True, **over})


@pytest.fixture
def ext_api(api):
    """Next to the normal instance (`api`, which adds pm01 and adm01), on the same schema."""
    with TestClient(create_app(_settings())) as client:
        yield client


def _token(api) -> str:
    """Issued through the normal instance, as an ADMIN does in S13."""
    r = api.post(
        "/api/v1/admin/ext-tokens", json={"type": "SYSTEM", "name": "Closed Tool"}, headers=ADMIN
    )
    assert r.status_code == 201, r.json()
    return r.json()["token"]


def _logs(conn) -> list[tuple]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT CLIENT_ID, STATUS_CODE, REQUEST_HOST FROM R_EXT_CALL_LOG ORDER BY LOG_ID"
        )
        return cur.fetchall()


def _client_id(conn) -> int:
    with conn.cursor() as cur:
        cur.execute("SELECT CLIENT_ID FROM R_EXT_CLIENT WHERE CLIENT_NAME = 'Closed Tool'")
        return cur.fetchone()[0]


def test_a_token_opens_the_ext_api_and_the_call_is_recorded(api, ext_api, admin_conn):
    token = _token(api)

    r = ext_api.get(
        SYSTEMS,
        headers={"Authorization": f"Bearer {token}", "Host": "closed-host.example.net:8000"},
    )

    assert r.status_code == 200, r.json()
    assert _logs(admin_conn) == [(_client_id(admin_conn), 200, "closed-host.example.net:8000")]


def test_every_ext_router_is_there(api, ext_api):
    """One path per router in app.api.ext: systems_router, projects_router, router."""
    publish_system(api, "DVFS", "PR", section("common", text_input("jira_key")))
    key = {"Authorization": f"Bearer {_token(api)}"}

    for path in (SYSTEMS, "/api/v1/ext/projects", "/api/v1/ext/systems/DVFS/inputs"):
        r = ext_api.get(path, headers=key)
        assert r.status_code == 200, (path, r.json())


def _outside_ext(paths) -> set:
    return {p for p in paths if p != "/healthz" and not p.startswith("/api/v1/ext/")}


def test_only_the_ext_api_and_the_liveness_check_are_served(ext_api):
    """Every route, so a router added in the wrong place cannot slip through: the app's own
    routes (/healthz, the docs) and, through the schema, every included API route."""
    app = ext_api.app
    own = {r.path for r in app.router.routes if hasattr(r, "path")}
    included = set(app.openapi()["paths"])

    assert "/healthz" in own
    assert "/api/v1/ext/systems/{system_code}/registrations" in included
    assert _outside_ext(own) == set()
    assert _outside_ext(included) == set()


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
def test_the_api_docs_are_not_there(ext_api, path):
    assert ext_api.get(path).status_code == 404


def test_a_call_without_a_token_is_still_refused(ext_api):
    assert ext_api.get(SYSTEMS).status_code == 401


@pytest.mark.parametrize(
    "path,headers",
    [
        ("/api/v1/me", PM),
        ("/api/v1/me", ADMIN),
        ("/api/v1/admin/ext-tokens", ADMIN),
        ("/api/v1/projects", PM),
    ],
)
def test_the_screen_api_is_not_there(api, ext_api, path, headers):
    assert api.get(path, headers=headers).status_code == 200  # open on the normal instance
    assert ext_api.get(path, headers=headers).status_code == 404


def test_the_internal_jobs_are_not_there_even_with_the_token(ext_api):
    r = ext_api.post(
        "/internal/jobs/recompute-status", headers={"Authorization": "Bearer test-token"}
    )
    assert r.status_code == 404


def test_the_liveness_check_answers(ext_api):
    assert ext_api.get("/healthz").status_code == 200


def test_no_sync_worker_starts_whatever_sync_workers_says(admin_conn):
    with TestClient(create_app(make_settings().model_copy(update={"sync_workers": 1}))):
        assert sync_worker._current is not None  # the normal instance starts one

    with TestClient(create_app(_settings(sync_workers=2))):
        assert sync_worker._current is None
