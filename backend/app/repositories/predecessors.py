"""SYS_DEP (predecessor Systems) and the Input links that point across Systems."""

from dataclasses import dataclass

import oracledb


@dataclass
class SystemBrief:
    id: int
    code: str
    name: str
    scope: str


_BRIEF = "s.SYSTEM_ID, s.SYSTEM_CODE, s.SYSTEM_NAME, s.SCOPE"


def predecessors(conn: oracledb.Connection, system_id: int) -> list[SystemBrief]:
    with conn.cursor() as cur:
        cur.execute(
            f"SELECT {_BRIEF} FROM R_SYS_DEP d JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = d.PRE_SYSTEM_ID"
            " WHERE d.SYSTEM_ID = :s ORDER BY s.SYSTEM_CODE",
            s=system_id,
        )
        return [SystemBrief(*r) for r in cur.fetchall()]


def successors(conn: oracledb.Connection, system_id: int) -> list[SystemBrief]:
    with conn.cursor() as cur:
        cur.execute(
            f"SELECT {_BRIEF} FROM R_SYS_DEP d JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = d.SYSTEM_ID"
            " WHERE d.PRE_SYSTEM_ID = :s ORDER BY s.SYSTEM_CODE",
            s=system_id,
        )
        return [SystemBrief(*r) for r in cur.fetchall()]


def edges(conn: oracledb.Connection) -> list[tuple[int, int]]:
    """(successor, predecessor) of every pair."""
    with conn.cursor() as cur:
        cur.execute("SELECT SYSTEM_ID, PRE_SYSTEM_ID FROM R_SYS_DEP ORDER BY 1, 2")
        return cur.fetchall()


def replace(conn: oracledb.Connection, system_id: int, pred_ids: list[int], user_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_SYS_DEP WHERE SYSTEM_ID = :s", s=system_id)
        cur.executemany(
            "INSERT INTO R_SYS_DEP (SYSTEM_ID, PRE_SYSTEM_ID, CREATED_BY, UPDATED_BY)"
            " VALUES (:s, :p, :u, :u)",
            [{"s": system_id, "p": p, "u": user_id} for p in pred_ids],
        )


@dataclass
class LinkRef:
    """An Input of a successor's version that takes its value from another System's Input."""

    system_id: int  # the successor
    system_code: str
    system_name: str
    version_id: int
    version_no: int | None  # None = Draft
    input_key: str
    source_system_id: int
    source_input_key: str
    mode: str


# Links in the latest published version and the Draft of each System (the versions an ADMIN
# still edits or a new Registration follows).
_CURRENT_LINKS = """
SELECT s.SYSTEM_ID, s.SYSTEM_CODE, s.SYSTEM_NAME, v.SYS_VERSION_ID, v.VERSION_NO, i.INPUT_KEY,
       src.SYSTEM_ID, src.INPUT_KEY, iv.REUSE_MODE
  FROM R_SYS_INPUT_VER iv
  JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = iv.SYS_VERSION_ID
  JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = v.SYSTEM_ID
  JOIN R_SYS_INPUT i ON i.INPUT_ID = iv.INPUT_ID
  JOIN R_SYS_INPUT src ON src.INPUT_ID = iv.SRC_INPUT_ID
 WHERE (v.STATE = 'DRAFT' OR v.VERSION_NO = (SELECT MAX(x.VERSION_NO) FROM R_SYS_VERSION x
         WHERE x.SYSTEM_ID = v.SYSTEM_ID AND x.STATE = 'PUBLISHED'))
"""


def current_links(conn: oracledb.Connection, where: str = "", **binds) -> list[LinkRef]:
    with conn.cursor() as cur:
        cur.execute(
            f"{_CURRENT_LINKS} {where} ORDER BY s.SYSTEM_CODE, v.VERSION_NO NULLS LAST,"
            " iv.SORT_ORDER, i.INPUT_KEY",
            binds,
        )
        return [LinkRef(*r) for r in cur.fetchall()]


def systems_linking_to(conn: oracledb.Connection, system_id: int) -> list[str]:
    """SYSTEM_CODEs of the other Systems that have any version with a link to `system_id`."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT DISTINCT s.SYSTEM_CODE FROM R_SYS_INPUT_VER iv"
            " JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = iv.SYS_VERSION_ID"
            " JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = v.SYSTEM_ID"
            " JOIN R_SYS_INPUT src ON src.INPUT_ID = iv.SRC_INPUT_ID"
            " WHERE src.SYSTEM_ID = :s AND v.SYSTEM_ID <> :s ORDER BY 1",
            s=system_id,
        )
        return [r[0] for r in cur.fetchall()]
