"""`purge-history` and Sync records (spec.md → Sync Query → 보관): attempts older than 90 days,
and the Sync state of a deleted Registration 90 days after its last activity."""

import pytest

from app.db import create_pool
from app.services import sync_runner
from tests.db.helpers import ADMIN, create_project, make_settings
from tests.db.test_sync_request_db import in_progress, make_system, state
from tests.db.test_sync_runner_db import runs

TOKEN = {"Authorization": "Bearer test-token"}


@pytest.fixture
def pool():
    p = create_pool(make_settings())
    yield p
    p.close(force=True)


def age(conn, sql: str, reg_id: int, days: int) -> None:
    with conn.cursor() as cur:
        cur.execute(sql, r=reg_id, d=days)
    conn.commit()


def test_old_attempts_and_old_states_of_deleted_registrations_are_purged(api, admin_conn, pool):
    system = make_system(api)
    alive = in_progress(api, system, create_project(api, "PRJA", "A"))
    gone = in_progress(api, system, create_project(api, "PRJB", "B"))
    recent_gone = in_progress(api, system, create_project(api, "PRJC", "C"))
    for reg_id in (alive, gone, recent_gone):
        sync_runner.run(pool, reg_id)
    for reg_id in (gone, recent_gone):
        assert api.delete(f"/api/v1/registrations/{reg_id}", headers=ADMIN).status_code == 204
    started = "UPDATE R_SYNC_RUN SET STARTED_AT = SYSTIMESTAMP - :d WHERE REG_ID = :r"
    updated = "UPDATE R_SYNC_STATE SET UPDATED_AT = SYSTIMESTAMP - :d WHERE REG_ID = :r"
    age(admin_conn, started, alive, 91)
    age(admin_conn, updated, alive, 91)  # alive: its state stays however old
    age(admin_conn, updated, gone, 91)
    age(admin_conn, updated, recent_gone, 89)

    r = api.post("/internal/jobs/purge-history", headers=TOKEN)
    assert r.status_code == 200, r.json()
    assert (r.json()["syncRuns"], r.json()["syncStates"]) == (1, 1)
    assert runs(admin_conn, alive) == []
    assert state(admin_conn, alive) is not None
    assert state(admin_conn, gone) is None
    assert state(admin_conn, recent_gone) is not None
