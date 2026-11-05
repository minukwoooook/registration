"""Sync runs (spec.md → Sync Query → 실행, 실행과 재시도; architecture.md → sync runner ③–⑦).

Runs are called directly (`sync_runner.run`); REG_SYNC_T stands in for the System schema.
"""

import oracledb
import pytest

from app.db import create_pool, unit_of_work
from app.services import sync_runner
from tests.db.conftest import TEST_DB
from tests.db.helpers import ADMIN, create_project, make_settings
from tests.db.test_sync_query_api import DELETE_ITEMS, INSERT_ITEM, MERGE, get_sync, put_sync
from tests.db.test_sync_request_db import (
    REG,
    cell,
    in_progress,
    make_project,
    make_system,
    save,
    state,
)

DELETE_REG = "DELETE FROM REG_SYNC_T.SYNC_REG WHERE PROJECT_CODE = :project_code"
# SPEC is NOT NULL and memo stays empty: ORA-01400
FAILING = "INSERT INTO REG_SYNC_T.SYNC_REG (PROJECT_CODE, SPEC) VALUES (:project_code, :in_memo)"
NO_COLUMN = "UPDATE REG_SYNC_T.SYNC_REG SET NOPE = :in_spec WHERE PROJECT_CODE = :project_code"
SLOW = (
    "UPDATE REG_SYNC_T.SYNC_REG SET SPEC ="
    " (SELECT COUNT(*) FROM ALL_OBJECTS a, ALL_OBJECTS b, ALL_OBJECTS c)"
)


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


class Target:
    def __init__(self, conn):
        self.conn = conn

    def _rows(self, sql: str) -> list[tuple]:
        with self.conn.cursor() as cur:
            cur.execute(sql)
            return cur.fetchall()

    def regs(self) -> list[tuple]:
        return self._rows("SELECT PROJECT_CODE, SPEC FROM REG_SYNC_T.SYNC_REG ORDER BY 1, 2")

    def items(self) -> list[tuple]:
        return self._rows(
            "SELECT ITEM_NAME, SPEC_PATH FROM REG_SYNC_T.SYNC_ITEM ORDER BY ITEM_NAME"
        )

    def add_reg(self, code: str, spec: str) -> None:
        with self.conn.cursor() as cur:
            cur.execute(
                "INSERT INTO REG_SYNC_T.SYNC_REG (PROJECT_CODE, SPEC) VALUES (:1, :2)", [code, spec]
            )
        self.conn.commit()

    def clear(self) -> None:
        with self.conn.cursor() as cur:
            cur.execute("DELETE FROM REG_SYNC_T.SYNC_REG")
            cur.execute("DELETE FROM REG_SYNC_T.SYNC_ITEM")
        self.conn.commit()


@pytest.fixture
def target(admin_conn):
    t = Target(admin_conn)
    t.clear()
    yield t
    admin_conn.rollback()
    t.clear()


@pytest.fixture
def own_synonym(admin_conn):
    def point(to: str) -> None:
        with admin_conn.cursor() as cur:
            cur.execute(f"CREATE OR REPLACE SYNONYM SYNC_SYN FOR {to}")

    yield point
    with admin_conn.cursor() as cur:
        cur.execute("DROP SYNONYM SYNC_SYN")


def runs(conn, reg_id: int) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT RUN_ID, STATUS, REQ_SEQ, TRY_NO, DEF_HIST_ID, ROW_CNT, SKIP_REASON, FAIL_SEQ,"
            " FAIL_ITEM_NAME, ERROR_MSG, FINISHED_AT FROM R_SYNC_RUN WHERE REG_ID = :r"
            " ORDER BY RUN_ID",
            r=reg_id,
        )
        keys = [d[0].lower() for d in cur.description]
        return [dict(zip(keys, row, strict=True)) for row in cur.fetchall()]


