"""PROJECT_REVISION and REVISION_NAME_HIST. MTO_DATE is no longer read or written (ADR-0028)."""

from dataclasses import dataclass

import oracledb


@dataclass
class RevisionRow:
    # None only for a Revision not added yet, previewed by name (S5-E, ADR-0037); never written.
    id: int | None
    project_id: int
    name: str


def _row(r) -> RevisionRow:
    return RevisionRow(id=r[0], project_id=r[1], name=r[2])


def list_for(conn: oracledb.Connection, project_id: int) -> list[RevisionRow]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT REVISION_ID, PROJECT_ID, REVISION_NAME FROM R_PROJECT_REVISION"
            " WHERE PROJECT_ID = :p ORDER BY SORT_ORDER, REVISION_ID",
            p=project_id,
        )
        return [_row(r) for r in cur.fetchall()]


def list_all(conn: oracledb.Connection) -> list[RevisionRow]:
    """Every Revision, in each Project's order."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT REVISION_ID, PROJECT_ID, REVISION_NAME FROM R_PROJECT_REVISION"
            " ORDER BY PROJECT_ID, SORT_ORDER, REVISION_ID"
        )
        return [_row(r) for r in cur.fetchall()]


def get(conn: oracledb.Connection, revision_id: int) -> RevisionRow | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT REVISION_ID, PROJECT_ID, REVISION_NAME FROM R_PROJECT_REVISION"
            " WHERE REVISION_ID = :r",
            r=revision_id,
        )
        row = cur.fetchone()
    return _row(row) if row else None


def insert(conn: oracledb.Connection, project_id: int, name: str, user_id: str) -> int:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT NVL(MAX(SORT_ORDER), 0) + 1 FROM R_PROJECT_REVISION WHERE PROJECT_ID = :p",
            p=project_id,
        )
        (order,) = cur.fetchone()
        new_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_PROJECT_REVISION (PROJECT_ID, REVISION_NAME, SORT_ORDER,"
            " CREATED_BY, UPDATED_BY) VALUES (:p, :n, :o, :u, :u)"
            " RETURNING REVISION_ID INTO :new_id",
            p=project_id,
            n=name,
            o=order,
            u=user_id,
            new_id=new_id,
        )
        return new_id.getvalue()[0]


def update(conn: oracledb.Connection, r: RevisionRow, user_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_PROJECT_REVISION SET REVISION_NAME = :n, UPDATED_BY = :u,"
            " UPDATED_AT = SYSTIMESTAMP WHERE REVISION_ID = :r",
            n=r.name,
            u=user_id,
            r=r.id,
        )


def record_rename(conn: oracledb.Connection, revision_id: int, old: str, new: str, user: str):
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_REVISION_NAME_HIST (REVISION_ID, OLD_NAME, NEW_NAME, CHANGED_BY,"
            " CREATED_BY, UPDATED_BY) VALUES (:r, :o, :n, :u, :u, :u)",
            r=revision_id,
            o=old,
            n=new,
            u=user,
        )


def delete(conn: oracledb.Connection, revision_id: int) -> None:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_REVISION_NAME_HIST WHERE REVISION_ID = :r", r=revision_id)
        cur.execute("DELETE FROM R_NOTI_LOG WHERE REVISION_ID = :r", r=revision_id)
        cur.execute("DELETE FROM R_PROJECT_REVISION WHERE REVISION_ID = :r", r=revision_id)
