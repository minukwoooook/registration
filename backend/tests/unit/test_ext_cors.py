"""CORS for /api/v1/ext/* only (ADR-0043). Preflights are answered before routing, so no DB."""

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

EXT = "/api/v1/ext/systems"
ALLOWED = "https://dept-tool-a.example.com"


def _client(origins: str = "") -> TestClient:
    settings = Settings(
        db_dsn="unused",
        db_user="unused",
        db_password="unused",
        internal_api_token="test-token",
        external_api_token="ext-token",
        cors_allowed_origins=origins,
    )
    return TestClient(create_app(settings))  # no `with`: the lifespan (DB pool) does not start


def _preflight(client: TestClient, origin: str, path: str = EXT):
    return client.options(
        path,
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "Authorization",
        },
    )


def test_configured_origin_may_call_ext_with_the_key_header():
    r = _preflight(_client(f" {ALLOWED} , https://dept-tool-b.example.com,"), ALLOWED)
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == ALLOWED
    assert "authorization" in r.headers["access-control-allow-headers"].lower()
    assert "GET" in r.headers["access-control-allow-methods"]
    assert "access-control-allow-credentials" not in r.headers


@pytest.mark.parametrize(
    "origin",
    ["http://localhost:3000", "http://localhost", "https://localhost:8443", "http://127.0.0.1:5173"],
)
def test_localhost_on_any_port_is_allowed_without_configuration(origin):
    r = _preflight(_client(), origin)
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == origin


@pytest.mark.parametrize(
    "origin",
    [
        "https://other.example.com",
        "http://localhost.evil.com",
        "http://evil-localhost:3000",
        "http://localhost:3000.evil.com",
        "http://127.0.0.1.evil.com",
        "https://dept-tool-a.example.com.evil.com",
    ],
)
def test_other_origins_get_no_allow_header(origin):
    r = _preflight(_client(ALLOWED), origin)
    assert "access-control-allow-origin" not in r.headers


def test_only_get_is_allowed():
    r = _client(ALLOWED).options(
        EXT, headers={"Origin": ALLOWED, "Access-Control-Request-Method": "POST"}
    )
    # Starlette answers a disallowed method with 400; a browser fails any non-2xx preflight.
    assert r.status_code == 400
    assert "POST" not in r.headers.get("access-control-allow-methods", "")


@pytest.mark.parametrize("path", ["/api/v1/me", "/api/v1/projects", "/api/v1/internal/jobs/status"])
def test_paths_outside_ext_get_no_cors(path):
    r = _preflight(_client(ALLOWED), ALLOWED, path)
    assert "access-control-allow-origin" not in r.headers
    r = _preflight(_client(ALLOWED), "http://localhost:3000", path)
    assert "access-control-allow-origin" not in r.headers