def latest_hist(conn, system_id: int) -> int:
    with conn.cursor() as cur:
        cur.execute("SELECT MAX(HIST_ID) FROM R_SYNC_DEF_HIST WHERE SYSTEM_ID = :s", s=system_id)
        return cur.fetchone()[0]


def make_due(conn, reg_id: int) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYNC_STATE SET NEXT_RUN_AT = SYSTIMESTAMP - INTERVAL '1' SECOND"
            " WHERE REG_ID = :r AND NEXT_RUN_AT IS NOT NULL",
            r=reg_id,
        )
    conn.commit()


def stop_of(conn, system_id: int) -> tuple:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT SYNC_STOP_AT, SYNC_STOP_RUN_ID FROM R_SYS_SYSTEM WHERE SYSTEM_ID = :s",
            s=system_id,
        )
        return cur.fetchone()


def mails(conn, prefix: str) -> list[tuple]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT RECIPIENT, SUBJECT, BODY FROM DEV_MAIL_OUTBOX WHERE SUBJECT LIKE :p",
            p=f"{prefix}%",
        )
        return [(r, s, b.read() if hasattr(b, "read") else b) for r, s, b in cur.fetchall()]


# --- applying --------------------------------------------------------------------------------


def test_a_run_applies_the_statements_and_records_the_request_it_read(
    api, admin_conn, pool, target, system, project
):
    reg_id = in_progress(api, system, project)
    sync_runner.run(pool, reg_id)
    assert target.regs() == [("PRJS", "A")]
    s = state(admin_conn, reg_id)
    assert (s["req"], s["done"], s["tries"]) == (1, 1, 0)
    (run,) = runs(admin_conn, reg_id)
    assert (run["status"], run["req_seq"], run["try_no"], run["row_cnt"]) == ("OK", 1, 1, 1)
    assert run["def_hist_id"] == latest_hist(admin_conn, system["id"])
    assert run["finished_at"] is not None

    sync_runner.run(pool, reg_id)  # nothing left to apply
    assert len(runs(admin_conn, reg_id)) == 1

    save(api, reg_id, cell("spec", "B"))
    sync_runner.run(pool, reg_id)
    assert target.regs() == [("PRJS", "B")]
    assert state(admin_conn, reg_id)["done"] == 2


def test_full_replace_keeps_the_target_equal_to_the_items_in_use(
    api, admin_conn, pool, target, system, project
):
    assert (
        put_sync(api, system["id"], [(DELETE_ITEMS, None), (INSERT_ITEM, "block")]).status_code
        == 200
    )
    reg_id = in_progress(api, system, project)
    blocks = [{"sectionKey": "block", "name": n} for n in ("B1", "B2")]
    save(api, reg_id, itemsAdded=blocks)
    save(api, reg_id, cell("spec_path", "/1", item="B1"))
    sync_runner.run(pool, reg_id)
    assert target.items() == [("B1", "/1"), ("B2", None)]

    # renaming B1 to B3 in S5 is a delete and an add
    save(
        api,
        reg_id,
        itemsRemoved=[{"sectionKey": "block", "name": "B1"}],
        itemsAdded=[{"sectionKey": "block", "name": "B3"}],
    )
    sync_runner.run(pool, reg_id)
    assert target.items() == [("B2", None), ("B3", None)]

    save(api, reg_id, itemsRemoved=[{"sectionKey": "block", "name": n} for n in ("B2", "B3")])
    sync_runner.run(pool, reg_id)
    assert target.items() == []  # only the DELETE ran
    last = runs(admin_conn, reg_id)[-1]
    assert (last["status"], last["row_cnt"]) == ("OK", 2)


def test_a_definition_saved_between_runs_is_used_with_its_history_id(
    api, admin_conn, pool, target, system, project
):
    reg_id = in_progress(api, system, project)
    sync_runner.run(pool, reg_id)
    first = runs(admin_conn, reg_id)[0]["def_hist_id"]
    assert put_sync(api, system["id"], [(DELETE_REG, None)]).status_code == 200
    save(api, reg_id, cell("spec", "B"))
    sync_runner.run(pool, reg_id)
    second = runs(admin_conn, reg_id)[1]["def_hist_id"]
    assert second == latest_hist(admin_conn, system["id"]) != first
    assert target.regs() == []


