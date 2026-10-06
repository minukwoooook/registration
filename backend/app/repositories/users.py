"""V_HR_USER (read-only external view, ADR-0003)."""

import oracledb

from app.models.systems import UserOut

MAX_RESULTS = 20


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def search(conn: oracledb.Connection, q: str) -> list[UserOut]:
    pattern = _escape_like(q)
    with conn.cursor() as cur:
        cur.execute(
            "SELECT USER_ID, USER_NAME, TEAM_CODE, TEAM_NAME FROM R_V_HR_USER"
            " WHERE UPPER(USER_ID) LIKE UPPER(:p) || '%' ESCAPE '\\'"
            "    OR UPPER(USER_NAME) LIKE '%' || UPPER(:p) || '%' ESCAPE '\\'"
            " ORDER BY USER_ID FETCH FIRST :n ROWS ONLY",
            p=pattern,
            n=MAX_RESULTS,
        )
        return [
            UserOut(user_id=r[0], name=r[1], team_code=r[2], team_name=r[3]) for r in cur.fetchall()
        ]


def names(conn: oracledb.Connection, user_ids: list[str]) -> dict[str, str]:
    """User ID -> name for the IDs found in V_HR_USER."""
    if not user_ids:
        return {}
    with conn.cursor() as cur:
        binds = {f"u{i}": u for i, u in enumerate(user_ids)}
        cur.execute(
            "SELECT USER_ID, USER_NAME FROM R_V_HR_USER"
            f" WHERE USER_ID IN ({', '.join(':' + k for k in binds)})",
            binds,
        )
        return dict(cur.fetchall())


def contacts(conn: oracledb.Connection, user_ids: list[str]) -> dict[str, tuple[str | None, str]]:
    """User ID -> (email, team code) for the IDs found in V_HR_USER."""
    if not user_ids:
        return {}
    with conn.cursor() as cur:
        binds = {f"u{i}": u for i, u in enumerate(user_ids)}
        cur.execute(
            "SELECT USER_ID, EMAIL, TEAM_CODE FROM R_V_HR_USER"
            f" WHERE USER_ID IN ({', '.join(':' + k for k in binds)})",
            binds,
        )
        return {r[0]: (r[1], r[2]) for r in cur.fetchall()}


def missing(conn: oracledb.Connection, user_ids: list[str]) -> list[str]:
    """The given IDs that are not in V_HR_USER, in the given order."""
    if not user_ids:
        return []
    with conn.cursor() as cur:
        binds = {f"u{i}": u for i, u in enumerate(user_ids)}
        cur.execute(
            "SELECT USER_ID FROM R_V_HR_USER"
            f" WHERE USER_ID IN ({', '.join(':' + k for k in binds)})",
            binds,
        )
        found = {r[0] for r in cur.fetchall()}
    return [u for u in user_ids if u not in found]
