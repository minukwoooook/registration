"""Job runner: [지금 체크] runs every Health Check in the background and reports progress through
JOB_RUN (D6; api.md → POST /health/run-all, GET /jobs/{jobId})."""

from app.db import after_commit
from app.engine import query_executor
from app.engine.query_executor import QueryPurpose
from app.services import health
from tests.db.helpers import PM
from tests.db.test_health_api import latest, setup_reg

V1 = "/api/v1"
SLOW = "SELECT COUNT(*) VALUE FROM ALL_OBJECTS a, ALL_OBJECTS b, ALL_OBJECTS c"


def run_all(api):
    return api.post(f"{V1}/health/run-all", headers=PM)


def job(api, job_id: int) -> dict:
    r = api.get(f"{V1}/jobs/{job_id}", headers=PM)
    assert r.status_code == 200, r.json()
    return r.json()


def add_running(conn, minutes_ago: int = 0) -> int:
    with conn.cursor() as cur:
        new_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_JOB_RUN (JOB_TYPE, STATUS, TOTAL_CNT, DONE_CNT, STARTED_AT)"
            " VALUES ('HEALTH_ALL', 'RUNNING', 10, 3,"
            " SYSTIMESTAMP - NUMTODSINTERVAL(:m, 'MINUTE')) RETURNING JOB_ID INTO :id",
            m=minutes_ago,
            id=new_id,
        )
    conn.commit()
    return new_id.getvalue()[0]


def test_run_all_checks_everything_in_the_background(api, admin_conn):
    _, bad = setup_reg(api, admin_conn, code="HC1")
    _, good = setup_reg(api, admin_conn, spec="good", code="HC2")
    r = run_all(api)
    assert r.status_code == 202, r.json()
    got = job(api, r.json()["jobId"])  # TestClient finishes background tasks before returning
    assert {k: got[k] for k in ("type", "status", "total", "done", "error")} == {
        "type": "HEALTH_ALL",
        "status": "DONE",
        "total": 2,
        "done": 2,
        "error": None,
    }
    assert got["startedAt"] and got["finishedAt"]
    assert latest(admin_conn, bad)[0] == "FAIL" and latest(admin_conn, good)[0] == "OK"


def test_a_running_check_is_joined_not_started_again(api, admin_conn):
    running = add_running(admin_conn)
    r = run_all(api)
    assert r.status_code == 202
    assert r.json() == {"jobId": running}
    assert job(api, running)["status"] == "RUNNING"
    assert (job(api, running)["total"], job(api, running)["done"]) == (10, 3)


def test_a_stale_running_job_is_failed_and_a_new_one_starts(api, admin_conn):
    stale = add_running(admin_conn, minutes_ago=31)
    r = run_all(api)
    assert r.json()["jobId"] != stale
    old = job(api, stale)
    assert (old["status"], old["error"]) == ("FAILED", "Stopped")
    assert old["finishedAt"]
    assert job(api, r.json()["jobId"])["status"] == "DONE"


def test_a_job_that_breaks_is_failed(api, admin_conn, monkeypatch):
    def broken(conn, link_base, by, started, checked):
        started(5)
        raise RuntimeError("DB 연결 끊김")

    monkeypatch.setattr(health, "run_all", broken)
    got = job(api, run_all(api).json()["jobId"])
    assert (got["status"], got["total"], got["error"]) == ("FAILED", 5, "DB 연결 끊김")


def test_a_query_timeout_that_closes_the_connection_fails_the_job(api, admin_conn, monkeypatch):
    def lost(conn, link_base, by, started, checked):
        started(5)
        checked()
        query_executor.execute(conn, SLOW, QueryPurpose.HEALTH, {}, timeout_ms=1)

    monkeypatch.setattr(health, "run_all", lost)
    got = job(api, run_all(api).json()["jobId"])
    assert (got["status"], got["total"], got["done"]) == ("FAILED", 5, 1)
    assert got["error"] == "The query timed out and the DB connection was closed"
    assert got["finishedAt"]


def test_each_commit_of_a_job_runs_the_after_commit_work_registered_so_far(api, monkeypatch):
    ran = []

    def work(conn, link_base, by, started, checked):
        after_commit(conn, lambda: ran.append("before total"))
        started(2)
        ran.append("total")
        after_commit(conn, lambda: ran.append("step"))
        checked()
        ran.append("checked")
        after_commit(conn, lambda: ran.append("at finish"))

    monkeypatch.setattr(health, "run_all", work)
    assert job(api, run_all(api).json()["jobId"])["status"] == "DONE"
    assert ran == ["before total", "total", "step", "checked", "at finish"]


def test_a_failed_job_drops_the_after_commit_work_not_yet_committed(api, monkeypatch):
    ran = []

    def work(conn, link_base, by, started, checked):
        started(2)
        after_commit(conn, lambda: ran.append("lost"))
        raise RuntimeError("boom")

    monkeypatch.setattr(health, "run_all", work)
    got = job(api, run_all(api).json()["jobId"])
    assert (got["status"], got["total"], got["error"]) == ("FAILED", 2, "boom")
    assert ran == []


def test_an_unknown_job_is_404(api):
    assert api.get(f"{V1}/jobs/999999", headers=PM).status_code == 404