# --- failing and retrying --------------------------------------------------------------------


def test_a_failure_rolls_everything_back_and_is_retried_up_to_three_times(
    api, admin_conn, pool, target, system, project
):
    assert put_sync(api, system["id"], [(DELETE_REG, None), (FAILING, None)]).status_code == 200
    reg_id = in_progress(api, system, project)
    target.add_reg("PRJS", "old")

    sync_runner.run(pool, reg_id)
    assert target.regs() == [("PRJS", "old")]  # the DELETE was rolled back
    (run,) = runs(admin_conn, reg_id)
    assert (run["status"], run["fail_seq"], run["req_seq"]) == ("FAIL", 2, 1)
    assert "ORA-01400" in run["error_msg"] and run["finished_at"] is not None
    assert run["def_hist_id"] == latest_hist(admin_conn, system["id"])
    s = state(admin_conn, reg_id)
    assert (s["done"], s["tries"], s["failed"]) == (0, 1, "N")
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT COUNT(*) FROM R_SYNC_STATE WHERE REG_ID = :r"
            " AND NEXT_RUN_AT > CAST(SYSTIMESTAMP AS TIMESTAMP) + INTERVAL '4' MINUTE",
            r=reg_id,
        )
        assert cur.fetchone()[0] == 1

    sync_runner.run(pool, reg_id)  # not due yet
    assert len(runs(admin_conn, reg_id)) == 1

    for tries in (2, 3):
        make_due(admin_conn, reg_id)
        sync_runner.run(pool, reg_id)
        assert state(admin_conn, reg_id)["tries"] == tries
    s = state(admin_conn, reg_id)
    assert (s["failed"], s["next_run_at"]) == ("Y", None)
    assert [r["try_no"] for r in runs(admin_conn, reg_id)] == [1, 2, 3]
    with admin_conn.cursor() as cur:
        cur.execute("SELECT FAIL_MAIL_YN FROM R_SYNC_STATE WHERE REG_ID = :r", r=reg_id)
        assert cur.fetchone()[0] == "N"  # waits for the next sync-retry's mail
    assert stop_of(admin_conn, system["id"]) == (None, None)  # a data error does not stop it

    sync_runner.run(pool, reg_id)  # failed: no automatic run
    assert len(runs(admin_conn, reg_id)) == 3


def test_running_past_the_time_limit_is_a_retried_failure(
    api, admin_conn, pool, target, system, project, monkeypatch
):
    assert put_sync(api, system["id"], [(SLOW, None)]).status_code == 200
    target.add_reg("PRJS", "old")
    reg_id = in_progress(api, system, project)
    monkeypatch.setattr(sync_runner, "TIMEOUT_MS", 300)
    sync_runner.run(pool, reg_id)
    (run,) = runs(admin_conn, reg_id)
    assert run["status"] == "FAIL" and run["fail_seq"] == 1
    assert state(admin_conn, reg_id)["tries"] == 1
    assert stop_of(admin_conn, system["id"]) == (None, None)


# --- skipping and not running ----------------------------------------------------------------


def test_sync_turned_off_before_the_run_is_skipped(api, admin_conn, pool, target, system, project):
    reg_id = in_progress(api, system, project)
    assert put_sync(api, system["id"], [(MERGE, None)], use=False).status_code == 200
    sync_runner.run(pool, reg_id)
    (run,) = runs(admin_conn, reg_id)
    assert (run["status"], run["skip_reason"]) == ("SKIPPED", "SYNC_OFF")
    assert state(admin_conn, reg_id)["done"] == 1
    assert target.regs() == []


