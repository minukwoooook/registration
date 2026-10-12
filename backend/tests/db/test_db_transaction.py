"""One request = one connection = one transaction (app.db.get_conn)."""

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.api.errors import ApiError, install_error_handlers
from app.db import get_conn, lifespan
from app.engine import query_executor
from app.engine.query_executor import QueryPurpose
from tests.db.helpers import make_settings

SLOW = "SELECT COUNT(*) VALUE FROM ALL_OBJECTS a, ALL_OBJECTS b, ALL_OBJECTS c"


def _insert(conn, code: str) -> None:
    with conn.cursor() as cur:
        cur.execute("INSERT INTO R_CODE (CODE_GROUP, CODE, CODE_NAME) VALUES ('T', :c, :c)", c=code)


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

    @app.post("/lost")
    def lost(conn=Depends(get_conn)):
        _insert(conn, "A")
        query_executor.execute(conn, SLOW, QueryPurpose.SUBCAT_LIST, {}, timeout_ms=1)

    @app.post("/crash")
    def crash(conn=Depends(get_conn)):
        _insert(conn, "A")
        raise RuntimeError("boom")

    with TestClient(app, raise_server_exceptions=False) as c:
        yield c


def _codes(conn) -> list[str]:
    with conn.cursor() as cur:
        cur.execute("SELECT CODE FROM R_CODE WHERE CODE_GROUP = 'T' ORDER BY CODE")
        return [r[0] for r in cur.fetchall()]


def test_successful_request_commits(admin_conn, client):
    assert client.post("/ok").status_code == 200
    assert _codes(admin_conn) == ["A", "B"]


def test_api_error_rolls_back(admin_conn, client):
    assert client.post("/fail").status_code == 409
    assert _codes(admin_conn) == []


def test_a_query_timeout_that_closes_the_connection_answers_with_that_timeout(admin_conn, client):
    # The closed connection cannot roll back; the server already did, and the response is the
    # timeout rather than a "not connected" error from the rollback.
    r = client.post("/lost")
    assert r.status_code == 422
    assert r.json()["code"] == "QUERY_REJECTED"
    assert [f["reason"] for f in r.json()["fields"]] == ["TIMEOUT"]
    assert _codes(admin_conn) == []
    assert client.post("/ok").status_code == 200  # the pool hands out a working connection


def test_unexpected_error_rolls_back(admin_conn, client):
    assert client.post("/crash").status_code == 500
    assert _codes(admin_conn) == []
