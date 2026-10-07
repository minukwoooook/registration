"""Migration applier (D2).

  python migrate.py apply [--dev]   pending migrations (+ pending db/dev stubs and seed)
  python migrate.py reset --dev     drop every object in the schema, then apply
  python migrate.py reset --dev --snapshot   same, then load db/dev/snapshot/snapshot.sql

Connection comes from DB_DSN, DB_USER, DB_PASSWORD. Applied migrations are recorded in
SCHEMA_VERSION (VERSION = the `V00N` file prefix); applied db/dev scripts in DEV_SCRIPT_LOG,
which exists only locally.

SQL files are split into statements: plain statements end with `;`, PL/SQL blocks
(BEGIN/DECLARE/CREATE PROCEDURE|FUNCTION|PACKAGE|TRIGGER|TYPE) end with a line holding only `/`.
"""

import argparse
import os
import re
import sys
from pathlib import Path

_PLSQL_START = re.compile(
    r"^(BEGIN|DECLARE|CREATE\s+(OR\s+REPLACE\s+)?((NON)?EDITIONABLE\s+)?"
    r"(PROCEDURE|FUNCTION|PACKAGE|TRIGGER|TYPE)\b)",
    re.IGNORECASE,
)


def _string_end(text: str, start: int) -> int:
    """Index just past the string literal that opens at `start` ('' is an escaped quote)."""
    i = start + 1
    while i < len(text):
        if text[i] == "'":
            if text.startswith("''", i):
                i += 2
                continue
            return i + 1
        i += 1
    return len(text)


def strip_comments(sql: str) -> str:
    """Remove `--` and `/* */` comments outside string literals; newlines are kept."""
    out: list[str] = []
    i, n = 0, len(sql)
    while i < n:
        if sql[i] == "'":
            j = _string_end(sql, i)
            out.append(sql[i:j])
            i = j
        elif sql.startswith("--", i):
            j = sql.find("\n", i)
            i = n if j < 0 else j
        elif sql.startswith("/*", i):
            j = sql.find("*/", i + 2)
            j = n if j < 0 else j + 2
            out.append("\n" * sql.count("\n", i, j) or " ")
            i = j
        else:
            out.append(sql[i])
            i += 1
    return "".join(out)


def split_statements(sql: str) -> list[str]:
    text = strip_comments(sql)
    stmts: list[str] = []
    buf: list[str] = []

    def flush() -> None:
        stmt = "".join(buf).strip()
        buf.clear()
        if stmt:
            stmts.append(stmt)

    i, n = 0, len(text)
    line_start = True
    while i < n:
        if line_start:
            eol = text.find("\n", i)
            eol = n if eol < 0 else eol
            if text[i:eol].strip() == "/":
                flush()
                i = eol + 1
                continue
        c = text[i]
        if c == "'":
            j = _string_end(text, i)
            buf.append(text[i:j])
            i = j
            line_start = False
            continue
        if c == ";" and not _PLSQL_START.match("".join(buf).lstrip()):
            flush()
        else:
            buf.append(c)
        line_start = c == "\n"
        i += 1
    flush()
    return stmts


_DROP_ORDER = ["VIEW", "TABLE", "SEQUENCE", "PROCEDURE", "FUNCTION", "PACKAGE", "TYPE", "SYNONYM"]
_DROP_SUFFIX = {"TABLE": " CASCADE CONSTRAINTS PURGE", "TYPE": " FORCE"}


def _table_exists(cur, name: str) -> bool:
    cur.execute("SELECT COUNT(*) FROM USER_TABLES WHERE TABLE_NAME = :n", n=name)
    return cur.fetchone()[0] > 0


def _run_file(cur, path: Path) -> None:
    for stmt in split_statements(path.read_text(encoding="utf-8")):
        try:
            cur.execute(stmt)
        except Exception as e:
            raise RuntimeError(f"{path.name}: {e}\n--- statement ---\n{stmt}") from e