def test_a_registration_no_longer_in_progress_is_skipped(
    api, admin_conn, pool, target, system, project
):
    reg_id = in_progress(api, system, project)
    assert save(api, reg_id, cell("spec"))["status"] == "INCOMPLETE"
    sync_runner.run(pool, reg_id)
    (run,) = runs(admin_conn, reg_id)
    assert (run["status"], run["skip_reason"]) == ("SKIPPED", "NOT_IN_PROGRESS")
    assert state(admin_conn, reg_id)["done"] == 1


def test_a_deleted_registration_is_skipped_and_its_state_stays(
    api, admin_conn, pool, target, system, project
):
    reg_id = in_progress(api, system, project)
    assert api.delete(f"{REG}/{reg_id}", headers=ADMIN).status_code == 204
    sync_runner.run(pool, reg_id)
    (run,) = runs(admin_conn, reg_id)
    assert (run["status"], run["skip_reason"]) == ("SKIPPED", "REG_DELETED")
    assert state(admin_conn, reg_id)["done"] == 1


def test_a_later_run_or_a_stopped_system_starts_nothing(
    api, admin_conn, pool, target, system, project
):
    reg_id = in_progress(api, system, project)
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYNC_STATE SET NEXT_RUN_AT = SYSTIMESTAMP + INTERVAL '1' HOUR"
            " WHERE REG_ID = :r",
            r=reg_id,
        )
    admin_conn.commit()
    sync_runner.run(pool, reg_id)
    assert runs(admin_conn, reg_id) == []

    make_due(admin_conn, reg_id)
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYNC_STOP_AT = SYSTIMESTAMP WHERE SYSTEM_ID = :s",
            s=system["id"],
        )
    admin_conn.commit()
    sync_runner.run(pool, reg_id)
    assert runs(admin_conn, reg_id) == []
    assert state(admin_conn, reg_id)["done"] == 0


# --- stopping the System ---------------------------------------------------------------------


@pytest.fixture
def owned(api, system) -> dict:
    r = api.put(
        f"/api/v1/admin/systems/{system['id']}/owners", json={"userIds": ["adm01"]}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()
    return system


def test_a_missing_column_stops_the_system_with_one_mail_and_keeps_the_request(
    api, admin_conn, pool, target, owned, project
):
    system = owned
    assert put_sync(api, system["id"], [(NO_COLUMN, None)]).status_code == 200
    reg_id = in_progress(api, system, project)
    sync_runner.run(pool, reg_id)

    (run,) = runs(admin_conn, reg_id)
    assert run["status"] == "FAIL" and "ORA-00904" in run["error_msg"]
    stopped_at, stop_run = stop_of(admin_conn, system["id"])
    assert stopped_at is not None and stop_run == run["run_id"]
    s = state(admin_conn, reg_id)
    assert (s["req"], s["done"], s["tries"], s["failed"]) == (1, 0, 0, "N")
    (mail,) = mails(admin_conn, "[Sync 멈춤]")
    assert mail[0] == "adm01@example.com"
    assert mail[1] == f"[Sync 멈춤] {system['systemName']}"
    assert "ORA-00904" in mail[2] and "[재개]" in mail[2]
    assert f"/admin/systems/{system['id']}?tab=sync" in mail[2]
    stop = get_sync(api, system["id"])["stop"]
    assert stop["error"].startswith("ORA-00904")
    assert stop["stoppedAt"] is not None
    del stop["stoppedAt"], stop["error"]
    assert stop == {
        "runId": run["run_id"],
        "registrationId": reg_id,
        "projectDisplayName": "Sync",
        "revisionName": None,
        "failSeq": 1,
        "failItemName": None,
    }

    other = in_progress(api, system, create_project(api, "PRJT", "Other"))
    sync_runner.run(pool, other)  # stopped: no attempt
    assert runs(admin_conn, other) == []

    # saving the definition again resumes it
    assert put_sync(api, system["id"], [(MERGE, None)]).status_code == 200
    sync_runner.run(pool, reg_id)
    assert runs(admin_conn, reg_id)[-1]["status"] == "OK"
    assert target.regs() == [("PRJS", "A")]
    assert len(mails(admin_conn, "[Sync 멈춤]")) == 1


def test_a_target_that_fails_the_check_at_run_time_stops_the_system(
    api, admin_conn, pool, target, owned, project, own_synonym
):
    system = owned
    own_synonym("REG_SYNC_T.SYNC_REG")
    sql = "DELETE FROM SYNC_SYN WHERE PROJECT_CODE = :project_code"
    assert put_sync(api, system["id"], [(sql, None)]).status_code == 200
    reg_id = in_progress(api, system, project)
    own_synonym("REG_SYNC_T.SYNC_REG_V")
    sync_runner.run(pool, reg_id)
    (run,) = runs(admin_conn, reg_id)
    assert run["status"] == "FAIL" and "TARGET_NOT_TABLE" in run["error_msg"]
    assert stop_of(admin_conn, system["id"])[1] == run["run_id"]
    assert len(mails(admin_conn, "[Sync 멈춤]")) == 1


# --- runs that were cut off ------------------------------------------------------------------


def _running(conn, reg_id: int, system_id: int, minutes_ago: int, *, last: bool) -> int:
    with conn.cursor() as cur:
        run_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_SYNC_RUN (REG_ID, SYSTEM_ID, REQ_SEQ, TRY_NO, STATUS, STARTED_AT)"
            " VALUES (:r, :s, 1, 1, 'RUNNING', SYSTIMESTAMP - NUMTODSINTERVAL(:m, 'MINUTE'))"
            " RETURNING RUN_ID INTO :id",
            r=reg_id,
            s=system_id,
            m=minutes_ago,
            id=run_id,
        )
        rid = run_id.getvalue()[0]
        if last:
            cur.execute(
                "UPDATE R_SYNC_STATE SET LAST_RUN_ID = :id WHERE REG_ID = :r", id=rid, r=reg_id
            )
    conn.commit()
    return rid


