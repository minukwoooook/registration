"""Reads for /api/v1/ext/*: the owner views, so the API and the views agree (ADR-0041)."""

from datetime import datetime
from typing import NamedTuple

import oracledb


class SummaryRow(NamedTuple):
    project_code: str
    project_name: str
    revision: str | None
    status: str
    missing_count: int
    support_start: datetime | None
    support_end: datetime | None
    version_no: int
    updated_at: datetime


class ValueRow(NamedTuple):
    project_code: str
    revision: str | None
    section: str
    subcat_type: str | None
    item: str | None
    input_key: str
    seq: int
    text: str


def _filters(
    statuses: list[str] | None, project_code: str | None, revision: str | None, binds: dict
) -> str:
    where = ""
    if statuses is not None:
        names = [f":st{n}" for n in range(len(statuses))]
        binds.update({f"st{n}": s for n, s in enumerate(statuses)})
        where += f" AND STATUS IN ({', '.join(names)})"
    if project_code is not None:
        binds["p"] = project_code
        where += " AND PROJECT_CODE = :p"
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
    project_code: str | None = None,
    revision: str | None = None,
) -> list[SummaryRow]:
    """`statuses` None = every status; `project_code` given = that one Registration."""
    binds: dict = {"c": system_code}
    where = _filters(statuses, project_code, revision, binds)
    if updated_since is not None:
        binds["since"] = updated_since
        where += " AND UPDATED_AT >= :since"
    with conn.cursor() as cur:
        if updated_since is not None:  # a DATE bind would drop the fraction of a second
            cur.setinputsizes(since=oracledb.DB_TYPE_TIMESTAMP)
        cur.execute(
            "SELECT PROJECT_CODE, PROJECT_NAME, REVISION_NAME, STATUS, MISSING_CNT,"
            " SUPPORT_START, SUPPORT_END_EFF, VERSION_NO, UPDATED_AT"
            " FROM R_V_REG_SUMMARY WHERE SYSTEM_CODE = :c" + where +
            " ORDER BY PROJECT_CODE, REVISION_NAME NULLS FIRST",
            binds,
        )
        return [SummaryRow(*r) for r in cur.fetchall()]


def values(
    conn: oracledb.Connection,
    system_code: str,
    *,
    statuses: list[str] | None = None,
    project_code: str | None = None,
    revision: str | None = None,
) -> list[ValueRow]:
    """Values in the Registration's version, of Items in use (the view drops deleted ones);
    empty rows (no Input Key) are left out."""
    binds: dict = {"c": system_code}
    where = _filters(statuses, project_code, revision, binds)
    with conn.cursor() as cur:
        cur.execute(
            "SELECT PROJECT_CODE, REVISION_NAME, SECTION_KEY, SUBCAT_TYPE, ITEM_NAME, INPUT_KEY,"
            " VALUE_SEQ, VALUE_TEXT"
            " FROM R_V_REG_VALUE"
            " WHERE SYSTEM_CODE = :c AND IN_VERSION_YN = 'Y' AND INPUT_KEY IS NOT NULL" + where +
            " ORDER BY PROJECT_CODE, REVISION_NAME NULLS FIRST, SECTION_KEY,"
            " ITEM_NAME NULLS FIRST, INPUT_KEY, VALUE_SEQ",
            binds,
        )
        return [ValueRow(*r) for r in cur.fetchall()]
