"""One request = one connection = one transaction (app.db.get_conn)."""

import oracledb
import pytest
from fastapi import BackgroundTasks, Depends, FastAPI
from fastapi.testclient import TestClient

from app.api.errors import ApiError, install_error_handlers
from app.db import after_commit, get_conn, lifespan
from app.engine import query_executor
from app.engine.query_executor import QueryPurpose
from app.main import create_app
from tests.db.helpers import ADMIN, add_user, make_settings

SLOW = "SELECT COUNT(*) VALUE FROM ALL_OBJECTS a, ALL_OBJECTS b, ALL_OBJECTS c"


def _insert(conn, code: str) -> None:
    with conn.cursor() as cur:
        cur.execute("INSERT INTO R_CODE (CODE_GROUP, CODE, CODE_NAME) VALUES ('T', :c, :c)", c=code)


@pytest.fixture
def client():
    app = FastAPI(lifespan=lifespan(make_settings()))
    install_error_handlers(app)

    @app.post("/ok")
    def ok(conn=Depends(get_conn, scope="function")):
        _insert(conn, "A")
        _insert(conn, "B")
        return {}

    @app.post("/ok-then-read")
    def ok_then_read(background: BackgroundTasks, conn=Depends(get_conn, scope="function")):
        _insert(conn, "A")

        def read():
            with app.state.pool.acquire() as other:
                app.state.seen = _codes(other)

        background.add_task(read)
        return {}

    @app.post("/after-commit")
    def with_after_commit(then: str = "ok", conn=Depends(get_conn, scope="function")):
        app.state.ran = []
        _insert(conn, "A")

        def first():
            with app.state.pool.acquire() as other:
                app.state.ran.append(("first", _codes(other)))
            if then == "task-fails":
                raise RuntimeError("task boom")

        after_commit(conn, first)
        after_commit(conn, lambda: app.state.ran.append(("second", None)))
        if then == "rollback":
            raise ApiError(409, "RULE_VIOLATION", "안 됨")
        return {}

    @app.post("/fail")
    def fail(conn=Depends(get_conn, scope="function")):
        _insert(conn, "A")
        raise ApiError(409, "RULE_VIOLATION", "안 됨")

    @app.post("/lost")
    def lost(conn=Depends(get_conn, scope="function")):
        _insert(conn, "A")
        query_executor.execute(conn, SLOW, QueryPurpose.SUBCAT_LIST, {}, timeout_ms=1)

    @app.post("/crash")
    def crash(conn=Depends(get_conn, scope="function")):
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


def _failing_commit(monkeypatch, admin_conn):
    """Every connection but admin_conn fails at COMMIT, before anything is committed."""
    real = oracledb.Connection.commit

    def commit(self):
        if self is admin_conn:
            return real(self)
        raise oracledb.DatabaseError("ORA-02091: transaction rolled back")

    monkeypatch.setattr(oracledb.Connection, "commit", commit)


def test_a_failed_commit_is_an_error_response_and_stores_nothing(admin_conn, monkeypatch):
    # The real app: a 2xx goes out only after the commit (ADR-0034).
    add_user(admin_conn, "adm01", "DESIGN_SYS", admin=True)
    _failing_commit(monkeypatch, admin_conn)
    body = {"codes": [{"code": "A", "name": "A"}]}
    with TestClient(create_app(make_settings()), raise_server_exceptions=False) as api:
        r = api.put("/api/v1/admin/codes/T", json=body, headers=ADMIN)
    assert r.status_code == 500
    assert _codes(admin_conn) == []


def test_the_endpoint_and_the_auth_adapter_share_one_connection(api, monkeypatch):
    acquired = []
    real = oracledb.ConnectionPool.acquire

    def acquire(self, *args, **kwargs):
        acquired.append(1)
        return real(self, *args, **kwargs)

    monkeypatch.setattr(oracledb.ConnectionPool, "acquire", acquire)
    assert api.get("/api/v1/admin/codes", headers=ADMIN).status_code == 200
    assert len(acquired) == 1


def test_the_commit_is_visible_when_the_response_goes_out(admin_conn, client):
    # A background task runs after the response is sent; another connection already sees the row.
    assert client.post("/ok-then-read").status_code == 200
    assert client.app.state.seen == ["A"]


def test_after_commit_work_runs_after_the_commit_in_order(admin_conn, client):
    assert client.post("/after-commit").status_code == 200
    assert client.app.state.ran == [("first", ["A"]), ("second", None)]


def test_after_commit_work_is_dropped_on_rollback(admin_conn, client):
    assert client.post("/after-commit?then=rollback").status_code == 409
    assert client.app.state.ran == []
    assert _codes(admin_conn) == []


def test_after_commit_work_is_dropped_when_the_commit_fails(admin_conn, client, monkeypatch):
    _failing_commit(monkeypatch, admin_conn)
    assert client.post("/after-commit").status_code == 500
    assert client.app.state.ran == []


def test_a_failing_after_commit_task_keeps_the_response_and_the_next_task(admin_conn, client):
    assert client.post("/after-commit?then=task-fails").status_code == 200
    assert client.app.state.ran == [("first", ["A"]), ("second", None)]
    assert _codes(admin_conn) == ["A"]


def test_after_commit_outside_a_unit_of_work_is_an_error(admin_conn):
    with pytest.raises(RuntimeError):
        after_commit(admin_conn, lambda: None)
