"""PTYPE_DEFAULT_SYS: the Default Systems of each Product Type."""

import oracledb


def product_type_codes(conn: oracledb.Connection) -> set[str]:
    with conn.cursor() as cur:
        cur.execute("SELECT PRODUCT_TYPE_CODE FROM PRODUCT_TYPE")
        return {r[0] for r in cur.fetchall()}


def by_system(conn: oracledb.Connection) -> dict[int, list[str]]:
    """System id -> its Product Types, sorted."""
    out: dict[int, list[str]] = {}
    with conn.cursor() as cur:
        cur.execute("SELECT SYSTEM_ID, PRODUCT_TYPE_CODE FROM R_PTYPE_DEFAULT_SYS ORDER BY 1, 2")
        for sid, code in cur.fetchall():
            out.setdefault(sid, []).append(code)
    return out


def by_product_type(conn: oracledb.Connection) -> dict[str, set[int]]:
    out: dict[str, set[int]] = {}
    with conn.cursor() as cur:
        cur.execute("SELECT PRODUCT_TYPE_CODE, SYSTEM_ID FROM R_PTYPE_DEFAULT_SYS")
        for code, sid in cur.fetchall():
            out.setdefault(code, set()).add(sid)
    return out


def set_for_system(conn: oracledb.Connection, system_id: int, codes: list[str], by: str) -> None:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_PTYPE_DEFAULT_SYS WHERE SYSTEM_ID = :s", s=system_id)
        cur.executemany(
            "INSERT INTO R_PTYPE_DEFAULT_SYS (PRODUCT_TYPE_CODE, SYSTEM_ID, CREATED_BY, UPDATED_BY)"
            " VALUES (:c, :s, :u, :u)",
            [{"c": c, "s": system_id, "u": by} for c in dict.fromkeys(codes)],
        )


def set_for_product_type(conn: oracledb.Connection, code: str, ids: list[int], by: str) -> None:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_PTYPE_DEFAULT_SYS WHERE PRODUCT_TYPE_CODE = :c", c=code)
        cur.executemany(
            "INSERT INTO R_PTYPE_DEFAULT_SYS (PRODUCT_TYPE_CODE, SYSTEM_ID, CREATED_BY, UPDATED_BY)"
            " VALUES (:c, :s, :u, :u)",
            [{"c": code, "s": s, "u": by} for s in dict.fromkeys(ids)],
        )