def test_a_cut_off_run_counts_as_one_failure_only_while_it_is_the_last_one(
    api, admin_conn, pool, system, project
):
    reg_id = in_progress(api, system, project)
    old = _running(admin_conn, reg_id, system["id"], 40, last=False)
    cut = _running(admin_conn, reg_id, system["id"], 31, last=True)
    fresh = in_progress(api, system, create_project(api, "PRJT", "Other"))
    recent = _running(admin_conn, fresh, system["id"], 5, last=True)

    with unit_of_work(pool) as conn:
        assert sync_runner.recover_cut_off(conn) == 2
    by_id = {r["run_id"]: r for r in runs(admin_conn, reg_id) + runs(admin_conn, fresh)}
    assert by_id[old]["status"] == by_id[cut]["status"] == "FAIL"
    assert by_id[recent]["status"] == "RUNNING"
    s = state(admin_conn, reg_id)
    assert (s["tries"], s["failed"]) == (1, "N")  # only the last one counted


def test_a_run_still_holding_the_lock_is_not_cut_off(api, admin_conn, pool, system, project):
    reg_id = in_progress(api, system, project)
    cut = _running(admin_conn, reg_id, system["id"], 31, last=True)
    holder = oracledb.connect(**TEST_DB)
    try:
        with holder.cursor() as cur:
            cur.execute("INSERT INTO R_SYNC_REG_LOCK (REG_ID) VALUES (:r)", r=reg_id)
        holder.commit()
        with holder.cursor() as cur:
            cur.execute("SELECT 1 FROM R_SYNC_REG_LOCK WHERE REG_ID = :r FOR UPDATE", r=reg_id)
        with unit_of_work(pool) as conn:
            assert sync_runner.recover_cut_off(conn) == 0
        assert runs(admin_conn, reg_id)[0]["run_id"] == cut
        assert runs(admin_conn, reg_id)[0]["status"] == "RUNNING"
    finally:
        holder.rollback()
        holder.close()
