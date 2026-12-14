"""Request ID and the per-request log line (architecture.md → 로그)."""

import logging

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.errors import ApiError, install_error_handlers
from app.api.request_log import RequestLog
from app.logging_config import install_record_factory, set_user

log = logging.getLogger("app.test")


def _app() -> FastAPI:
    install_record_factory()
    app = FastAPI()
    install_error_handlers(app)
    app.add_middleware(RequestLog)

    @app.get("/work/{item_id}")
    def work(item_id: int):  # a sync endpoint: runs in the thread pool
        set_user("pm01")
        log.info("working on %s", item_id)
        return {"ok": True}

    @app.get("/rule")
    def rule():
        set_user("pm01")
        raise ApiError(409, "RULE_VIOLATION", "막혔습니다", [{"field": "x", "reason": "y"}])

    @app.get("/boom")
    def boom():
        raise RuntimeError("kaboom")

    @app.get("/healthz")
    def healthz():
        return {"status": "ok"}

    return app


def _lines(caplog, name: str) -> list[logging.LogRecord]:
    return [r for r in caplog.records if r.name == name]


def test_every_line_of_a_request_carries_the_id_returned_in_the_header(caplog):
    caplog.set_level(logging.INFO)
    r = TestClient(_app()).get("/work/7?secret=abc")
    assert r.status_code == 200
    rid = r.headers["X-Request-Id"]
    assert rid
    (work,) = [rec for rec in _lines(caplog, "app.test")]
    assert work.request_id == rid
    (line,) = _lines(caplog, "app.request")
    assert line.request_id == rid
    msg = line.getMessage()
    assert msg.startswith("GET /work/7 200 ")
    assert msg.endswith("ms user=pm01")
    assert "secret" not in msg  # the query string is not logged


def test_two_requests_get_different_ids():
    client = TestClient(_app())
    assert (
        client.get("/work/1").headers["X-Request-Id"]
        != client.get("/work/1").headers["X-Request-Id"]
    )


def test_an_error_response_logs_its_code_message_and_fields(caplog):
    caplog.set_level(logging.INFO)
    r = TestClient(_app()).get("/rule")
    assert r.status_code == 409
    (err,) = _lines(caplog, "app.api.errors")
    assert err.request_id == r.headers["X-Request-Id"]
    assert err.getMessage() == '409 RULE_VIOLATION 막혔습니다 [{"field": "x", "reason": "y"}]'
    (line,) = _lines(caplog, "app.request")
    assert line.getMessage().startswith("GET /rule 409 ")


def test_an_unhandled_error_is_logged_with_its_traceback_and_still_answers_500(caplog):
    caplog.set_level(logging.INFO)
    r = TestClient(_app(), raise_server_exceptions=False).get("/boom")
    assert r.status_code == 500
    errors = [rec for rec in _lines(caplog, "app.request") if rec.levelno == logging.ERROR]
    (err,) = errors
    assert err.exc_info and "kaboom" in str(err.exc_info[1])
    (line,) = [rec for rec in _lines(caplog, "app.request") if rec.levelno == logging.INFO]
    assert line.getMessage().startswith("GET /boom 500 ")
    assert line.request_id == err.request_id != "-"


def test_health_probes_are_not_logged(caplog):
    caplog.set_level(logging.INFO)
    TestClient(_app()).get("/healthz")
    assert _lines(caplog, "app.request") == []  # probes are not logged


def test_lines_outside_a_request_have_no_id(caplog):
    install_record_factory()
    caplog.set_level(logging.INFO)
    log.info("outside")
    assert caplog.records[-1].request_id == "-"


def test_a_long_user_id_is_cut(caplog):
    app = _app()

    @app.get("/who")
    def who():
        set_user("x" * 200)
        return {}

    caplog.set_level(logging.INFO)
    TestClient(app).get("/who")
    (line,) = _lines(caplog, "app.request")
    assert line.getMessage().endswith("user=" + "x" * 64)
