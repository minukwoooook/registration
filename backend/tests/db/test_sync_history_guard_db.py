"""The Sync Query history cannot be changed, not even by a Sync statement (spec.md → Sync Query →
정의, ADR-0036)."""

import oracledb
import pytest

from app.engine.query_executor import SyncDbError, execute_sync
from tests.db.test_sync_query_api import MERGE, put_sync, sync_system

COUNT = "SELECT COUNT(*) FROM R_SYNC_DEF_HIST"


def count(conn) -> int:
    with conn.cursor() as cur:
        cur.execute(COUNT)
        return cur.fetchone()[0]


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE R_SYNC_DEF_HIST SET CHANGED_BY = 'someone'",
        "DELETE FROM R_SYNC_DEF_HIST",
        "UPDATE R_SYNC_DEF_HIST_STMT SET SQL_TEXT = 'x'",
        "DELETE FROM R_SYNC_DEF_HIST_STMT",
    ],
)
def test_saved_history_cannot_be_changed(api, admin_conn, sql):
    put_sync(api, sync_system(api)["id"], [(MERGE, None)])
    with admin_conn.cursor() as cur, pytest.raises(oracledb.DatabaseError, match="ORA-20901"):
        cur.execute(sql)
    admin_conn.rollback()


def test_a_new_save_still_adds_to_the_history(api, admin_conn):
    system_id = sync_system(api)["id"]
    put_sync(api, system_id, [(MERGE, None)])
    put_sync(api, system_id, [(MERGE, None)])
    assert count(admin_conn) == 2


def test_a_sync_statement_cannot_delete_the_history(api, admin_conn):
    put_sync(api, sync_system(api)["id"], [(MERGE, None)])
    with pytest.raises(SyncDbError) as e:
        execute_sync(admin_conn, "DELETE FROM R_SYNC_DEF_HIST", {}, timeout_ms=5000)
    admin_conn.rollback()
    assert e.value.code == "ORA-20901"
    assert count(admin_conn) == 1
