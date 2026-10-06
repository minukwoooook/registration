"""PROJECT_ATTR_DEF."""

import oracledb

from app.models.admin import ProjectAttrDefOut
from app.repositories.rows import is_y, yn

_COLS = "ATTR_KEY, LABEL, SORT_ORDER, USE_YN"


def _out(row) -> ProjectAttrDefOut:
    return ProjectAttrDefOut(attr_key=row[0], label=row[1], sort_order=row[2], use=is_y(row[3]))


def list_all(conn: oracledb.Connection, *, in_use_only: bool = False) -> list[ProjectAttrDefOut]:
    where = " WHERE USE_YN = 'Y'" if in_use_only else ""
    with conn.cursor() as cur:
        cur.execute(f"SELECT {_COLS} FROM R_PROJECT_ATTR_DEF{where} ORDER BY SORT_ORDER, ATTR_KEY")
        return [_out(r) for r in cur.fetchall()]


def get(conn: oracledb.Connection, attr_key: str) -> ProjectAttrDefOut | None:
    with conn.cursor() as cur:
        cur.execute(f"SELECT {_COLS} FROM R_PROJECT_ATTR_DEF WHERE ATTR_KEY = :k", k=attr_key)
        row = cur.fetchone()
    return _out(row) if row else None


def insert(conn: oracledb.Connection, d: ProjectAttrDefOut, user_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_PROJECT_ATTR_DEF (ATTR_KEY, LABEL, SORT_ORDER, USE_YN, CREATED_BY,"
            " UPDATED_BY) VALUES (:k, :label, :sort, :use, :u, :u)",
            k=d.attr_key,
            label=d.label,
            sort=d.sort_order,
            use=yn(d.use),
            u=user_id,
        )


def update(conn: oracledb.Connection, d: ProjectAttrDefOut, user_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_PROJECT_ATTR_DEF SET LABEL = :label, SORT_ORDER = :sort, USE_YN = :use,"
            " UPDATED_BY = :u, UPDATED_AT = SYSTIMESTAMP WHERE ATTR_KEY = :k",
            k=d.attr_key,
            label=d.label,
            sort=d.sort_order,
            use=yn(d.use),
            u=user_id,
        )


def delete(conn: oracledb.Connection, attr_key: str) -> bool:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_PROJECT_ATTR_DEF WHERE ATTR_KEY = :k", k=attr_key)
        return cur.rowcount > 0
