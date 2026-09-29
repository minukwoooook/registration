"""One request = one connection = one transaction (app.db.get_conn)."""

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.api.errors import ApiError, install_error_handlers
from app.db import get_conn, lifespan
from tests.db.helpers import make_settings


def _insert(conn, code: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO CODE (CODE_GROUP, CODE, CODE_NAME) VALUES ('T', :c, :c)", c=code
        )


@pytest.fixture
def client():
    app = FastAPI(lifespan=lifespan(make_settings()))
    install_error_handlers(app)

    @app.post("/ok")
    def ok(conn=Depends(get_conn)):
        _insert(conn, "A")
        _insert(conn, "B")
        return {}

    @app.post("/fail")
    def fail(conn=Depends(get_conn)):
        _insert(conn, "A")
        raise ApiError(409, "RULE_VIOLATION", "안 됨")

    @app.post("/crash")
    def crash(conn=Depends(get_conn)):
        _insert(conn, "A")
        raise RuntimeError("boom")

    with TestClient(app, raise_server_exceptions=False) as c:
        yield c


def _codes(conn) -> list[str]:
    with conn.cursor() as cur:
        cur.execute("SELECT CODE FROM CODE WHERE CODE_GROUP = 'T' ORDER BY CODE")
        return [r[0] for r in cur.fetchall()]


def test_successful_request_commits(admin_conn, client):
    assert client.post("/ok").status_code == 200
    assert _codes(admin_conn) == ["A", "B"]


def test_api_error_rolls_back(admin_conn, client):
    assert client.post("/fail").status_code == 409
    assert _codes(admin_conn) == []


def test_unexpected_error_rolls_back(admin_conn, client):
    assert client.post("/crash").status_code == 500
    assert _codes(admin_conn) == []
