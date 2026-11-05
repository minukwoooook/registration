"""Sync results (api.md → GET /registrations/{id}/sync, /admin/systems/{id}/sync-states,
/admin/registrations/{regId}/sync-runs, /admin/systems/{id}/sync-query/history; spec.md → Sync
Query → Sync 상태)."""

import pytest

from app.db import create_pool
from app.services import sync_runner
from tests.db.helpers import ADMIN, PM, create_project, make_settings
from tests.db.test_sync_query_api import MERGE, put_sync
from tests.db.test_sync_request_db import cell, in_progress, make_system, save
from tests.db.test_sync_retry_job_db import fail_three_times
from tests.db.test_sync_runner_db import FAILING, runs

V1 = "/api/v1"


@pytest.fixture
def system(api) -> dict:
    return make_system(api)


@pytest.fixture
def pool():
    p = create_pool(make_settings())
    yield p
    p.close(force=True)


def project(api, code: str) -> dict:
    return create_project(api, code, code.title())


def reg_sync(api, reg_id: int) -> dict:
    r = api.get(f"{V1}/registrations/{reg_id}/sync", headers=PM)
    assert r.status_code == 200, r.json()
    return r.json()


def states(api, system_id: int, **params) -> dict:
    r = api.get(f"{V1}/admin/systems/{system_id}/sync-states", params=params, headers=ADMIN)
    assert r.status_code == 200, r.json()
    return r.json()


# --- GET /registrations/{id}/sync ------------------------------------------------------------


def test_another_system_can_see_whether_a_registration_was_applied(api, admin_conn, pool, system):
    reg_id = in_progress(api, system, project(api, "PRJA"))
    assert reg_sync(api, reg_id) == {
        "use": True,
        "systemStopped": False,
        "state": "PENDING",
        "lastAppliedAt": None,
        "lastError": None,
    }
    sync_runner.run(pool, reg_id)
    got = reg_sync(api, reg_id)
    assert got["state"] == "DONE" and got["lastAppliedAt"] is not None

    assert put_sync(api, system["id"], [(FAILING, None)]).status_code == 200
    save(api, reg_id, cell("spec", "B"))
    fail_three_times(admin_conn, pool, reg_id)
    got = reg_sync(api, reg_id)
    assert got["state"] == "FAILED" and "ORA-01400" in got["lastError"]
    assert got["lastAppliedAt"] is not None  # the last success stays

    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYNC_STOP_AT = SYSTIMESTAMP WHERE SYSTEM_ID = :s",
            s=system["id"],
        )
    admin_conn.commit()
    assert reg_sync(api, reg_id)["systemStopped"] is True


def test_a_registration_without_a_sync_state_has_none(api):
    s = make_system(api)
    assert put_sync(api, s["id"], [(MERGE, None)], use=False).status_code == 200
    reg_id = in_progress(api, s, project(api, "PRJA"))
    assert reg_sync(api, reg_id) == {
        "use": False,
        "systemStopped": False,
        "state": None,
        "lastAppliedAt": None,
        "lastError": None,
    }
    assert api.get(f"{V1}/registrations/999999/sync", headers=PM).status_code == 404


# --- sync-states -----------------------------------------------------------------------------


@pytest.fixture
def three(api, admin_conn, pool, system) -> tuple[int, int, int]:
    """done (applied), failed (three failures), waiting (never run), oldest activity first."""
    done = in_progress(api, system, project(api, "PRJA"))
    sync_runner.run(pool, done)
    assert put_sync(api, system["id"], [(FAILING, None)]).status_code == 200
    failed = in_progress(api, system, project(api, "PRJB"))
    fail_three_times(admin_conn, pool, failed)
    waiting = in_progress(api, system, project(api, "PRJC"))
    return done, failed, waiting


