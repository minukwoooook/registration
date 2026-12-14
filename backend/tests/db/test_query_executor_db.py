"""Running ADMIN Queries: binds, row limit, timeout, result columns, SQL errors (ADR-0005)."""

import oracledb
import pytest

from app.engine.query_executor import QueryConnectionLost, QueryPurpose, QueryRejected, execute
from tests.db.conftest import TEST_DB

SUBCAT = QueryPurpose.SUBCAT_LIST


@pytest.fixture
def blocks(admin_conn):
    with admin_conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO DEV_BLOCK (PROJECT_CODE, REVISION, BLOCK_NAME) VALUES (:1, :2, :3)",
            [("P1", "EVT0", "CPU"), ("P1", "EVT0", "NPU"), ("P1", "EVT1", "GPU")],
        )
    admin_conn.commit()


def _reason(e: pytest.ExceptionInfo) -> set[str]:
    return {f["reason"] for f in e.value.fields}


def test_binds_values_by_name_and_returns_rows(admin_conn, blocks):
    r = execute(
        admin_conn,
        "SELECT BLOCK_NAME AS VALUE FROM DEV_BLOCK"
        " WHERE PROJECT_CODE = :project_code AND REVISION = :REVISION ORDER BY 1",
        SUBCAT,
        {"project_code": "P1", "revision": "EVT0", "user_id": "ignored"},
    )
    assert r.columns == ["VALUE"]
    assert r.rows == [["CPU"], ["NPU"]]
    assert r.truncated is False


def test_in_bind_for_the_longest_input_key_runs(admin_conn):
    # Input Keys may be 30 characters (spec.md), so `:in_<key>` can be 33 (P4b check).
    key = "k" * 30
    r = execute(admin_conn, f"SELECT :in_{key} AS VALUE FROM DUAL", SUBCAT, {f"in_{key}": "CPU"})
    assert r.rows == [["CPU"]]


def test_missing_bind_values_are_null(admin_conn, blocks):
    r = execute(
        admin_conn,
        "SELECT BLOCK_NAME VALUE FROM DEV_BLOCK WHERE :revision IS NULL AND REVISION = 'EVT1'",
        SUBCAT,
        {},
    )
    assert r.rows == [["GPU"]]


def test_bind_values_are_never_spliced_into_the_sql(admin_conn, blocks):
    r = execute(
        admin_conn,
        "SELECT BLOCK_NAME VALUE FROM DEV_BLOCK WHERE PROJECT_CODE = :project_code",
        SUBCAT,
        {"project_code": "P1' OR '1'='1"},
    )
    assert r.rows == []


def test_more_than_1000_rows_are_cut_and_flagged(admin_conn):
    r = execute(admin_conn, "SELECT LEVEL VALUE FROM DUAL CONNECT BY LEVEL <= 1500", SUBCAT, {})
    assert len(r.rows) == 1000
    assert r.truncated is True


def test_exactly_1000_rows_is_not_truncated(admin_conn):
    r = execute(admin_conn, "SELECT LEVEL VALUE FROM DUAL CONNECT BY LEVEL <= 1000", SUBCAT, {})
    assert len(r.rows) == 1000
    assert r.truncated is False


SLOW = "SELECT COUNT(*) VALUE FROM ALL_OBJECTS a, ALL_OBJECTS b, ALL_OBJECTS c"


@pytest.fixture
def own_conn():
    """A connection of the test's own: a timeout may close it."""
    conn = oracledb.connect(**TEST_DB)
    yield conn
    if conn.is_healthy():
        conn.close()


def test_slow_query_times_out_and_the_connection_stays_usable(own_conn):
    # The server answers the driver's break well within the timeout, so the connection survives.
    with pytest.raises(QueryRejected) as e:
        execute(own_conn, SLOW, SUBCAT, {}, timeout_ms=2000)
    assert _reason(e) == {"TIMEOUT"}
    assert execute(own_conn, "SELECT 1 VALUE FROM DUAL", SUBCAT, {}).rows == [[1]]


