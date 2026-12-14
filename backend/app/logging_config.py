"""Backend logging (architecture.md → 로그): stderr, plus one file per KST day under LOG_DIR.

Every record carries `request_id` (the request being served, or "-"); the request log
middleware (app.api.request_log) sets it and the auth adapter adds the user.
"""

import fcntl
import logging
import os
import re
import tarfile
import threading
import time
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
from typing import IO

from app.clock import KST

log = logging.getLogger(__name__)

KEEP_MONTHS = 3  # archives of the last three months stay; older months are removed
PREFIX = "registration"  # file names: <PREFIX>-YYYY-MM-DD.log, <PREFIX>-YYYY-MM.tar.gz
_DAILY = re.compile(rf"^{PREFIX}-(\d{{4}})-(\d{{2}})-\d{{2}}\.log$")
_ARCHIVE = re.compile(rf"^{PREFIX}-(\d{{4}})-(\d{{2}})\.tar\.gz$")
_LOCK = ".housekeeping.lock"
_USER_MAX = 64


@dataclass
class RequestInfo:
    """Mutable so the auth adapter can add the user from the thread pool: a ContextVar set there
    would not reach the middleware's context."""

    id: str
    user: str | None = None


request_info: ContextVar[RequestInfo | None] = ContextVar("request_info", default=None)


def set_user(user_id: str) -> None:
    info = request_info.get()
    if info is not None:
        info.user = user_id[:_USER_MAX]


def install_record_factory() -> None:
    """Give every record a `request_id`, whichever handler (or pytest's caplog) sees it."""
    base = logging.getLogRecordFactory()
    if getattr(base, "_adds_request_id", False):
        return

    def factory(*args, **kwargs) -> logging.LogRecord:
        record = base(*args, **kwargs)
        info = request_info.get()
        record.request_id = info.id if info else "-"
        return record

    factory._adds_request_id = True  # type: ignore[attr-defined]
    logging.setLogRecordFactory(factory)


def _kst(secs: float | None) -> time.struct_time:
    return datetime.fromtimestamp(secs if secs is not None else time.time(), KST).timetuple()


def _formatter() -> logging.Formatter:
    f = logging.Formatter(
        "%(asctime)s.%(msecs)03d %(levelname)s [%(request_id)s] %(name)s %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    f.converter = _kst  # type: ignore[method-assign]  # KST whatever the container's zone
    return f


def _month(year: str, month: str) -> int:
    return int(year) * 12 + int(month) - 1


def housekeep(log_dir: str, today: date) -> None:
    """Pack each past month's daily files into <PREFIX>-YYYY-MM.tar.gz and remove months older than
    KEEP_MONTHS. One process at a time (flock); safe to run again."""
    d = Path(log_dir)
    with open(d / _LOCK, "w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return  # another process is doing it
        this = today.year * 12 + today.month - 1
        past: dict[int, list[Path]] = {}
        for p in d.iterdir():
            daily = _DAILY.match(p.name)
            m = daily or _ARCHIVE.match(p.name)
            if not m:
                continue
            month = _month(m[1], m[2])
            if this - month > KEEP_MONTHS:
                p.unlink()
            elif daily and month < this:
                past.setdefault(month, []).append(p)
        for month, files in past.items():
            archive = d / f"{PREFIX}-{month // 12:04d}-{month % 12 + 1:02d}.tar.gz"
            # An archive already there was written whole (renamed into place): its daily files
            # were left by a run that stopped before removing them.
            if not archive.exists():
                tmp = archive.with_name(archive.name + ".tmp")
                with tarfile.open(tmp, "w:gz") as tar:
                    for f in sorted(files):
                        tar.add(f, arcname=f.name)
                os.replace(tmp, archive)
            for f in files:
                f.unlink()


def _housekeep_quietly(log_dir: str, today: date) -> None:
    try:
        housekeep(log_dir, today)
    except Exception:
        log.exception("log housekeeping failed")


class KstDailyFileHandler(logging.Handler):
    """Appends to LOG_DIR/<PREFIX>-YYYY-MM-DD.log, the KST date of each record. No renaming, so
    several processes may write to the same directory."""

    def __init__(self, log_dir: str, today: date | None = None) -> None:
        super().__init__()
        self.log_dir = log_dir
        self.housekeepers: list[threading.Thread] = []
        self._day: date | None = None
        self._stream: IO[str] | None = None
        os.makedirs(log_dir, exist_ok=True)
        # Fails here, at start, if the dir is not writable. `today`: tests fix the first day.
        self._open(today or datetime.now(KST).date())

    def _open(self, day: date) -> None:
        stream = open(Path(self.log_dir) / f"{PREFIX}-{day:%Y-%m-%d}.log", "a", encoding="utf-8")
        if self._stream is not None:
            self._stream.close()
        self._stream, self._day = stream, day
        t = threading.Thread(target=_housekeep_quietly, args=(self.log_dir, day), daemon=True)
        t.start()
        self.housekeepers = [*[h for h in self.housekeepers if h.is_alive()], t]

    def emit(self, record: logging.LogRecord) -> None:
        try:
            day = datetime.fromtimestamp(record.created, KST).date()
            # Only forward: a record handed over late at midnight stays in the new day's file
            # rather than recreating one the cleanup may already have packed.
            if self._day is None or day > self._day:
                self._open(day)
            assert self._stream is not None
            self._stream.write(self.format(record) + "\n")
            self._stream.flush()
        except Exception:
            self.handleError(record)

    def close(self) -> None:
        with self.lock:  # type: ignore[union-attr]
            if self._stream is not None:
                self._stream.close()
                self._stream = None
        super().close()


def configure_logging(log_dir: str = "") -> None:
    """Root logger at INFO to stderr, and to daily files when `log_dir` is set. Replaces the
    handlers an earlier call added, since create_app may run more than once."""
    install_record_factory()
    root = logging.getLogger()
    root.setLevel(logging.INFO)
    handlers: list[logging.Handler] = [logging.StreamHandler()]
    if log_dir:
        handlers.append(KstDailyFileHandler(log_dir))
    for h in [h for h in root.handlers if getattr(h, "_registry", False)]:
        root.removeHandler(h)
        h.close()
    formatter = _formatter()
    for h in handlers:
        h._registry = True  # type: ignore[attr-defined]
        h.setFormatter(formatter)
        root.addHandler(h)
