"""Sync admin APIs (api.md → /admin/systems/{id}/sync-*, /admin/registrations/{regId}/sync-*;
spec.md → Sync Query → 실행과 재시도)."""

import pytest

from app.db import create_pool
from app.services import sync_worker
from app.services.sync_worker import SyncWorker
from tests.db.helpers import ADMIN, create_project, make_settings
from tests.db.test_sync_handoff_db import wait_for
from tests.db.test_sync_query_api import MERGE, put_sync
from tests.db.test_sync_request_db import in_progress, make_project, make_system, state
from tests.db.test_sync_retry_job_db import fail_three_times
from tests.db.test_sync_runner_db import FAILING, stop_of

V1 = "/api/v1/admin"


@pytest.fixture
def system(api) -> dict:
    return make_system(api)


@pytest.fixture
def project(api) -> dict:
    return make_project(api)


@pytest.fixture
def pool():
    p = create_pool(make_settings())
    yield p
    p.close(force=True)


@pytest.fixture
def handed():
    """IDs handed to the Sync worker (recorded, not run)."""
    got: list[int] = []
    w = SyncWorker(got.append, workers=1, queue_size=10)
    sync_worker.install(w)
    yield got
    sync_worker.install(None)
    w.shutdown(5)


def stop(conn, system_id: int) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYNC_STOP_AT = SYSTIMESTAMP, SYNC_STOP_RUN_ID = 1"
            " WHERE SYSTEM_ID = :s",
            s=system_id,
        )
    conn.commit()


def hist_count(conn, system_id: int) -> int:
    with conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_SYNC_DEF_HIST WHERE SYSTEM_ID = :s", s=system_id)
        return cur.fetchone()[0]


def resume(api, system_id: int):
    return api.post(f"{V1}/systems/{system_id}/sync-resume", headers=ADMIN)


def retry(api, reg_id: int):
    return api.post(f"{V1}/registrations/{reg_id}/sync-retry", headers=ADMIN)


# --- resume ----------------------------------------------------------------------------------


def test_resume_clears_the_stop_and_keeps_the_definition(api, admin_conn, system):
    stop(admin_conn, system["id"])
    before = hist_count(admin_conn, system["id"])
    r = resume(api, system["id"])
    assert r.status_code == 200, r.json()
    assert r.json() == {"systemId": system["id"]}
    assert stop_of(admin_conn, system["id"]) == (None, None)
    assert hist_count(admin_conn, system["id"]) == before


def test_resuming_a_system_that_is_not_stopped_is_409(api, system):
    r = resume(api, system["id"])
    assert r.status_code == 409 and r.json()["code"] == "RULE_VIOLATION"
    assert resume(api, 999999).status_code == 404


def sync_summary(api, system_id: int) -> dict:
    r = api.get(f"{V1}/systems", headers=ADMIN)
    assert r.status_code == 200, r.json()
    return next(s["sync"] for s in r.json() if s["id"] == system_id)


def test_the_system_list_shows_use_stop_and_unresolved_failures(api, admin_conn, system, failed):
    assert sync_summary(api, system["id"]) == {
        "use": True,
        "stopped": False,
        "unresolvedFailures": 1,
    }
    stop(admin_conn, system["id"])
    assert sync_summary(api, system["id"])["stopped"] is True

    # a deleted Registration's failure is no longer unresolved
    assert api.delete(f"/api/v1/registrations/{failed}", headers=ADMIN).status_code == 204
    assert sync_summary(api, system["id"])["unresolvedFailures"] == 0


# --- retry -----------------------------------------------------------------------------------


@pytest.fixture
def failed(api, admin_conn, pool, system, project) -> int:
    assert put_sync(api, system["id"], [(FAILING, None)]).status_code == 200
    reg_id = in_progress(api, system, project)
    fail_three_times(admin_conn, pool, reg_id)
    return reg_id


def test_retry_raises_the_request_and_hands_it_off_after_the_commit(
    api, admin_conn, system, failed, handed
):
    before = state(admin_conn, failed)["req"]
    r = retry(api, failed)
    assert r.status_code == 202, r.json()
    assert r.json() == {"registrationId": failed}
    s = state(admin_conn, failed)
    assert (s["req"], s["tries"], s["failed"]) == (before + 1, 0, "N")
    assert s["next_run_at"] is not None
    wait_for(lambda: handed == [failed])


def test_retry_is_409_unless_it_is_an_unresolved_failure_that_can_run(
    api, admin_conn, system, project, failed
):
    other = in_progress(api, system, create_project(api, "PRJT", "Other"))
    assert retry(api, other).status_code == 409  # not failed
    assert retry(api, 999999).status_code == 404

    stop(admin_conn, system["id"])
    assert retry(api, failed).status_code == 409  # stopped
    assert resume(api, system["id"]).status_code == 200

    assert put_sync(api, system["id"], [(MERGE, None)], use=False).status_code == 200
    assert retry(api, failed).status_code == 409  # Sync not used
    assert put_sync(api, system["id"], [(MERGE, None)]).status_code == 200

    d = api.post(f"/api/v1/registrations/{failed}/deactivate", headers=ADMIN)
    assert d.status_code == 200, d.json()
    r = retry(api, failed)
    assert r.status_code == 409 and r.json()["code"] == "RULE_VIOLATION"  # not IN_PROGRESS
    assert state(admin_conn, failed)["failed"] == "Y"
