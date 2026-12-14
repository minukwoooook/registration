"""The only path that runs admin-entered SQL (ADR-0005). This is a security boundary.

ADMIN Queries run as the service account, so every rule is enforced here:
- one SELECT/WITH statement, with no DML/DDL/PL-SQL keywords
- whitelisted binds only (:project_code, :revision, :item_name, :user_id, :in_<key>)
- a 5 s timeout and at most 1000 rows
- the result columns each purpose requires
Violations raise QueryRejected (422 QUERY_REJECTED). A timeout that closes the connection raises
QueryConnectionLost instead: the same 422, but callers cannot carry on from it.

Validation works on a masked copy of the SQL: comments are dropped and string literals and
quoted identifiers are blanked, so keywords and colons inside them never count. Anything after an
unclosed quote or comment would go unchecked, so that is rejected outright.
"""

import json
import logging
import re
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

import oracledb

from app.api.errors import ApiError
from app.compat import StrEnum

log = logging.getLogger(__name__)

TIMEOUT_MS = 5000
MAX_ROWS = 1000


class QueryPurpose(StrEnum):
    OPTION = "OPTION"
    SUBCAT_LIST = "SUBCAT_LIST"
    DEFAULT = "DEFAULT"
    ACTION = "ACTION"
    HEALTH = "HEALTH"


_REQUIRED_COLUMNS = {
    QueryPurpose.OPTION: ("VALUE", "LABEL"),
    QueryPurpose.SUBCAT_LIST: ("VALUE",),
    QueryPurpose.DEFAULT: ("VALUE",),
    QueryPurpose.ACTION: ("STATUS", "MESSAGE"),
    QueryPurpose.HEALTH: ("STATUS", "MESSAGE"),
}

# Call timeout exceeded (DPY-4024 thin, DPI-1067 thick), or the server-side cancel it triggers.
_TIMEOUT_CODES = {"DPY-4024", "DPI-1067", "ORA-03156", "ORA-01013"}


@dataclass
class QueryResult:
    columns: list[str]
    rows: list[list[Any]]
    truncated: bool


class QueryRejected(ApiError):
    def __init__(self, violations: list[tuple[str, str | None]]):
        super().__init__(
            422,
            "QUERY_REJECTED",
            "The query could not run",
            [{"reason": r, "detail": d} for r, d in violations],
        )


class QueryConnectionLost(ApiError):
    """A timeout after which the driver closed the connection, taking the transaction with it.
    Not a QueryRejected, so callers that turn a rejection into a FAIL or an empty value do not
    catch it and the request (or job) ends here."""

    def __init__(self, timeout_ms: int):
        super().__init__(
            422,
            "QUERY_REJECTED",
            "The query timed out and the DB connection was closed",
            [{"reason": "TIMEOUT", "detail": f"{timeout_ms} ms"}],
        )


_FORBIDDEN_KEYWORDS = (
    "INSERT", "UPDATE", "DELETE", "MERGE", "DROP", "CREATE", "ALTER", "TRUNCATE", "GRANT",
    "REVOKE", "BEGIN", "DECLARE", "EXECUTE", "EXEC", "CALL", "COMMIT", "ROLLBACK", "SAVEPOINT",
    "LOCK",
)  # fmt: skip
_IDENT = "A-Za-z0-9_$#"
_KEYWORD_RES = [
    (kw, re.compile(rf"(?<![{_IDENT}]){kw}(?![{_IDENT}])", re.IGNORECASE))
    for kw in _FORBIDDEN_KEYWORDS
]
_STARTS_WITH_QUERY = re.compile(r"^[\s(]*(SELECT|WITH)(?![A-Za-z0-9_$#])", re.IGNORECASE)
_BIND = re.compile(rf':(""|[{_IDENT}]+)')
_WHITELIST = re.compile(r"^(project_code|revision|item_name|user_id|in_[a-z0-9_]+)$")
_Q_PAIRS = {"[": "]", "{": "}", "(": ")", "<": ">"}


class _Unterminated(Exception):
    pass


def _is_ident(ch: str) -> bool:
    return ch.isalnum() or ch in "_$#"


