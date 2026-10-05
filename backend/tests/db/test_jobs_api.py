"""/internal/jobs/*: only Airflow calls them, with the shared bearer token (ADR-0004)."""

import pytest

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


def test_job_of_a_later_stage_is_not_there_yet(api):
    r = api.post("/internal/jobs/recompute-status", headers={"Authorization": "Bearer test-token"})
    assert r.status_code == 404
