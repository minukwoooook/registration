"""PROJECT and what hangs off it: attributes, Related Teams, Team Aliases, code history."""

from dataclasses import dataclass
from datetime import date

import oracledb

from app.models.projects import AliasItem, ProjectAttrValue, ProjectIn

_ESCAPE = str.maketrans({"\\": "\\\\", "%": "\\%", "_": "\\_"})
MAX_RESULTS = 20


@dataclass
class ProjectRow:
    id: int
    code: str
    name: str
    product_type: str | None
    plm_code: str | None
    plm_name: str | None
    pra_date: date | None  # the default support end (ADR-0028)
    source: str
    status: str
    created_by: str | None = None


_COLS = (
    "PROJECT_ID, PROJECT_CODE, PROJECT_NAME, PRODUCT_TYPE_CODE, PLM_CODE, PLM_NAME,"
    " PRA_DATE, SOURCE, STATUS, CREATED_BY"
)


def _row(r) -> ProjectRow:
    pra = r[6]
    return ProjectRow(*r[:6], pra.date() if pra else None, *r[7:])


def get(conn: oracledb.Connection, project_id: int) -> ProjectRow | None:
    with conn.cursor() as cur:
        cur.execute(f"SELECT {_COLS} FROM R_PROJECT WHERE PROJECT_ID = :id", id=project_id)
        row = cur.fetchone()
    return _row(row) if row else None


def ids_by_code(conn: oracledb.Connection, code: str) -> list[int]:
    """Projects with this code, ignoring case and outer spaces: some products share one
    (ADR-0044)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT PROJECT_ID FROM R_PROJECT WHERE UPPER(TRIM(PROJECT_CODE)) = UPPER(TRIM(:c))"
            " ORDER BY PROJECT_ID",
            c=code,
        )
        return [r[0] for r in cur.fetchall()]


def id_by_code_and_name(conn: oracledb.Connection, code: str, name: str) -> int | None:
    """The one Project with this code and NickName, both ignoring case and outer spaces
    (the unique index R_UX_PROJECT_CODE_NAME)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT PROJECT_ID FROM R_PROJECT"
            " WHERE UPPER(TRIM(PROJECT_CODE)) = UPPER(TRIM(:c))"
            " AND UPPER(TRIM(PROJECT_NAME)) = UPPER(TRIM(:n))",
            c=code,
            n=name,
        )
        row = cur.fetchone()
    return row[0] if row else None


def ids_by_plm_code(conn: oracledb.Connection, plm_code: str) -> list[int]:
    """Several Projects may share a PLM code (ADR-0048)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT PROJECT_ID FROM R_PROJECT WHERE PLM_CODE = :p ORDER BY PROJECT_ID", p=plm_code
        )
        return [r[0] for r in cur.fetchall()]


def ids_by_plm_name(conn: oracledb.Connection, plm_name: str) -> list[int]:
    """Projects (LOCAL and closed too) with this PLM name, ignoring case and outer spaces."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT PROJECT_ID FROM R_PROJECT WHERE UPPER(TRIM(PLM_NAME)) = UPPER(TRIM(:n))",
            n=plm_name,
        )
        return [r[0] for r in cur.fetchall()]


def insert(conn: oracledb.Connection, p: ProjectIn, user_id: str) -> int:
    with conn.cursor() as cur:
        new_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_PROJECT (PROJECT_CODE, PROJECT_NAME, PRODUCT_TYPE_CODE, PLM_CODE,"
            " PLM_NAME, PRA_DATE, SOURCE, CREATED_BY, UPDATED_BY)"
            " VALUES (:code, :name, :pt, :pc, :pn, :pra, :src, :u, :u)"
            " RETURNING PROJECT_ID INTO :new_id",
            code=p.code,
            name=p.name,
            pt=p.product_type,
            pc=p.plm_code,
            pn=p.plm_name,
            pra=p.pra_date,
            src=p.source,
            u=user_id,
            new_id=new_id,
        )
        return new_id.getvalue()[0]


def update(conn: oracledb.Connection, p: ProjectRow, user_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_PROJECT SET PROJECT_CODE = :code, PROJECT_NAME = :name,"
            " PRODUCT_TYPE_CODE = :pt, PLM_CODE = :pc, PLM_NAME = :pn,"
            " PRA_DATE = :pra,"
            " SOURCE = :src, STATUS = :st, UPDATED_BY = :u, UPDATED_AT = SYSTIMESTAMP"
            " WHERE PROJECT_ID = :id",
            code=p.code,
            name=p.name,
            pt=p.product_type,
            pc=p.plm_code,
            pn=p.plm_name,
            pra=p.pra_date,
            src=p.source,
            st=p.status,
            u=user_id,
            id=p.id,
        )