def test_a_timeout_that_closes_the_connection_is_not_a_query_rejection(own_conn):
    # After a call timeout the driver waits for the break answer for the same timeout; with 1 ms
    # it never comes, so the driver closes the connection (DPY-4011). The transaction is gone, so
    # callers must not take this as a QueryRejected they can carry on from.
    with pytest.raises(QueryConnectionLost) as e:
        execute(own_conn, SLOW, SUBCAT, {}, timeout_ms=1)
    assert not isinstance(e.value, QueryRejected)
    assert (e.value.status, e.value.code) == (422, "QUERY_REJECTED")
    assert [f["reason"] for f in e.value.fields] == ["TIMEOUT"]
    assert not own_conn.is_healthy()


def test_timeout_is_restored_after_the_call(admin_conn):
    admin_conn.call_timeout = 0
    execute(admin_conn, "SELECT 1 VALUE FROM DUAL", SUBCAT, {})
    assert admin_conn.call_timeout == 0


@pytest.mark.parametrize(
    ("purpose", "sql", "missing"),
    [
        (QueryPurpose.OPTION, "SELECT 1 VALUE FROM DUAL", "LABEL"),
        (QueryPurpose.SUBCAT_LIST, "SELECT 1 NAME FROM DUAL", "VALUE"),
        (QueryPurpose.DEFAULT, "SELECT 1 X FROM DUAL", "VALUE"),
        (QueryPurpose.ACTION, "SELECT 'OK' STATUS FROM DUAL", "MESSAGE"),
        (QueryPurpose.HEALTH, "SELECT 'x' MESSAGE FROM DUAL", "STATUS"),
    ],
)
def test_result_columns_are_checked_per_purpose(admin_conn, purpose, sql, missing):
    with pytest.raises(QueryRejected) as e:
        execute(admin_conn, sql, purpose, {})
    assert ("MISSING_COLUMN", missing) in [(f["reason"], f["detail"]) for f in e.value.fields]


def test_result_column_names_are_case_insensitive(admin_conn):
    r = execute(admin_conn, 'SELECT 1 "value", 2 label FROM DUAL', QueryPurpose.OPTION, {})
    assert r.columns == ["VALUE", "LABEL"]


def test_label_is_optional_for_subcat_lists(admin_conn):
    assert execute(admin_conn, "SELECT 'CPU' VALUE FROM DUAL", SUBCAT, {}).rows == [["CPU"]]


def test_oracle_error_is_rejected_with_its_message(admin_conn):
    with pytest.raises(QueryRejected) as e:
        execute(admin_conn, "SELECT X VALUE FROM NO_SUCH_TABLE", SUBCAT, {})
    (field,) = e.value.fields
    assert field["reason"] == "SQL_ERROR"
    assert "ORA-00942" in field["detail"]


def test_an_oracle_error_is_logged_with_its_message(admin_conn, caplog):
    with pytest.raises(QueryRejected):
        execute(admin_conn, "SELECT X VALUE FROM NO_SUCH_TABLE", SUBCAT, {})
    (rec,) = [r for r in caplog.records if r.name == "app.engine.query_executor"]
    assert rec.levelname == "WARNING" and "ORA-00942" in rec.getMessage()


def test_static_violations_are_rejected_before_running(admin_conn, blocks):
    with pytest.raises(QueryRejected) as e:
        execute(admin_conn, "DELETE FROM DEV_BLOCK", SUBCAT, {})
    assert "NOT_SELECT" in _reason(e)
    with admin_conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM DEV_BLOCK")
        assert cur.fetchone()[0] == 3


def test_dates_come_back_as_iso_strings(admin_conn):
    r = execute(admin_conn, "SELECT DATE '2026-05-01' VALUE FROM DUAL", SUBCAT, {})
    assert r.rows == [["2026-05-01T00:00:00"]]
