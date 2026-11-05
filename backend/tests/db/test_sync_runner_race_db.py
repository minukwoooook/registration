"""Sync runs racing saves and other attempts (plan P9zo → 만드는 순서 4, 경쟁).

A step of the runner is wrapped so that something else happens exactly there: a PM save, or a
second attempt on the same Registration.
"""

import threading
import time

import oracledb
import pytest

from app.db import create_pool
from app.engine.query_executor import SyncDbError
from app.repositories import sync_run as run_repo
from app.services import sync_runner
from tests.db.conftest import TEST_DB
from tests.db.helpers import ADMIN, create_project, make_settings
from tests.db.test_sync_query_api import put_sync
from tests.db.test_sync_request_db import cell, in_progress, make_project, make_system, save, state
from tests.db.test_sync_runner_db import NO_COLUMN, Target, mails, runs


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
def target(admin_conn):
    t = Target(admin_conn)
    t.clear()
    yield t
    admin_conn.rollback()
    t.clear()


def wrap(monkeypatch, owner, name: str, before=None, *, times: int = 1):
    """Replace owner.name so that its first `times` calls run before() first."""
    original = getattr(owner, name)
    calls = {"n": 0}

    def wrapper(*args, **kwargs):
        calls["n"] += 1
        if calls["n"] <= times and before is not None:
            before(*args, **kwargs)
        return original(*args, **kwargs)

    monkeypatch.setattr(owner, name, wrapper)
    return original


def test_a_save_during_a_run_is_applied_by_one_more_run_and_never_waits(
    api, admin_conn, pool, target, system, project, monkeypatch
):
    """Also: a second attempt finds the lock taken and ends; the first one, after releasing the
    lock, sees the request left (no lost wakeup)."""
    reg_id = in_progress(api, system, project)
    running, go = threading.Event(), threading.Event()

    def hold(*_args, **_kwargs):
        running.set()
        assert go.wait(10)

    wrap(monkeypatch, sync_runner.query_executor, "execute_sync", hold)
    a = threading.Thread(target=sync_runner.run, args=(pool, reg_id))
    a.start()
    assert running.wait(10)

    t0 = time.monotonic()
    save(api, reg_id, cell("spec", "B"))
    assert time.monotonic() - t0 < 2  # the save neither waits for the run nor its SYNC_STATE
    sync_runner.run(pool, reg_id)  # the hand-off of that save: lock taken, ends at once
    assert len(runs(admin_conn, reg_id)) == 1

    go.set()
    a.join(20)
    assert target.regs() == [("PRJS", "B")]
    assert [(r["status"], r["req_seq"]) for r in runs(admin_conn, reg_id)] == [
        ("OK", 1),
        ("OK", 2),
    ]


def test_a_save_during_a_failing_run_starts_over_with_the_new_value(
    api, admin_conn, pool, target, system, project, monkeypatch
):
    reg_id = in_progress(api, system, project)

    def fail_after_a_save(*_args, **_kwargs):
        save(api, reg_id, cell("spec", "B"))
        raise SyncDbError("ORA-01400", "ORA-01400: cannot insert NULL", timeout=False)

    wrap(monkeypatch, sync_runner.query_executor, "execute_sync", fail_after_a_save)
    sync_runner.run(pool, reg_id)
    assert [(r["status"], r["req_seq"]) for r in runs(admin_conn, reg_id)] == [
        ("FAIL", 1),
        ("OK", 2),
    ]
    assert target.regs() == [("PRJS", "B")]  # the old value is not sent again
    s = state(admin_conn, reg_id)
    assert (s["done"], s["tries"], s["failed"]) == (2, 0, "N")


def test_the_request_is_read_before_the_values(
    api, admin_conn, pool, target, system, project, monkeypatch
):
    reg_id = in_progress(api, system, project)
    wrap(
        monkeypatch,
        sync_runner.registrations,
        "load_state",
        lambda *_a, **_k: save(api, reg_id, cell("spec", "B")),
    )
    sync_runner.run(pool, reg_id)
    # the first attempt read B but only claims request 1, so request 2 runs once more
    assert [(r["status"], r["req_seq"]) for r in runs(admin_conn, reg_id)] == [
        ("OK", 1),
        ("OK", 2),
    ]
    assert target.regs() == [("PRJS", "B")]


def test_a_registration_completed_while_its_skip_is_written_runs_again(
    api, admin_conn, pool, target, system, project, monkeypatch
):
    reg_id = in_progress(api, system, project)
    assert save(api, reg_id, cell("spec"))["status"] == "INCOMPLETE"
    wrap(
        monkeypatch,
        sync_runner.repo,
        "skip",
        lambda *_a, **_k: save(api, reg_id, cell("spec", "C")),
    )
    sync_runner.run(pool, reg_id)
    assert [(r["status"], r["req_seq"]) for r in runs(admin_conn, reg_id)] == [
        ("SKIPPED", 1),
        ("OK", 2),
    ]
    assert target.regs() == [("PRJS", "C")]


