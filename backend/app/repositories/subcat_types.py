"""SUBCAT_TYPE."""

import oracledb

from app.models.admin import SubcatTypeOut
from app.repositories.rows import is_y, yn

_COLS = "SUBCAT_TYPE_ID, TYPE_CODE, TYPE_NAME, LIST_QUERY_ID, NEED_REVISION_YN, USE_YN"


def _out(row) -> SubcatTypeOut:
    return SubcatTypeOut(
        id=row[0],
        type_code=row[1],
        type_name=row[2],
        list_query_id=row[3],
        need_revision=is_y(row[4]),
        use=is_y(row[5]),
        user_defined=row[3] is None,
    )


def list_all(conn: oracledb.Connection, *, in_use_only: bool = False) -> list[SubcatTypeOut]:
    where = " WHERE USE_YN = 'Y'" if in_use_only else ""
    with conn.cursor() as cur:
        cur.execute(f"SELECT {_COLS} FROM R_SUBCAT_TYPE{where} ORDER BY SUBCAT_TYPE_ID")
        return [_out(r) for r in cur.fetchall()]


def get(conn: oracledb.Connection, type_id: int) -> SubcatTypeOut | None:
    with conn.cursor() as cur:
        cur.execute(f"SELECT {_COLS} FROM R_SUBCAT_TYPE WHERE SUBCAT_TYPE_ID = :id", id=type_id)
        row = cur.fetchone()
    return _out(row) if row else None


def name_taken(conn: oracledb.Connection, name: str, *, except_id: int | None = None) -> bool:
    """Type names are unique ignoring case (UK_SUBCAT_TYPE_NAME on UPPER(TYPE_NAME))."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT COUNT(*) FROM R_SUBCAT_TYPE WHERE UPPER(TYPE_NAME) = UPPER(:n)"
            " AND SUBCAT_TYPE_ID <> NVL(:id, -1)",
            n=name,
            id=except_id,
        )
        return cur.fetchone()[0] > 0


def insert(
    conn: oracledb.Connection,
    *,
    type_code: str,
    type_name: str,
    list_query_id: int | None,
    need_revision: bool,
    use: bool,
    user_id: str,
) -> int:
    with conn.cursor() as cur:
        new_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_SUBCAT_TYPE (TYPE_CODE, TYPE_NAME, LIST_QUERY_ID, NEED_REVISION_YN,"
            " USE_YN, CREATED_BY, UPDATED_BY) VALUES (:code, :name, :q, :rev, :use, :u, :u)"
            " RETURNING SUBCAT_TYPE_ID INTO :new_id",
            code=type_code,
            name=type_name,
            q=list_query_id,
            rev=yn(need_revision),
            use=yn(use),
            u=user_id,
            new_id=new_id,
        )
        return new_id.getvalue()[0]


def update(conn: oracledb.Connection, t: SubcatTypeOut, user_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SUBCAT_TYPE SET TYPE_NAME = :name, LIST_QUERY_ID = :q,"
            " NEED_REVISION_YN = :rev, USE_YN = :use, UPDATED_BY = :u, UPDATED_AT = SYSTIMESTAMP"
            " WHERE SUBCAT_TYPE_ID = :id",
            name=t.type_name,
            q=t.list_query_id,
            rev=yn(t.need_revision),
            use=yn(t.use),
            u=user_id,
            id=t.id,
        )


def delete(conn: oracledb.Connection, type_id: int) -> bool:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_SUBCAT_TYPE WHERE SUBCAT_TYPE_ID = :id", id=type_id)
        return cur.rowcount > 0
