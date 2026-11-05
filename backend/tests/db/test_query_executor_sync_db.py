"""Sync Query write target check through the DB dictionary (spec.md → Sync Query → 문장 검사).
REG_SYNC_T is the local stand-in for a System schema (db/docker-init/03_sync_target.sql)."""

import oracledb
import pytest

from app.engine.query_executor import QueryRejected, SyncDbError, execute_sync, resolve_sync_target
from tests.db.conftest import TEST_DB


def rejected(conn, target: str) -> list[tuple[str, str | None]]:
    with pytest.raises(QueryRejected) as e:
        resolve_sync_target(conn, target)
    return [(f["reason"], f["detail"]) for f in e.value.fields]


@pytest.fixture
def own_synonym(admin_conn):
    """A synonym in the app schema, re-pointed by the test."""

    def point(to: str) -> None:
        with admin_conn.cursor() as cur:
            cur.execute(f"CREATE OR REPLACE SYNONYM SYNC_SYN FOR {to}")

    yield point
    with admin_conn.cursor() as cur:
        cur.execute("DROP SYNONYM SYNC_SYN")


def test_a_granted_table_in_another_schema_is_a_target(admin_conn):
    assert resolve_sync_target(admin_conn, "REG_SYNC_T.SYNC_REG") == "REG_SYNC_T.SYNC_REG"


def test_a_view_is_not_a_target(admin_conn):
    assert rejected(admin_conn, "REG_SYNC_T.SYNC_REG_V") == [
        ("TARGET_NOT_TABLE", "REG_SYNC_T.SYNC_REG_V")
    ]


def test_a_synonym_is_followed_to_its_table(admin_conn):
    assert resolve_sync_target(admin_conn, "REG_SYNC_T.SYN_REG") == "REG_SYNC_T.SYNC_REG"


def test_a_synonym_to_a_view_is_not_a_target(admin_conn):
    assert rejected(admin_conn, "REG_SYNC_T.SYN_REG_V") == [
        ("TARGET_NOT_TABLE", "REG_SYNC_T.SYN_REG_V → REG_SYNC_T.SYNC_REG_V")
    ]


def test_an_r_table_is_forbidden_even_outside_the_app_schema(admin_conn):
    assert rejected(admin_conn, "REG_SYNC_T.SYN_LEGACY") == [
        ("WRITE_TARGET_FORBIDDEN", "REG_SYNC_T.SYN_LEGACY → REG_SYNC_T.R_LEGACY")
    ]


@pytest.mark.parametrize(
    ("target", "detail"),
    [("DEV_BLOCK", "DEV_BLOCK → REG_TEST.DEV_BLOCK"), ("REG_TEST.DEV_BLOCK", "REG_TEST.DEV_BLOCK")],
)
def test_a_table_of_the_app_schema_is_forbidden(admin_conn, target, detail):
    assert rejected(admin_conn, target) == [("WRITE_TARGET_FORBIDDEN", detail)]


def test_a_synonym_into_the_app_schema_is_forbidden(admin_conn, own_synonym):
    own_synonym("R_CODE")
    assert rejected(admin_conn, "SYNC_SYN") == [
        ("WRITE_TARGET_FORBIDDEN", "SYNC_SYN → REG_TEST.R_CODE")
    ]


@pytest.mark.parametrize(
    "target", ["REG_SYNC_T.NOPE", "NOPE", "NOSCHEMA.SYNC_REG", "REG_SYNC_T.SYNC_NOGRANT"]
)
def test_an_unknown_or_ungranted_name_is_unresolved(admin_conn, target):
    assert rejected(admin_conn, target) == [("TARGET_UNRESOLVED", target)]


def test_an_app_schema_synonym_to_a_granted_table_is_a_target_until_it_is_re_pointed(
    admin_conn, own_synonym
):
    own_synonym("REG_SYNC_T.SYNC_ITEM")
    assert resolve_sync_target(admin_conn, "SYNC_SYN") == "REG_SYNC_T.SYNC_ITEM"
    own_synonym("REG_SYNC_T.SYNC_REG_V")
    assert rejected(admin_conn, "SYNC_SYN") == [
        ("TARGET_NOT_TABLE", "SYNC_SYN → REG_SYNC_T.SYNC_REG_V")
    ]