def test_an_old_failure_does_not_overwrite_a_newer_success(
    api, admin_conn, pool, target, system, project, monkeypatch
):
    """A rolls back, B takes the lock and applies the same request, then A records its failure:
    A's update finds nothing to change, so no failure is counted."""
    reg_id = in_progress(api, system, project)
    calls = {"n": 0}
    original = sync_runner.query_executor.execute_sync

    def first_fails(*args, **kwargs):
        calls["n"] += 1
        if calls["n"] == 1:
            raise SyncDbError("ORA-01400", "ORA-01400: cannot insert NULL", timeout=False)
        return original(*args, **kwargs)

    monkeypatch.setattr(sync_runner.query_executor, "execute_sync", first_fails)
    counted: list[int] = []
    original_count = run_repo.count_failure

    def b_first(*args, **kwargs):
        if not counted:
            assert sync_runner._attempt(pool, reg_id) is False  # B applies request 1
        n = original_count(*args, **kwargs)
        counted.append(n)
        return n

    monkeypatch.setattr(sync_runner.repo, "count_failure", b_first)
    sync_runner.run(pool, reg_id)
    assert counted == [0]
    by_status = sorted((r["status"], r["req_seq"]) for r in runs(admin_conn, reg_id))
    assert by_status == [("FAIL", 1), ("OK", 1)]
    s = state(admin_conn, reg_id)
    assert (s["done"], s["tries"], s["failed"]) == (1, 0, "N")
    assert target.regs() == [("PRJS", "A")]


def test_two_attempts_stopping_the_system_send_one_mail(
    api, admin_conn, pool, target, system, project, monkeypatch
):
    r = api.put(
        f"/api/v1/admin/systems/{system['id']}/owners", json={"userIds": ["adm01"]}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()
    assert put_sync(api, system["id"], [(NO_COLUMN, None)]).status_code == 200
    first = in_progress(api, system, project)
    second = in_progress(api, system, create_project(api, "PRJT", "Other"))
    # the second attempt fails and stops the System while the first one is about to
    wrap(monkeypatch, sync_runner.repo, "stop_system", lambda *_a: sync_runner.run(pool, second))
    sync_runner.run(pool, first)
    assert [r["status"] for r in runs(admin_conn, first) + runs(admin_conn, second)] == [
        "FAIL",
        "FAIL",
    ]
    assert len(mails(admin_conn, "[Sync 멈춤]")) == 1
    for reg_id in (first, second):
        s = state(admin_conn, reg_id)
        assert (s["done"], s["tries"]) == (0, 0)


def test_a_save_overlapping_the_failure_handling_still_succeeds(
    api, admin_conn, pool, target, system, project, monkeypatch
):
    reg_id = in_progress(api, system, project)

    def fail(*_args, **_kwargs):
        raise SyncDbError("ORA-01400", "ORA-01400: cannot insert NULL", timeout=False)

    monkeypatch.setattr(sync_runner.query_executor, "execute_sync", fail)
    results: list[int] = []
    pm_save = threading.Thread(
        target=lambda: results.append(
            api.patch(
                f"/api/v1/registrations/{reg_id}/values",
                json={"changes": [cell("memo", "m")]},
                headers={"X-User-Id": "pm01"},
            ).status_code
        )
    )

    def save_meanwhile(*_args, **_kwargs):
        pm_save.start()
        time.sleep(0.3)  # the save now waits for the failure handling's row lock

    wrap(monkeypatch, sync_runner.repo, "close_failed", save_meanwhile)
    sync_runner._attempt(pool, reg_id)
    pm_save.join(10)
    assert results == [200]


def test_making_the_lock_row_at_the_same_time_is_not_a_failure(api, system, project):
    reg_id = in_progress(api, system, project)
    other = oracledb.connect(**TEST_DB)
    mine = oracledb.connect(**TEST_DB)
    try:
        with other.cursor() as cur:
            cur.execute("INSERT INTO R_SYNC_REG_LOCK (REG_ID) VALUES (:r)", r=reg_id)
        got: list[bool] = []
        t = threading.Thread(target=lambda: got.append(run_repo.take_lock(mine, reg_id)))
        t.start()
        time.sleep(0.5)  # mine's INSERT waits on other's
        other.commit()
        t.join(10)
        assert got == [True]  # ORA-00001, then it takes the row other made
    finally:
        mine.rollback()
        mine.close()
        other.close()
