"""The only source of "now" and "today" in the backend (KST).

DONE and D-N logic depend on the date, so tests (and later the local dev clock, D7) can fix it.
"""

from datetime import date, datetime, timedelta, timezone

__all__ = ["KST", "UTC", "now", "set_fixed", "today"]

UTC = timezone.utc  # datetime.UTC is 3.11+ (ADR-0023)
KST = timezone(timedelta(hours=9), "KST")

_fixed: date | None = None


def now() -> datetime:
    return datetime.now(KST)


def today(at: datetime | None = None) -> date:
    if _fixed is not None:
        return _fixed
    return (at or now()).astimezone(KST).date()


def set_fixed(d: date | None) -> None:
    global _fixed
    _fixed = d
