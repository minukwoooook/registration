"""Health Check rules (spec.md → 시스템 현황 (Health Check) 페이지): judging a check query's
result, the consecutive FAIL count, and the heatmap cell state. Pure functions."""

from typing import Any

_SEVERITY = {"OK": 0, "WARN": 1, "FAIL": 2}

# Heatmap cell priority, highest first.
PRIORITY = ("ERROR", "WARNING", "INCOMPLETE", "OK", "DONE", "DEACTIVATED")

MAIL_AT_STREAK = 2


def query_failed(detail: str) -> tuple[str, str]:
    return "FAIL", f"Check query failed: {detail}"


def judge(columns: list[str], rows: list[list[Any]]) -> tuple[str, str]:
    """(OK | WARN | FAIL, message). No rows is OK; many rows take the worst status and join the
    messages of the rows with it."""
    if not rows:
        return "OK", "No issues"
    s, m = columns.index("STATUS"), columns.index("MESSAGE")
    found = [(str(r[s] or "").upper(), "" if r[m] is None else str(r[m])) for r in rows]
    for status, _ in found:
        if status not in _SEVERITY:
            return query_failed(f"Unknown STATUS {status}")
    top = max((status for status, _ in found), key=_SEVERITY.__getitem__)
    return top, " / ".join(msg for status, msg in found if status == top and msg)


def next_streak(previous: int, status: str) -> int:
    """Consecutive FAILs after this result; OK or WARN resets it."""
    return previous + 1 if status == "FAIL" else 0


def should_mail(streak: int) -> bool:
    """Owners are mailed only when the count reaches exactly 2."""
    return streak == MAIL_AT_STREAK


def cell_state(reg_status: str, checked: bool, health: str | None) -> str:
    """A Registration's heatmap state. `checked`: its System has a query in use; `health`: the
    latest result (None before the first check, shown as OK)."""
    if reg_status != "IN_PROGRESS":
        return reg_status
    if checked and health == "FAIL":
        return "ERROR"
    if checked and health == "WARN":
        return "WARNING"
    return "OK"


def worst(states: list[str]) -> str:
    return min(states, key=PRIORITY.index)
