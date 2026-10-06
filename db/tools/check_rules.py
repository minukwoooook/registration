"""DB rule check: identifiers of 30 characters or fewer, no features newer than Oracle 19c.

Usage: python check_rules.py [DIR ...]   (default: db/migrations db/dev)
"""

import re
import sys
from pathlib import Path

from migrate import strip_comments

MAX_IDENT = 30

# Features added after 19c (the local XE is 21c, so these would pass there and fail in production).
_FORBIDDEN = {
    r"\bJSON\b": "JSON data type",
    r"\bSQL_MACRO\b": "SQL_MACRO",
    r"\bBLOCKCHAIN\b": "blockchain table",
    r"\bIMMUTABLE\b": "immutable table",
    r"\bEXCEPT\b": "EXCEPT set operator",
    r"\b(MINUS|INTERSECT)\s+ALL\b": "MINUS/INTERSECT ALL",
    r"\bBIT_(AND|OR|XOR)_AGG\b": "bitwise aggregate",
    r"\b(KURTOSIS|SKEWNESS)_(POP|SAMP)\b": "statistical aggregate",
    r"\bCHECKSUM\s*\(": "CHECKSUM aggregate",
}

_STRING = re.compile(r"'(?:[^']|'')*'")
_QUOTED_IDENT = re.compile(r'"([^"]*)"')
_WORD = re.compile(r"[A-Za-z_][A-Za-z0-9_$#]*")


def check_sql(sql: str) -> list[str]:
    code = _STRING.sub("''", strip_comments(sql))
    violations: list[str] = []
    for m in _QUOTED_IDENT.finditer(code):
        if len(m.group(1)) > MAX_IDENT:
            violations.append(f"identifier longer than {MAX_IDENT}: {m.group(1)}")
    unquoted = _QUOTED_IDENT.sub(" ", code)
    for m in _WORD.finditer(unquoted):
        if len(m.group(0)) > MAX_IDENT:
            violations.append(f"identifier longer than {MAX_IDENT}: {m.group(0)}")
    for pattern, label in _FORBIDDEN.items():
        if re.search(pattern, unquoted, re.IGNORECASE):
            violations.append(f"feature newer than 19c: {label}")
    return violations


PREFIX = "R_"

# Names of the objects a migration creates: tables, views, indexes, named constraints.
_DEFINED_NAME = re.compile(
    r"\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:UNIQUE\s+)?(?:TABLE|VIEW|INDEX)\s+(\w+)"
    r"|\bCONSTRAINT\s+(\w+)",
    re.IGNORECASE,
)


def check_prefix(sql: str) -> list[str]:
    """Objects created in the shared company schema start with R_ (ADR-0021)."""
    code = _STRING.sub("''", strip_comments(sql))
    return [
        f"object name without {PREFIX} prefix: {name}"
        for m in _DEFINED_NAME.finditer(code)
        if not (name := m.group(1) or m.group(2)).upper().startswith(PREFIX)
    ]


def main(dirs: list[str]) -> int:
    failed = False
    for d in dirs:
        prefixed = Path(d).name == "migrations"
        for path in sorted(Path(d).rglob("*.sql")):
            sql = path.read_text(encoding="utf-8")
            for v in check_sql(sql) + (check_prefix(sql) if prefixed else []):
                print(f"{path}: {v}")
                failed = True
    if not failed:
        print("DB rule check passed")
    return 1 if failed else 0


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    sys.exit(main(sys.argv[1:] or [str(root / "migrations"), str(root / "dev")]))
