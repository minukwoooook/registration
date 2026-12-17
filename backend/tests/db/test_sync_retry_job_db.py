"""`POST /internal/jobs/sync-retry` (api.md → 배치 작업; spec.md → Sync Query → 실행과 재시도,
실패 메일): cut-off attempts, `[Sync 실패]` per System, and hand-offs to the Sync worker only.

The job never runs a Sync Query itself; workers here only record what they were handed.
"""

import pytest

from app.db import create_pool
from app.services import sync_runner, sync_worker
from app.services.sync_worker import SyncWorker
from tests.db.helpers import ADMIN, create_project, make_settings
from tests.db.test_sync_handoff_db import wait_for
from tests.db.test_sync_query_api import put_sync
from tests.db.test_sync_request_db import cell, in_progress, make_system, save, state
from tests.db.test_sync_runner_db import (
    DELETE_REG,
    FAILING,
    _running,
    mails,
    make_due,
    runs,
)

JOB = "/internal/jobs/sync-retry"
TOKEN = {"Authorization": "Bearer test-token"}


@pytest.fixture
def system(api) -> dict:
    s = make_system(api)
    r = api.put(
        f"/api/v1/admin/systems/{s['id']}/owners", json={"userIds": ["adm01"]}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()
    return s


@pytest.fixture
def pool():
    p = create_pool(make_settings())
    yield p
    p.close(force=True)


@pytest.fixture
def install():
    """Installs a Sync worker whose run only records the IDs it was handed."""
    made: list[SyncWorker] = []

    def make(workers: int, queue_size: int) -> list[int]:
        got: list[int] = []
        w = SyncWorker(got.append, workers=workers, queue_size=queue_size)
        made.append(w)
        sync_worker.install(w)
        return got

    yield make
    sync_worker.install(None)
    for w in made:
        w.shutdown(5)


def job(api) -> dict:
    r = api.post(JOB, headers=TOKEN)
    assert r.status_code == 200, r.json()
    return r.json()


def project(api, code: str) -> dict:
    return create_project(api, code, code.title())


def set_state(conn, reg_id: int, sql: str) -> None:
    with conn.cursor() as cur:
        cur.execute(f"UPDATE R_SYNC_STATE SET {sql} WHERE REG_ID = :r", r=reg_id)
    conn.commit()


def test_the_job_needs_the_token(api):
    assert api.post(JOB).status_code == 401


def test_due_registrations_are_handed_off_up_to_the_room_left_and_not_run(
    api, admin_conn, install, system
):
    # no worker while they were saved: both hand-offs were dropped
    a = in_progress(api, system, project(api, "PRJA"))
    b = in_progress(api, system, project(api, "PRJB"))
    assert job(api) == {"recovered": 0, "failMails": 0, "queued": 0, "pending": 2}

    install(workers=0, queue_size=1)  # no thread: it keeps what it gets
    assert job(api) == {"recovered": 0, "failMails": 0, "queued": 1, "pending": 1}

    got = install(workers=1, queue_size=10)
    assert job(api) == {"recovered": 0, "failMails": 0, "queued": 2, "pending": 0}
    wait_for(lambda: sorted(got) == sorted([a, b]))
    assert runs(admin_conn, a) == runs(admin_conn, b) == []  # nothing ran in the request


def test_not_yet_due_failed_and_stopped_ones_are_not_handed_off(api, admin_conn, system):
    later = in_progress(api, system, project(api, "PRJA"))
    failed = in_progress(api, system, project(api, "PRJB"))
    set_state(admin_conn, later, "NEXT_RUN_AT = SYSTIMESTAMP + INTERVAL '5' MINUTE")
    set_state(admin_conn, failed, "FAILED_YN = 'Y', NEXT_RUN_AT = NULL")
    assert job(api)["pending"] == 0

    set_state(admin_conn, later, "NEXT_RUN_AT = SYSTIMESTAMP - INTERVAL '1' SECOND")
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYNC_STOP_AT = SYSTIMESTAMP WHERE SYSTEM_ID = :s",
            s=system["id"],
        )
    admin_conn.commit()
    assert job(api)["pending"] == 0


def fail_three_times(admin_conn, pool, reg_id: int) -> None:
    for _ in range(3):
        make_due(admin_conn, reg_id)
        sync_runner.run(pool, reg_id)
    assert state(admin_conn, reg_id)["failed"] == "Y"


def test_new_failures_go_in_one_mail_per_system_once_each_time_they_fail(
    api, admin_conn, pool, system
):
    assert put_sync(api, system["id"], [(DELETE_REG, None), (FAILING, None)]).status_code == 200
    a = in_progress(api, system, project(api, "PRJA"))
    b = in_progress(api, system, project(api, "PRJB"))
    fail_three_times(admin_conn, pool, a)
    fail_three_times(admin_conn, pool, b)

    assert job(api)["failMails"] == 1
    (mail,) = mails(admin_conn, "[Sync 실패]")
    recipient, subject, body = mail
    assert recipient == "adm01@example.com"
    assert subject == f"[Sync 실패] {system['systemName']} · 2건"
    assert body.count("ORA-01400") == 2 and "시도 3회" in body and "문장 2" in body
    assert f"/registrations/{a}" in body and f"/registrations/{b}" in body
    assert "PRJA (Prja)" in body and "PRJB (Prjb)" in body  # code (NickName), ADR-0048
    assert f"/admin/systems/{system['id']}?tab=sync&result=fail" in body

    assert job(api)["failMails"] == 0  # already in a mail
    assert len(mails(admin_conn, "[Sync 실패]")) == 1

    save(api, a, cell("spec", "B"))  # a new change starts over, and fails again
    fail_three_times(admin_conn, pool, a)
    assert job(api)["failMails"] == 1
    subjects = sorted(s for _, s, _ in mails(admin_conn, "[Sync 실패]"))
    assert subjects[0] == f"[Sync 실패] {system['systemName']} · 1건"


def test_a_failure_of_a_deleted_registration_is_not_mailed(api, admin_conn, pool, system):
    assert put_sync(api, system["id"], [(FAILING, None)]).status_code == 200
    reg_id = in_progress(api, system, project(api, "PRJA"))
    fail_three_times(admin_conn, pool, reg_id)
    assert api.delete(f"/api/v1/registrations/{reg_id}", headers=ADMIN).status_code == 204
    assert job(api)["failMails"] == 0
    assert mails(admin_conn, "[Sync 실패]") == []


def test_cut_off_attempts_are_counted_as_recovered(api, admin_conn, system):
    reg_id = in_progress(api, system, project(api, "PRJA"))
    _running(admin_conn, reg_id, system["id"], 31, last=True)
    assert job(api)["recovered"] == 1
    assert state(admin_conn, reg_id)["tries"] == 1
