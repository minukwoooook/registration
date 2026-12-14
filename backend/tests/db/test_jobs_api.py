"""/internal/jobs/*: only Airflow calls them, with the shared bearer token (ADR-0004)."""

import logging
import re

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from tests.db.helpers import make_settings

JOB = "/internal/jobs/milestone-alarm"


@pytest.mark.parametrize(
    "headers",
    [{}, {"Authorization": "Bearer wrong"}, {"Authorization": "test-token"}],
)
def test_job_needs_the_token(api, headers):
    r = api.post(JOB, headers=headers)
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHENTICATED"


def test_job_with_the_token_runs(api):
    r = api.post(JOB, headers={"Authorization": "Bearer test-token"})
    assert r.status_code == 200
    assert r.json() == {"sent": 0}


def test_job_needs_no_user(api):
    r = api.post(JOB, headers={"Authorization": "Bearer test-token", "X-User-Id": "nobody"})
    assert r.status_code == 200


def test_a_token_with_non_ascii_bytes_is_401_not_500(api):
    r = api.post(JOB, headers={"Authorization": b"Bearer \xff\xfe"})
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHENTICATED"


def test_without_a_configured_token_every_call_is_refused(admin_conn):
    settings = make_settings().model_copy(update={"internal_api_token": ""})
    with TestClient(create_app(settings)) as client:
        for header in ("Bearer ", "Bearer"):
            r = client.post(JOB, headers={"Authorization": header})
            assert r.status_code == 401
            assert r.json()["code"] == "UNAUTHENTICATED"


# Each job leaves a start and an end line in the backend log, so a 504 or a slow run can be
# traced on the server (docs/airflow-dag-spec.md → 디버깅할 곳).
def test_a_job_logs_its_start_and_its_counts(api, caplog):
    caplog.set_level(logging.INFO, logger="app.api.jobs")
    api.post(JOB, headers={"Authorization": "Bearer test-token"})
    lines = [r.getMessage() for r in caplog.records if r.name == "app.api.jobs"]
    assert lines[0] == "job milestone-alarm started"
    assert re.fullmatch(r'job milestone-alarm finished in \d+\.\ds: \{"sent": 0\}', lines[1])


def test_a_failing_job_logs_the_failure(api, caplog, monkeypatch):
    def boom(*_):
        raise RuntimeError("boom")

    monkeypatch.setattr("app.services.alarms.run", boom)
    caplog.set_level(logging.INFO, logger="app.api.jobs")
    with pytest.raises(RuntimeError):
        api.post(JOB, headers={"Authorization": "Bearer test-token"})
    failed = [r for r in caplog.records if r.name == "app.api.jobs" and r.levelno == logging.ERROR]
    assert len(failed) == 1
    assert re.fullmatch(r"job milestone-alarm failed after \d+\.\ds", failed[0].getMessage())
    assert failed[0].exc_info is not None