def test_results_list_one_entry_per_registration_latest_activity_first(api, system, three):
    done, failed, waiting = three
    got = states(api, system["id"])
    assert got["counts"] == {"all": 3, "fail": 1}
    assert [e["registrationId"] for e in got["entries"]] == [waiting, failed, done]
    assert got["nextCursor"] is None
    w, f, d = got["entries"]

    assert (w["state"], w["event"], w["tryCount"], w["lastRun"]) == (
        "PENDING",
        "REGISTERED",
        0,
        None,
    )
    assert w["projectDisplayName"] == "Prjc" and w["registrationDeleted"] is False
    assert w["nextRunAt"] is not None

    assert (f["state"], f["tryCount"]) == ("FAILED", 3)
    run = f["lastRun"]
    assert (run["status"], run["failSeq"], run["failItemName"]) == ("FAIL", 1, None)
    assert "ORA-01400" in run["error"] and run["defHistId"] and run["finishedAt"]

    assert (d["state"], d["event"]) == ("DONE", None)
    assert (d["lastRun"]["status"], d["lastRun"]["rowCount"]) == ("OK", 1)


def test_results_filter_by_failure_and_search_names(api, system, three):
    done, failed, _ = three
    only = states(api, system["id"], result="fail")
    assert [e["registrationId"] for e in only["entries"]] == [failed]
    assert only["counts"] == {"all": 3, "fail": 1}  # counts ignore `result`

    found = states(api, system["id"], q="prja")
    assert [e["registrationId"] for e in found["entries"]] == [done]
    assert found["counts"] == {"all": 1, "fail": 0}  # counts follow `q`


def test_results_come_in_pages(api, system, three):
    done, failed, waiting = three
    first = states(api, system["id"], limit=2)
    assert [e["registrationId"] for e in first["entries"]] == [waiting, failed]
    rest = states(api, system["id"], limit=2, cursor=first["nextCursor"])
    assert [e["registrationId"] for e in rest["entries"]] == [done]
    assert rest["nextCursor"] is None
    r = api.get(
        f"{V1}/admin/systems/{system['id']}/sync-states", params={"cursor": "x"}, headers=ADMIN
    )
    assert r.status_code == 400


def test_a_deleted_registration_stays_in_the_results_but_not_in_the_failures(api, system, three):
    _, failed, _ = three
    assert api.delete(f"{V1}/registrations/{failed}", headers=ADMIN).status_code == 204
    got = states(api, system["id"])
    entry = next(e for e in got["entries"] if e["registrationId"] == failed)
    assert entry["registrationDeleted"] is True and entry["projectDisplayName"] is None
    assert got["counts"] == {"all": 3, "fail": 0}
    assert states(api, system["id"], result="fail")["entries"] == []


# --- sync-runs -------------------------------------------------------------------------------


def test_the_attempts_of_a_registration_newest_first(api, admin_conn, system, three):
    _, failed, _ = three
    url = f"{V1}/admin/registrations/{failed}/sync-runs"
    r = api.get(url, params={"limit": 2}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    page = r.json()
    assert [e["tryNo"] for e in page["entries"]] == [3, 2]
    e = page["entries"][0]
    assert (e["reqSeq"], e["event"], e["status"], e["failSeq"]) == (1, "REGISTERED", "FAIL", 1)
    assert e["startedAt"] and e["finishedAt"] and "ORA-01400" in e["error"]
    rest = api.get(url, params={"limit": 2, "cursor": page["nextCursor"]}, headers=ADMIN).json()
    assert [e["tryNo"] for e in rest["entries"]] == [1] and rest["nextCursor"] is None
    assert len(runs(admin_conn, failed)) == 3


# --- definition history ----------------------------------------------------------------------


def test_the_definition_history_newest_first_and_one_entry(api, system):
    assert put_sync(api, system["id"], [(FAILING, None)], use=False).status_code == 200
    url = f"{V1}/admin/systems/{system['id']}/sync-query/history"
    r = api.get(url, params={"limit": 1}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    (latest,) = r.json()["entries"]
    assert latest["use"] is False and latest["changedBy"] and latest["changedAt"]
    assert latest["statements"] == [{"seq": 1, "sqlText": FAILING, "sectionKey": None}]
    rest = api.get(url, params={"cursor": r.json()["nextCursor"]}, headers=ADMIN).json()
    assert [e["statements"][0]["sqlText"] for e in rest["entries"]] == [MERGE]
    assert rest["nextCursor"] is None

    one = api.get(f"{V1}/admin/sync-def-hist/{latest['histId']}", headers=ADMIN)
    assert one.status_code == 200 and one.json() == latest
    assert api.get(f"{V1}/admin/sync-def-hist/999999", headers=ADMIN).status_code == 404
