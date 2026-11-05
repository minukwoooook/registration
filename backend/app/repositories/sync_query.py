"""Sync Query definition: SYS_SYNC_STMT (current list), SYNC_DEF_HIST(_STMT) (every save) and the
Sync columns of SYS_SYSTEM (erd.md 4). Statement SQL lives in ADMIN_QUERY (PURPOSE 'SYNC')."""

from dataclasses import dataclass
from datetime import datetime

import oracledb

from app.repositories import admin_queries
from app.repositories.rows import is_y, yn


@dataclass
class Stmt:
    seq: int
    sql_text: str
    section_id: int | None
    section_key: str | None


@dataclass
class SyncDef:
    use: bool
    stopped_at: datetime | None
    stop_run_id: int | None
    statements: list[Stmt]
    changed_by: str | None  # of the latest history entry
    changed_at: datetime | None


def load(conn: oracledb.Connection, system_id: int) -> SyncDef:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT SYNC_USE_YN, SYNC_STOP_AT, SYNC_STOP_RUN_ID FROM R_SYS_SYSTEM"
            " WHERE SYSTEM_ID = :s",
            s=system_id,
        )
        use, stopped_at, stop_run_id = cur.fetchone()
        cur.execute(
            "SELECT st.SEQ, q.SQL_TEXT, st.SECTION_ID, sec.SECTION_KEY FROM R_SYS_SYNC_STMT st"
            " JOIN R_ADMIN_QUERY q ON q.QUERY_ID = st.QUERY_ID"
            " LEFT JOIN R_SYS_SECTION sec ON sec.SECTION_ID = st.SECTION_ID"
            " WHERE st.SYSTEM_ID = :s ORDER BY st.SEQ",
            s=system_id,
        )
        statements = [Stmt(*r) for r in cur.fetchall()]
        cur.execute(
            "SELECT CHANGED_BY, CHANGED_AT FROM R_SYNC_DEF_HIST WHERE SYSTEM_ID = :s"
            " ORDER BY HIST_ID DESC FETCH FIRST 1 ROW ONLY",
            s=system_id,
        )
        changed_by, changed_at = cur.fetchone() or (None, None)
    return SyncDef(is_y(use), stopped_at, stop_run_id, statements, changed_by, changed_at)


def _delete_statements(cur, system_id: int) -> None:
    cur.execute("SELECT QUERY_ID FROM R_SYS_SYNC_STMT WHERE SYSTEM_ID = :s", s=system_id)
    query_ids = [r[0] for r in cur.fetchall()]
    cur.execute("DELETE FROM R_SYS_SYNC_STMT WHERE SYSTEM_ID = :s", s=system_id)
    cur.executemany("DELETE FROM R_ADMIN_QUERY WHERE QUERY_ID = :1", [(q,) for q in query_ids])


def replace(
    conn: oracledb.Connection,
    system_id: int,
    use: bool,
    statements: list[tuple[str, int | None]],  # (SQL, SECTION_ID) in run order
    user_id: str,
) -> int:
    """Store the whole definition, clear a Sync stop and add a history entry. Returns its ID."""
    with conn.cursor() as cur:
        _delete_statements(cur, system_id)
        for seq, (sql, section_id) in enumerate(statements, start=1):
            query_id = admin_queries.insert(conn, admin_queries.SYNC_PURPOSE, sql, user_id)
            cur.execute(
                "INSERT INTO R_SYS_SYNC_STMT (SYSTEM_ID, SEQ, QUERY_ID, SECTION_ID, CREATED_BY,"
                " UPDATED_BY) VALUES (:s, :seq, :q, :sec, :u, :u)",
                s=system_id,
                seq=seq,
                q=query_id,
                sec=section_id,
                u=user_id,
            )
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYNC_USE_YN = :use, SYNC_STOP_AT = NULL,"
            " SYNC_STOP_RUN_ID = NULL, UPDATED_BY = :u, UPDATED_AT = SYSTIMESTAMP"
            " WHERE SYSTEM_ID = :s",
            use=yn(use),
            u=user_id,
            s=system_id,
        )
        hist_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_SYNC_DEF_HIST (SYSTEM_ID, USE_YN, CHANGED_BY, CHANGED_AT, CREATED_BY,"
            " UPDATED_BY) VALUES (:s, :use, :u, SYSTIMESTAMP, :u, :u)"
            " RETURNING HIST_ID INTO :h",
            s=system_id,
            use=yn(use),
            u=user_id,
            h=hist_id,
        )
        new_hist = hist_id.getvalue()[0]
        for seq, (sql, section_id) in enumerate(statements, start=1):
            cur.setinputsizes(sql=oracledb.DB_TYPE_CLOB)
            cur.execute(
                "INSERT INTO R_SYNC_DEF_HIST_STMT (HIST_ID, SEQ, SECTION_ID, SQL_TEXT, CREATED_BY,"
                " UPDATED_BY) VALUES (:h, :seq, :sec, :sql, :u, :u)",
                h=new_hist,
                seq=seq,
                sec=section_id,
                sql=sql,
                u=user_id,
            )
    return new_hist


def delete_for_system(conn: oracledb.Connection, system_id: int) -> None:
    """Before the System row goes. The history stays (it is never deleted)."""
    with conn.cursor() as cur:
        _delete_statements(cur, system_id)
