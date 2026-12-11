"""Reads for /api/v1/ext/*: the owner views, so the API and the views agree (ADR-0041)."""

from datetime import datetime
from typing import NamedTuple

import oracledb


class SummaryRow(NamedTuple):
    project_id: int
    project_code: str
    project_name: str
    plm_code: str | None
    project_status: str  # ONGOING/CLOSED; `status` is the Registration's
    revision: str | None
    project_revision_id: int | None
    status: str
    missing_count: int
    support_start: datetime | None
    support_end: datetime | None
    version_no: int
    updated_at: datetime


class ValueRow(NamedTuple):
    project_id: int
    revision: str | None
    section: str
    subcat_type: str | None
    item: str | None
    input_key: str
    seq: int
    text: str


def _filters(
    statuses: list[str] | None, project_id: int | None, revision: str | None, binds: dict
) -> str:
    where = ""
    if statuses is not None:
        names = [f":st{n}" for n in range(len(statuses))]
        binds.update({f"st{n}": s for n, s in enumerate(statuses)})
        where += f" AND STATUS IN ({', '.join(names)})"
    if project_id is not None:
        binds["p"] = project_id
        where += " AND PROJECT_ID = :p"
        if revision is None:
            where += " AND REVISION_NAME IS NULL"
        else:
            binds["r"] = revision
            where += " AND REVISION_NAME = :r"
    return where


def summaries(
    conn: oracledb.Connection,
    system_code: str,
    *,
    statuses: list[str] | None = None,
    updated_since: datetime | None = None,
    project_id: int | None = None,
    revision: str | None = None,
) -> list[SummaryRow]:
    """`statuses` None = every status; `project_id` given = that one Registration. A Project
    Code may repeat, so Registrations are told apart by PROJECT_ID (ADR-0044)."""
    binds: dict = {"c": system_code}
    where = _filters(statuses, project_id, revision, binds)
    if updated_since is not None:
        binds["since"] = updated_since
        where += " AND UPDATED_AT >= :since"
    with conn.cursor() as cur:
        if updated_since is not None:  # a DATE bind would drop the fraction of a second
            cur.setinputsizes(since=oracledb.DB_TYPE_TIMESTAMP)
        cur.execute(
            "SELECT PROJECT_ID, PROJECT_CODE, PROJECT_NAME, PLM_CODE, PROJECT_STATUS,"
            " REVISION_NAME, PROJECT_REVISION_ID, STATUS, MISSING_CNT,"
            " SUPPORT_START, SUPPORT_END_EFF, VERSION_NO, UPDATED_AT"
            " FROM R_V_REG_SUMMARY WHERE SYSTEM_CODE = :c" + where +
            " ORDER BY PROJECT_CODE, PROJECT_ID, REVISION_NAME NULLS FIRST",
            binds,
        )
        return [SummaryRow(*r) for r in cur.fetchall()]


def values(
    conn: oracledb.Connection,
    system_code: str,
    *,
    statuses: list[str] | None = None,
    project_id: int | None = None,
    revision: str | None = None,
) -> list[ValueRow]:
    """Values in the Registration's version, of Items in use (the view drops deleted ones);
    empty rows (no Input Key) are left out."""
    binds: dict = {"c": system_code}
    where = _filters(statuses, project_id, revision, binds)
    with conn.cursor() as cur:
        cur.execute(
            "SELECT PROJECT_ID, REVISION_NAME, SECTION_KEY, SUBCAT_TYPE, ITEM_NAME, INPUT_KEY,"
            " VALUE_SEQ, VALUE_TEXT"
            " FROM R_V_REG_VALUE"
            " WHERE SYSTEM_CODE = :c AND IN_VERSION_YN = 'Y' AND INPUT_KEY IS NOT NULL" + where +
            " ORDER BY PROJECT_ID, REVISION_NAME NULLS FIRST, SECTION_KEY,"
            " ITEM_NAME NULLS FIRST, INPUT_KEY, VALUE_SEQ",
            binds,
        )
        return [ValueRow(*r) for r in cur.fetchall()]


class ProjectRow(NamedTuple):
    project_id: int
    code: str
    name: str
    product_type: str | None
    product_type_name: str | None  # None when the code is not in PRODUCT_TYPE
    plm_code: str | None
    plm_name: str | None
    pra_date: datetime | None
    source: str
    status: str
    created_at: datetime
    updated_at: datetime


def projects(conn: oracledb.Connection) -> list[ProjectRow]:
    """Every Project (no owner view covers them, ADR-0041), by Project Code."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT p.PROJECT_ID, p.PROJECT_CODE, p.PROJECT_NAME, p.PRODUCT_TYPE_CODE, t.NAME,"
            " p.PLM_CODE, p.PLM_NAME, p.PRA_DATE, p.SOURCE, p.STATUS, p.CREATED_AT, p.UPDATED_AT"
            " FROM R_PROJECT p"
            " LEFT JOIN PRODUCT_TYPE t ON t.PRODUCT_TYPE_CODE = p.PRODUCT_TYPE_CODE"
            " ORDER BY p.PROJECT_CODE"
        )
        return [ProjectRow(*r) for r in cur.fetchall()]


def revisions(conn: oracledb.Connection) -> dict[int, list[tuple[int, str]]]:
    """(REVISION_ID, name) per Project, in the hub's order."""
    found: dict[int, list[tuple[int, str]]] = {}
    with conn.cursor() as cur:
        cur.execute(
            "SELECT PROJECT_ID, REVISION_ID, REVISION_NAME FROM R_PROJECT_REVISION"
            " ORDER BY PROJECT_ID, SORT_ORDER, REVISION_ID"
        )
        for project_id, revision_id, name in cur.fetchall():
            found.setdefault(project_id, []).append((revision_id, name))
    return found


class ProjectRegRow(NamedTuple):
    system_code: str
    system_name: str
    scope: str
    system_group: str | None
    revision: str | None
    project_revision_id: int | None
    status: str
    missing_count: int
    support_start: datetime | None
    support_end: datetime | None
    version_no: int
    updated_at: datetime


def project_registrations(
    conn: oracledb.Connection, project_id: int, statuses: list[str] | None
) -> list[ProjectRegRow]:
    """The Project's Registrations on every System, by System Code then Revision name.
    `statuses` None = every status."""
    binds: dict = {"p": project_id}
    where = ""
    if statuses is not None:
        names = [f":st{n}" for n in range(len(statuses))]
        binds.update({f"st{n}": st for n, st in enumerate(statuses)})
        where = f" AND v.STATUS IN ({', '.join(names)})"
    with conn.cursor() as cur:
        cur.execute(
            "SELECT v.SYSTEM_CODE, s.SYSTEM_NAME, s.SCOPE, v.SYSTEM_GROUP, v.REVISION_NAME,"
            " v.PROJECT_REVISION_ID, v.STATUS, v.MISSING_CNT, v.SUPPORT_START, v.SUPPORT_END_EFF,"
            " v.VERSION_NO, v.UPDATED_AT"
            " FROM R_V_REG_SUMMARY v JOIN R_SYS_SYSTEM s ON s.SYSTEM_CODE = v.SYSTEM_CODE"
            " WHERE v.PROJECT_ID = :p" + where +
            " ORDER BY v.SYSTEM_CODE, v.REVISION_NAME NULLS FIRST",
            binds,
        )
        return [ProjectRegRow(*r) for r in cur.fetchall()]
