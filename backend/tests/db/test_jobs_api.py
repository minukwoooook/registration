"""/internal/jobs/*: only Airflow calls them, with the shared bearer token (ADR-0004)."""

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