def _is_q_quote(sql: str, i: int) -> bool:
    """True if the quote at i opens q'…' / nq'…' (q must start a token, optionally after n)."""
    if i < 1 or sql[i - 1] not in "qQ":
        return False
    before = i - 2
    if before < 0 or not _is_ident(sql[before]):
        return True
    return sql[before] in "nN" and (before - 1 < 0 or not _is_ident(sql[before - 1]))


def _mask(sql: str) -> str:
    out: list[str] = []
    i, n = 0, len(sql)
    while i < n:
        if sql.startswith("--", i):
            j = sql.find("\n", i)
            i = n if j < 0 else j
            out.append(" ")
        elif sql.startswith("/*", i):
            j = sql.find("*/", i + 2)
            if j < 0:
                raise _Unterminated
            i = j + 2
            out.append(" ")
        elif sql[i] == "'":
            if _is_q_quote(sql, i):
                if i + 1 >= n:
                    raise _Unterminated
                close = _Q_PAIRS.get(sql[i + 1], sql[i + 1]) + "'"
                j = sql.find(close, i + 2)
                if j < 0:
                    raise _Unterminated
                i = j + 2
            else:
                j = i + 1
                while True:
                    j = sql.find("'", j)
                    if j < 0:
                        raise _Unterminated
                    if sql.startswith("''", j):
                        j += 2
                        continue
                    break
                i = j + 1
            out.append("''")
        elif sql[i] == '"':
            j = sql.find('"', i + 1)
            if j < 0:
                raise _Unterminated
            i = j + 1
            out.append('""')
        else:
            out.append(sql[i])
            i += 1
    return "".join(out)


def _strip_trailing_semicolon(text: str) -> str:
    text = text.strip()
    return text[:-1].rstrip() if text.endswith(";") else text


def validate(sql: str, purpose: QueryPurpose) -> list[str]:
    """Check the rules that need no DB. Returns the binds used (lower case, first-use order)."""
    try:
        body = _strip_trailing_semicolon(_mask(sql))
    except _Unterminated:
        raise QueryRejected([("SQL_ERROR", "unterminated literal or comment")]) from None

    violations: list[tuple[str, str | None]] = []
    if not _STARTS_WITH_QUERY.match(body):
        violations.append(("NOT_SELECT", None))
    if ";" in body:
        violations.append(("MULTIPLE_STATEMENTS", None))
    for kw, pattern in _KEYWORD_RES:
        if pattern.search(body):
            violations.append(("FORBIDDEN_KEYWORD", kw))

    binds: list[str] = []
    for m in _BIND.finditer(body):
        name = m.group(1).lower()
        allowed = _WHITELIST.match(name) and not (
            purpose == QueryPurpose.HEALTH and name == "user_id"
        )
        if not allowed:
            violations.append(("BIND_NOT_ALLOWED", m.group(1)))
        elif name not in binds:
            binds.append(name)

    if violations:
        raise QueryRejected(violations)
    return binds


@dataclass
class SyncStatement:
    target: str  # as written, upper case: NAME or SCHEMA.NAME
    binds: list[str]


# SYNC writes, so the DML words are its point; everything else that changes state is still out.
_SYNC_FORBIDDEN_RES = [
    (kw, p) for kw, p in _KEYWORD_RES if kw not in ("INSERT", "UPDATE", "DELETE", "MERGE")
]
_SYNC_HEAD = re.compile(
    rf"^(?:INSERT\s+(?P<multi>ALL|FIRST)(?![{_IDENT}])|INSERT\s+INTO|UPDATE|MERGE\s+INTO|"
    rf"DELETE\s+FROM)(?![{_IDENT}])\s*",
    re.IGNORECASE,
)
_SYNC_TARGET = re.compile(rf"[A-Za-z][{_IDENT}]*(?:\.[A-Za-z][{_IDENT}]*)?")
_NOT_A_TARGET = {"SET", "VALUES", "WHERE", "USING", "ON", "SELECT"}