def record_code_change(
    conn: oracledb.Connection, project_id: int, old: str, new: str, user_id: str
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_PROJECT_CODE_HIST (PROJECT_ID, OLD_CODE, NEW_CODE, CHANGED_BY,"
            " CREATED_BY, UPDATED_BY) VALUES (:p, :o, :n, :u, :u, :u)",
            p=project_id,
            o=old,
            n=new,
            u=user_id,
        )


def delete(conn: oracledb.Connection, project_id: int) -> None:
    per_revision = (
        "REVISION_ID IN (SELECT REVISION_ID FROM R_PROJECT_REVISION WHERE PROJECT_ID = :id)"
    )
    with conn.cursor() as cur:
        for sql in (
            f"DELETE FROM R_REVISION_NAME_HIST WHERE {per_revision}",
            "DELETE FROM R_NOTI_LOG WHERE PROJECT_ID = :id",
            "DELETE FROM R_PROJECT_REVISION WHERE PROJECT_ID = :id",
            "DELETE FROM R_PROJECT_ATTR WHERE PROJECT_ID = :id",
            "DELETE FROM R_PROJECT_TEAM WHERE PROJECT_ID = :id",
            "DELETE FROM R_PROJECT_ALIAS WHERE PROJECT_ID = :id",
            "DELETE FROM R_PROJECT_CODE_HIST WHERE PROJECT_ID = :id",
            "DELETE FROM R_PROJECT WHERE PROJECT_ID = :id",
        ):
            cur.execute(sql, id=project_id)


# --- extension attributes --------------------------------------------------------------------


def attrs(conn: oracledb.Connection, project_id: int) -> list[ProjectAttrValue]:
    """Every attribute in use, with this Project's value (or None)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT d.ATTR_KEY, d.LABEL, a.ATTR_VALUE FROM R_PROJECT_ATTR_DEF d"
            " LEFT JOIN R_PROJECT_ATTR a ON a.ATTR_KEY = d.ATTR_KEY AND a.PROJECT_ID = :p"
            " WHERE d.USE_YN = 'Y' ORDER BY d.SORT_ORDER, d.ATTR_KEY",
            p=project_id,
        )
        return [ProjectAttrValue(key=r[0], label=r[1], value=r[2]) for r in cur.fetchall()]


def set_attrs(
    conn: oracledb.Connection, project_id: int, values: dict[str, str | None], user_id: str
) -> None:
    with conn.cursor() as cur:
        for key, value in values.items():
            cur.execute(
                "DELETE FROM R_PROJECT_ATTR WHERE PROJECT_ID = :p AND ATTR_KEY = :k",
                p=project_id,
                k=key,
            )
            if value is not None:
                cur.execute(
                    "INSERT INTO R_PROJECT_ATTR (PROJECT_ID, ATTR_KEY, ATTR_VALUE, CREATED_BY,"
                    " UPDATED_BY) VALUES (:p, :k, :v, :u, :u)",
                    p=project_id,
                    k=key,
                    v=value,
                    u=user_id,
                )


# --- Related Teams and Team Aliases ----------------------------------------------------------


def teams(conn: oracledb.Connection, project_id: int) -> list[str]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT TEAM_CODE FROM R_PROJECT_TEAM WHERE PROJECT_ID = :p ORDER BY TEAM_CODE",
            p=project_id,
        )
        return [r[0] for r in cur.fetchall()]


def set_teams(
    conn: oracledb.Connection, project_id: int, team_codes: list[str], user_id: str
) -> None:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_PROJECT_TEAM WHERE PROJECT_ID = :p", p=project_id)
        cur.executemany(
            "INSERT INTO R_PROJECT_TEAM (PROJECT_ID, TEAM_CODE, CREATED_BY, UPDATED_BY)"
            " VALUES (:p, :t, :u, :u)",
            [{"p": project_id, "t": t, "u": user_id} for t in dict.fromkeys(team_codes)],
        )


def aliases(conn: oracledb.Connection, project_id: int) -> list[AliasItem]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT TEAM_CODE, ALIAS_NAME FROM R_PROJECT_ALIAS WHERE PROJECT_ID = :p"
            " ORDER BY TEAM_CODE",
            p=project_id,
        )
        return [AliasItem(team_code=r[0], alias=r[1]) for r in cur.fetchall()]


def all_teams(conn: oracledb.Connection) -> dict[int, set[str]]:
    """Project id -> its Related Teams, for every Project."""
    out: dict[int, set[str]] = {}
    with conn.cursor() as cur:
        cur.execute("SELECT PROJECT_ID, TEAM_CODE FROM R_PROJECT_TEAM")
        for pid, team in cur.fetchall():
            out.setdefault(pid, set()).add(team)
    return out


def all_aliases(conn: oracledb.Connection) -> dict[int, dict[str, str]]:
    """Project id -> team code -> Team Alias, for every Project."""
    out: dict[int, dict[str, str]] = {}
    with conn.cursor() as cur:
        cur.execute("SELECT PROJECT_ID, TEAM_CODE, ALIAS_NAME FROM R_PROJECT_ALIAS")
        for pid, team, alias in cur.fetchall():
            out.setdefault(pid, {})[team] = alias
    return out


def set_aliases(
    conn: oracledb.Connection, project_id: int, items: list[AliasItem], user_id: str
) -> None:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_PROJECT_ALIAS WHERE PROJECT_ID = :p", p=project_id)
        cur.executemany(
            "INSERT INTO R_PROJECT_ALIAS (PROJECT_ID, TEAM_CODE, ALIAS_NAME, CREATED_BY,"
            " UPDATED_BY) VALUES (:p, :t, :a, :u, :u)",
            [{"p": project_id, "t": a.team_code, "a": a.alias, "u": user_id} for a in items],
        )


def list_all(conn: oracledb.Connection) -> list[ProjectRow]:
    with conn.cursor() as cur:
        cur.execute(f"SELECT {_COLS} FROM R_PROJECT ORDER BY PROJECT_CODE")
        return [_row(r) for r in cur.fetchall()]


# --- automatic close (ADR-0049) ---------------------------------------------------------------

# Ongoing, not reopened by a person, with a PRA Date and no Registration still running.
_CLOSABLE = (
    "p.STATUS = 'ONGOING' AND p.AUTO_CLOSE_YN = 'Y' AND p.PRA_DATE IS NOT NULL"
    " AND NOT EXISTS (SELECT 1 FROM R_REGISTRATION r WHERE r.PROJECT_ID = p.PROJECT_ID"
    " AND r.STATUS NOT IN ('DONE', 'DEACTIVATED'))"
)


def close_candidates(conn: oracledb.Connection) -> list[tuple[int, date]]:
    """(id, PRA Date) of the Projects the date alone may still keep open."""
    with conn.cursor() as cur:
        cur.execute(
            f"SELECT p.PROJECT_ID, p.PRA_DATE FROM R_PROJECT p WHERE {_CLOSABLE}"
            " ORDER BY p.PROJECT_ID"
        )
        return [(r[0], r[1].date()) for r in cur.fetchall()]


def close_automatically(conn: oracledb.Connection, project_id: int) -> bool:
    """Close it if it still qualifies: a reopen or a new Registration since the read wins."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_PROJECT p SET STATUS = 'CLOSED', UPDATED_BY = 'SYSTEM',"
            f" UPDATED_AT = SYSTIMESTAMP WHERE p.PROJECT_ID = :id AND {_CLOSABLE}",
            id=project_id,
        )
        return cur.rowcount == 1