def _pending_migrations(cur, root: Path) -> list[tuple[str, Path]]:
    applied: set[str] = set()
    if _table_exists(cur, "R_SCHEMA_VERSION"):
        cur.execute("SELECT VERSION FROM R_SCHEMA_VERSION")
        applied = {r[0] for r in cur.fetchall()}
    files = sorted((root / "migrations").glob("V*__*.sql"))
    return [(f.name.split("__")[0], f) for f in files if f.name.split("__")[0] not in applied]


def _pending_dev_scripts(cur, root: Path) -> list[tuple[str, Path]]:
    if not _table_exists(cur, "DEV_SCRIPT_LOG"):
        cur.execute(
            "CREATE TABLE DEV_SCRIPT_LOG (SCRIPT VARCHAR2(200) NOT NULL,"
            " APPLIED_AT TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,"
            " CONSTRAINT PK_DEV_SCRIPT_LOG PRIMARY KEY (SCRIPT))"
        )
    cur.execute("SELECT SCRIPT FROM DEV_SCRIPT_LOG")
    applied = {r[0] for r in cur.fetchall()}
    scripts = []
    for sub in ("stub", "seed"):
        for f in sorted((root / "dev" / sub).glob("*.sql")):
            name = f"{sub}/{f.name}"
            if name not in applied:
                scripts.append((name, f))
    return scripts


def apply(conn, root: Path, dev: bool) -> list[str]:
    """Apply pending migrations, then (dev) pending db/dev stubs and seed. Returns what ran."""
    done: list[str] = []
    with conn.cursor() as cur:
        for version, path in _pending_migrations(cur, root):
            _run_file(cur, path)
            cur.execute("INSERT INTO R_SCHEMA_VERSION (VERSION) VALUES (:v)", v=version)
            conn.commit()
            done.append(version)
        if dev:
            for name, path in _pending_dev_scripts(cur, root):
                _run_file(cur, path)
                cur.execute("INSERT INTO DEV_SCRIPT_LOG (SCRIPT) VALUES (:s)", s=name)
                conn.commit()
                done.append(name)
    return done


def drop_all(conn) -> None:
    """Drop every object owned by the connected schema."""
    with conn.cursor() as cur:
        for obj_type in _DROP_ORDER:
            cur.execute(
                "SELECT OBJECT_NAME FROM USER_OBJECTS WHERE OBJECT_TYPE = :t AND GENERATED = 'N'",
                t=obj_type,
            )
            for (name,) in cur.fetchall():
                cur.execute(f'DROP {obj_type} "{name}"{_DROP_SUFFIX.get(obj_type, "")}')


def load_snapshot(conn, root: Path) -> None:
    """Load db/dev/snapshot/snapshot.sql (not part of the automatic seed)."""
    with conn.cursor() as cur:
        _run_file(cur, root / "dev" / "snapshot" / "snapshot.sql")
    conn.commit()


def reset(conn, root: Path, dev: bool, snapshot: bool = False) -> list[str]:
    drop_all(conn)
    done = apply(conn, root, dev)
    if snapshot:
        load_snapshot(conn, root)
        done.append("snapshot/snapshot.sql")
    return done


def main(argv: list[str]) -> int:
    import oracledb

    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("command", choices=["apply", "reset"])
    parser.add_argument("--dev", action="store_true", help="also apply db/dev stubs and seed")
    parser.add_argument("--snapshot", action="store_true", help="reset only: load the snapshot too")
    args = parser.parse_args(argv)
    if args.command == "reset" and not args.dev:
        parser.error("reset is local-only; pass --dev")
    if args.snapshot and args.command != "reset":
        parser.error("--snapshot goes with reset")

    root = Path(__file__).resolve().parents[1]
    conn = oracledb.connect(
        dsn=os.environ["DB_DSN"], user=os.environ["DB_USER"], password=os.environ["DB_PASSWORD"]
    )
    try:
        if args.command == "reset":
            done = reset(conn, root, args.dev, args.snapshot)
        else:
            done = apply(conn, root, args.dev)
    finally:
        conn.close()
    print("applied: " + (", ".join(done) if done else "nothing"))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