def _sync_target(body: str) -> tuple[str | None, tuple[str, str | None] | None]:
    """The write target of a masked statement, or the violation that stops reading it."""
    head = _SYNC_HEAD.match(body)
    if not head:
        return None, ("NOT_DML", None)
    if head.group("multi"):
        return None, ("MULTI_TABLE_INSERT", head.group("multi").upper())
    rest = body[head.end() :]
    if rest.startswith("("):
        return None, ("TARGET_NOT_TABLE", "subquery")
    m = _SYNC_TARGET.match(rest)
    if not m or m.group(0).upper() in _NOT_A_TARGET:
        return None, ("NOT_DML", None)
    target = m.group(0).upper()
    if rest[m.end() :].lstrip().startswith("@"):
        return None, ("TARGET_NOT_TABLE", target)
    return target, None


def validate_sync(sql: str) -> SyncStatement:
    """Check a Sync Query statement without the DB (spec.md → Sync Query → 문장 검사): one
    INSERT INTO / UPDATE / MERGE INTO / DELETE FROM on a named target, no `;` at all, and the
    Sync binds (no :user_id). The target still has to pass the DB dictionary check."""
    try:
        body = _mask(sql).strip()
    except _Unterminated:
        raise QueryRejected([("SQL_ERROR", "unterminated literal or comment")]) from None

    violations: list[tuple[str, str | None]] = []
    target, problem = _sync_target(body)
    if problem:
        violations.append(problem)
    if ";" in body:
        violations.append(("MULTIPLE_STATEMENTS", None))
    for kw, pattern in _SYNC_FORBIDDEN_RES:
        if pattern.search(body):
            violations.append(("FORBIDDEN_KEYWORD", kw))

    binds: list[str] = []
    for m in _BIND.finditer(body):
        name = m.group(1).lower()
        if not _WHITELIST.match(name) or name == "user_id":
            violations.append(("BIND_NOT_ALLOWED", m.group(1)))
        elif name not in binds:
            binds.append(name)

    if violations:
        raise QueryRejected(violations)
    assert target is not None
    return SyncStatement(target=target, binds=binds)


_MAX_SYNONYM_HOPS = 10


def resolve_sync_target(conn: oracledb.Connection, target: str) -> str:
    """Follow a Sync Query target (from validate_sync) through the DB dictionary, synonyms
    included, and return the final `OWNER.NAME`. It must be a TABLE; its owner and name are the
    ADMIN's responsibility (ADR-0036). Run it at save and again at every run: synonyms can change.
    Only objects the service account can see count, so an ungranted table is unresolved."""

    def reject(reason: str, final: str | None = None) -> QueryRejected:
        detail = target if final in (None, target) else f"{target} → {final}"
        return QueryRejected([(reason, detail)])

    with conn.cursor() as cur:
        cur.execute("SELECT SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA') FROM DUAL")
        (app_schema,) = cur.fetchone()
        owner, _, name = target.rpartition(".")
        candidates = [owner] if owner else [app_schema, "PUBLIC"]
        for _ in range(_MAX_SYNONYM_HOPS):
            for owner in candidates:
                # Another schema's synonym is in ALL_SYNONYMS but not in ALL_OBJECTS.
                cur.execute(
                    "SELECT TABLE_OWNER, TABLE_NAME, DB_LINK FROM ALL_SYNONYMS"
                    " WHERE OWNER = :o AND SYNONYM_NAME = :n",
                    {"o": owner, "n": name},
                )
                synonym = cur.fetchone()
                if synonym:
                    break
                cur.execute(
                    "SELECT OBJECT_TYPE FROM ALL_OBJECTS WHERE OWNER = :o AND OBJECT_NAME = :n"
                    " AND NAMESPACE = 1 AND SUBOBJECT_NAME IS NULL",
                    {"o": owner, "n": name},
                )
                obj = cur.fetchone()
                if obj:
                    break
            else:
                raise reject("TARGET_UNRESOLVED")
            if synonym:
                if synonym[2] is not None:
                    raise reject("TARGET_NOT_TABLE")
                candidates, name = [synonym[0]], synonym[1]
                continue
            final = f"{owner}.{name}"
            if obj[0] != "TABLE":
                raise reject("TARGET_NOT_TABLE", final)
            return final
    raise reject("TARGET_UNRESOLVED")