def mark_reopened(conn: oracledb.Connection, project_id: int) -> None:
    """A person reopened it: the batch leaves it alone from now on."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_PROJECT SET AUTO_CLOSE_YN = 'N' WHERE PROJECT_ID = :id", id=project_id
        )


# --- search ----------------------------------------------------------------------------------


def search(
    conn: oracledb.Connection, q: str, viewer_team: str | None, registered: bool = False
) -> list[tuple]:
    """(id, code, name, display name, product type, status) matching code, name or any alias
    (an empty `q` matches all); `registered` keeps only Projects with a Registration of any
    System."""
    pattern = "%" + q.upper().translate(_ESCAPE) + "%"
    only_registered = (
        " AND EXISTS (SELECT 1 FROM R_REGISTRATION g WHERE g.PROJECT_ID = p.PROJECT_ID)"
        if registered
        else ""
    )
    with conn.cursor() as cur:
        cur.execute(
            "SELECT p.PROJECT_ID, p.PROJECT_CODE, p.PROJECT_NAME,"
            " NVL((SELECT a.ALIAS_NAME FROM R_PROJECT_ALIAS a"
            "       WHERE a.PROJECT_ID = p.PROJECT_ID AND a.TEAM_CODE = :team), p.PROJECT_NAME),"
            " p.PRODUCT_TYPE_CODE, p.STATUS"
            " FROM R_PROJECT p"
            " WHERE (UPPER(p.PROJECT_CODE) LIKE :pat ESCAPE '\\'"
            "    OR UPPER(p.PROJECT_NAME) LIKE :pat ESCAPE '\\'"
            "    OR EXISTS (SELECT 1 FROM R_PROJECT_ALIAS a WHERE a.PROJECT_ID = p.PROJECT_ID"
            "                AND UPPER(a.ALIAS_NAME) LIKE :pat ESCAPE '\\'))"
            + only_registered
            + " ORDER BY p.PROJECT_CODE FETCH FIRST :n ROWS ONLY",
            team=viewer_team,
            pat=pattern,
            n=MAX_RESULTS,
        )
        return cur.fetchall()
