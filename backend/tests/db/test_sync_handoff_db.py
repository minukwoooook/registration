"""A Sync request goes to the Sync worker only after its commit (spec.md → Sync Query → 실행과
재시도; architecture.md → sync runner ①; ADR-0034)."""

import time

import oracledb
import pytest

from app.api.errors import ApiError
from app.db import create_pool, unit_of_work
from app.services import registrations, sync_worker
from app.services.sync_worker import SyncWorker
from tests.db.conftest import TEST_DB
from tests.db.helpers import add_user, make_settings, register
from tests.db.test_recompute_lock_db import PM_USER, _patch
from tests.db.test_sync_request_db import cell, in_progress, make_project, make_system, save
from tests.db.test_sync_runner_db import Target


@pytest.fixture
def system(api) -> dict:
    return make_system(api)


@pytest.fixture
def project(api) -> dict:
    return make_project(api)


@pytest.fixture
def seen():
    """Installs a Sync worker whose run reads the request number on its own connection."""
    got: list[tuple[int, int | None]] = []

    def run(reg_id: int) -> None:
        with oracledb.connect(**TEST_DB) as conn, conn.cursor() as cur:
            cur.execute("SELECT REQ_SEQ FROM R_SYNC_STATE WHERE REG_ID = :r", r=reg_id)
            row = cur.fetchone()
        got.append((reg_id, row[0] if row else None))

    w = SyncWorker(run, workers=1, queue_size=10)
    sync_worker.install(w)
    yield got
    sync_worker.install(None)
    w.shutdown(5)


@pytest.fixture
def pool():
    p = create_pool(make_settings())
    yield p
    p.close(force=True)


def wait_for(cond, timeout: float = 5) -> None:
    end = time.monotonic() + timeout
    while not cond():
        assert time.monotonic() < end, "timed out"
        time.sleep(0.02)


def test_the_worker_sees_the_committed_request(api, seen, system, project):
    reg_id = in_progress(api, system, project)
    wait_for(lambda: seen == [(reg_id, 1)])
    save(api, reg_id, cell("memo", "m"))
    wait_for(lambda: seen == [(reg_id, 1), (reg_id, 2)])


def test_nothing_goes_before_the_commit_or_after_a_rollback(api, seen, pool, system, project):
    reg_id = register(api, system["id"], project["id"])["id"]
    with unit_of_work(pool) as conn:
        registrations.save_values(conn, reg_id, _patch("spec", "A"), PM_USER)
        time.sleep(0.3)
        assert seen == []
    wait_for(lambda: seen == [(reg_id, 1)])

    with pytest.raises(ApiError), unit_of_work(pool) as conn:
        registrations.save_values(conn, reg_id, _patch("memo", "m"), PM_USER)
        raise ApiError(409, "RULE_VIOLATION", "rolled back")
    time.sleep(0.3)
    assert seen == [(reg_id, 1)]


def test_no_request_means_no_handoff(api, seen, system, project):
    reg_id = in_progress(api, system, project)
    wait_for(lambda: len(seen) == 1)
    save(api, reg_id, cell("spec", "A"))  # the same value
    time.sleep(0.3)
    assert len(seen) == 1


def test_a_stopped_system_keeps_the_request_but_hands_nothing_off(
    api, admin_conn, seen, system, project
):
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYNC_STOP_AT = SYSTIMESTAMP WHERE SYSTEM_ID = :s",
            s=system["id"],
        )
    admin_conn.commit()
    reg_id = in_progress(api, system, project)
    time.sleep(0.3)
    assert seen == []
    with admin_conn.cursor() as cur:
        cur.execute("SELECT REQ_SEQ FROM R_SYNC_STATE WHERE REG_ID = :r", r=reg_id)
        assert cur.fetchone()[0] == 1


def test_the_app_runs_a_sync_worker_from_startup_to_shutdown(admin_conn):
    """The api fixture runs without workers (SYNC_WORKERS=0) so the other tests run attempts
    themselves; this app has them."""
    from fastapi.testclient import TestClient

    from app.main import create_app

    t = Target(admin_conn)
    t.clear()
    settings = make_settings().model_copy(update={"sync_workers": 2})
    try:
        with TestClient(create_app(settings)) as client:
            add_user(admin_conn, "pm01", "SOC_DEV")
            add_user(admin_conn, "adm01", "DESIGN_SYS", admin=True)
            reg_id = in_progress(client, make_system(client), make_project(client))
            wait_for(lambda: t.regs() == [("PRJS", "A")])
            save(client, reg_id, cell("spec", "B"))
            wait_for(lambda: t.regs() == [("PRJS", "B")])
        assert sync_worker.submit(reg_id) is False  # shut down
    finally:
        t.clear()