class SyncDbError(Exception):
    """A Sync statement the DB refused or that ran out of time. `code` is the ORA code (None for
    a driver error); after a timeout the connection may be closed (check is_healthy)."""

    def __init__(self, code: str | None, message: str, *, timeout: bool):
        super().__init__(message)
        self.code, self.message, self.timeout = code, message, timeout


def execute_sync(
    conn: oracledb.Connection, sql: str, binds: dict[str, Any], *, timeout_ms: int
) -> int:
    """Check one Sync statement again (static rules and target), then run it in the caller's
    transaction. Returns the affected row count. Only the binds the SQL uses are passed."""
    parsed = validate_sync(sql)
    resolve_sync_target(conn, parsed.target)
    conn.call_timeout = max(1, timeout_ms)
    try:
        with conn.cursor() as cur:
            cur.execute(sql, {name: binds.get(name) for name in parsed.binds})
            return cur.rowcount
    except oracledb.Error as e:
        (err,) = e.args
        timeout = err.full_code in _TIMEOUT_CODES or not conn.is_healthy()
        code = err.full_code if err.full_code.startswith("ORA-") else None
        # the driver appends "\nHelp: https://docs.oracle.com/…": keep the one-line ORA message
        message = err.message.split("\nHelp:")[0].strip()
        raise SyncDbError(None if timeout else code, message, timeout=timeout) from None
    finally:
        # see execute(): only a live connection may be touched
        if conn.is_healthy():
            conn.call_timeout = 0


def _json_value(v: Any) -> Any:
    if isinstance(v, datetime | date):
        return v.isoformat()
    if isinstance(v, oracledb.LOB):
        return v.read()
    return v


def execute(
    conn: oracledb.Connection,
    sql: str,
    purpose: QueryPurpose,
    binds: dict[str, Any],
    *,
    timeout_ms: int = TIMEOUT_MS,
) -> QueryResult:
    """Validate, then run on `conn` (the caller's transaction). `binds` may hold extra keys;
    only the binds the SQL uses are passed, and missing ones are NULL."""
    try:
        return _execute(conn, sql, purpose, binds, timeout_ms)
    except (QueryRejected, QueryConnectionLost) as e:
        # Many callers turn a rejection into an empty list or a FAIL, so the reason is kept here
        # (reasons and Oracle messages only, never the SQL: architecture.md → 로그).
        log.warning("%s query rejected: %s", purpose, json.dumps(e.fields, ensure_ascii=False))
        raise


def _execute(
    conn: oracledb.Connection,
    sql: str,
    purpose: QueryPurpose,
    binds: dict[str, Any],
    timeout_ms: int,
) -> QueryResult:
    used = validate(sql, purpose)
    params = {name: binds.get(name) for name in used}
    previous = conn.call_timeout
    conn.call_timeout = timeout_ms
    try:
        with conn.cursor() as cur:
            cur.execute(_strip_trailing_semicolon(sql), params)
            columns = [d[0].upper() for d in cur.description]
            missing = [c for c in _REQUIRED_COLUMNS[purpose] if c not in columns]
            if missing:
                raise QueryRejected([("MISSING_COLUMN", c) for c in missing])
            fetched = cur.fetchmany(MAX_ROWS + 1)
    except oracledb.Error as e:
        (err,) = e.args
        if not conn.is_healthy():
            # After a timeout the driver waits for the server to answer its break for the same
            # timeout; if the server is slower than that, the driver closes the connection
            # (DPY-4011).
            raise QueryConnectionLost(timeout_ms) from None
        if err.full_code in _TIMEOUT_CODES:
            raise QueryRejected([("TIMEOUT", f"{timeout_ms} ms")]) from None
        raise QueryRejected([("SQL_ERROR", err.message)]) from None
    finally:
        # Setting call_timeout on a closed thin connection crashes the process (oracledb 26.0.1
        # dereferences its transport, which the close set to None), so only a live one is reset.
        if conn.is_healthy():
            conn.call_timeout = previous
    rows = [[_json_value(v) for v in row] for row in fetched[:MAX_ROWS]]
    return QueryResult(columns=columns, rows=rows, truncated=len(fetched) > MAX_ROWS)
