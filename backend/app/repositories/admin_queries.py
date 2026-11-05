"""ADMIN_QUERY. SQL_TEXT is only ever run through app.engine.query_executor.

Sync Query statements are ADMIN_QUERY rows too (PURPOSE 'SYNC'), but they belong to one System
and are edited only through its sync-query API, so list_all and get leave them out."""

import oracledb

from app.models.admin import AdminQueryOut, QueryRef

_COLS = "QUERY_ID, PURPOSE, SQL_TEXT, UPDATED_BY, UPDATED_AT"
SYNC_PURPOSE = "SYNC"


def _out(row) -> AdminQueryOut:
    return AdminQueryOut(
        id=row[0], purpose=row[1], sql_text=row[2], updated_by=row[3], updated_at=row[4]
    )


def list_all(conn: oracledb.Connection) -> list[AdminQueryOut]:
    with conn.cursor() as cur:
        cur.execute(
            f"SELECT {_COLS} FROM R_ADMIN_QUERY WHERE PURPOSE <> :sync ORDER BY QUERY_ID",
            sync=SYNC_PURPOSE,
        )
        return [_out(r) for r in cur.fetchall()]


def get(conn: oracledb.Connection, query_id: int) -> AdminQueryOut | None:
    with conn.cursor() as cur:
        cur.execute(
            f"SELECT {_COLS} FROM R_ADMIN_QUERY WHERE QUERY_ID = :id AND PURPOSE <> :sync",
            id=query_id,
            sync=SYNC_PURPOSE,
        )
        row = cur.fetchone()
    return _out(row) if row else None


def references(conn: oracledb.Connection, query_id: int) -> list[QueryRef]:
    """Who uses the query: Sub Category types and System Health Checks (Input attributes are
    added by the caller)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT SUBCAT_TYPE_ID, TYPE_NAME FROM R_SUBCAT_TYPE WHERE LIST_QUERY_ID = :id"
            " ORDER BY SUBCAT_TYPE_ID",
            id=query_id,
        )
        refs = [QueryRef(kind="SUBCAT_TYPE", id=r[0], name=r[1]) for r in cur.fetchall()]
        cur.execute(
            "SELECT SYSTEM_ID, SYSTEM_NAME FROM R_SYS_SYSTEM WHERE HEALTH_QUERY_ID = :id"
            " ORDER BY SYSTEM_ID",
            id=query_id,
        )
        return refs + [QueryRef(kind="SYSTEM_HEALTH", id=r[0], name=r[1]) for r in cur.fetchall()]


def insert(conn: oracledb.Connection, purpose: str, sql_text: str, user_id: str) -> int:
    with conn.cursor() as cur:
        new_id = cur.var(int)
        cur.setinputsizes(sql_text=oracledb.DB_TYPE_CLOB)
        cur.execute(
            "INSERT INTO R_ADMIN_QUERY (PURPOSE, SQL_TEXT, CREATED_BY, UPDATED_BY)"
            " VALUES (:purpose, :sql_text, :u, :u) RETURNING QUERY_ID INTO :new_id",
            purpose=purpose,
            sql_text=sql_text,
            u=user_id,
            new_id=new_id,
        )
        return new_id.getvalue()[0]


def update_sql(conn: oracledb.Connection, query_id: int, sql_text: str, user_id: str) -> None:
    with conn.cursor() as cur:
        cur.setinputsizes(sql_text=oracledb.DB_TYPE_CLOB)
        cur.execute(
            "UPDATE R_ADMIN_QUERY SET SQL_TEXT = :sql_text, UPDATED_BY = :u,"
            " UPDATED_AT = SYSTIMESTAMP WHERE QUERY_ID = :id",
            sql_text=sql_text,
            u=user_id,
            id=query_id,
        )


def delete(conn: oracledb.Connection, query_id: int) -> None:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_ADMIN_QUERY WHERE QUERY_ID = :id", id=query_id)