def test_a_synonym_over_a_db_link_is_not_a_target(admin_conn, own_synonym):
    own_synonym("REG_SYNC_T.SYNC_REG@NOWHERE")
    assert rejected(admin_conn, "SYNC_SYN") == [("TARGET_NOT_TABLE", "SYNC_SYN")]


# --- execute_sync -----------------------------------------------------------------------------

INSERT = (
    "INSERT INTO REG_SYNC_T.SYNC_REG (PROJECT_CODE, REVISION, SPEC)"
    " VALUES (:project_code, :revision, :in_spec)"
)


@pytest.fixture
def target(admin_conn):
    """REG_SYNC_T is not one of the test schema's tables, so its rows are cleaned here."""

    def rows() -> list[tuple]:
        with admin_conn.cursor() as cur:
            cur.execute("SELECT PROJECT_CODE, REVISION, SPEC FROM REG_SYNC_T.SYNC_REG")
            return cur.fetchall()

    with admin_conn.cursor() as cur:
        cur.execute("DELETE FROM REG_SYNC_T.SYNC_REG")
    admin_conn.commit()
    yield rows
    admin_conn.rollback()
    with admin_conn.cursor() as cur:
        cur.execute("DELETE FROM REG_SYNC_T.SYNC_REG")
    admin_conn.commit()


@pytest.fixture
def conn():
    c = oracledb.connect(**TEST_DB)
    yield c
    if c.is_healthy():
        c.rollback()
        c.close()


def test_execute_sync_runs_in_the_callers_transaction_with_only_the_binds_it_uses(conn, target):
    binds = {"project_code": "P1", "in_spec": "A", "in_other": "x", "item_name": "I"}
    assert execute_sync(conn, INSERT, binds, timeout_ms=5000) == 1
    assert target() == []  # not committed
    conn.commit()
    assert target() == [("P1", None, "A")]  # :revision missing -> NULL


def test_execute_sync_checks_the_statement_and_the_target_again(conn, target, own_synonym):
    with pytest.raises(QueryRejected):
        execute_sync(conn, INSERT + ";", {"project_code": "P1"}, timeout_ms=5000)
    own_synonym("REG_SYNC_T.SYNC_REG_V")
    sql = "INSERT INTO SYNC_SYN (PROJECT_CODE, SPEC) VALUES (:project_code, 'A')"
    with pytest.raises(QueryRejected) as e:
        execute_sync(conn, sql, {"project_code": "P1"}, timeout_ms=5000)
    assert e.value.fields[0]["reason"] == "TARGET_NOT_TABLE"
    conn.commit()
    assert target() == []


def test_a_db_error_carries_its_ora_code(conn, target):
    with pytest.raises(SyncDbError) as e:
        execute_sync(conn, INSERT, {"project_code": "P1"}, timeout_ms=5000)  # SPEC NOT NULL
    assert (e.value.code, e.value.timeout) == ("ORA-01400", False)
    assert "SPEC" in e.value.message
    # the driver's "\nHelp: https://docs.oracle.com/…" line is not part of the message: it is
    # stored, mailed one line per Registration and shown in S8
    assert "Help:" not in e.value.message
    assert "\n" not in e.value.message


def test_a_timeout_is_a_sync_db_error(conn, target):
    slow = (
        "UPDATE REG_SYNC_T.SYNC_REG SET SPEC ="
        " (SELECT COUNT(*) FROM ALL_OBJECTS a, ALL_OBJECTS b, ALL_OBJECTS c)"
    )
    with pytest.raises(SyncDbError) as e:
        # an empty table still has to compute the subquery once per row: give it one row
        execute_sync(conn, INSERT, {"project_code": "P1", "in_spec": "A"}, timeout_ms=5000)
        execute_sync(conn, slow, {}, timeout_ms=1)
    assert e.value.timeout is True
