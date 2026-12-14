"""Log files under LOG_DIR (architecture.md → 로그): one file per KST day, last months' files
packed per month, anything older than three months removed."""

import logging
import tarfile
from datetime import date, datetime, timedelta, timezone

import pytest

from app.logging_config import KstDailyFileHandler, configure_logging, housekeep


def _record(msg: str, *utc: int) -> logging.LogRecord:
    record = logging.LogRecord("app.test", logging.INFO, __file__, 1, msg, None, None)
    record.created = datetime(*utc, tzinfo=timezone.utc).timestamp()
    record.msecs = 0
    return record


@pytest.fixture
def root_handlers():
    """configure_logging changes the root logger; put it back afterwards."""
    root = logging.getLogger()
    before, level = list(root.handlers), root.level
    yield
    for h in root.handlers:
        if h not in before:
            h.close()
    root.handlers[:] = before
    root.setLevel(level)


def _join(handler: KstDailyFileHandler) -> None:
    for t in handler.housekeepers:
        t.join(5)


def test_each_line_goes_to_the_file_of_its_kst_date(tmp_path):
    handler = KstDailyFileHandler(str(tmp_path), today=date(2026, 12, 14))
    handler.setFormatter(logging.Formatter("%(message)s"))
    # 14:59:59 UTC is 23:59:59 KST; 15:00 UTC is midnight KST.
    handler.emit(_record("before midnight", 2026, 12, 14, 14, 59, 59))
    handler.emit(_record("after midnight", 2026, 12, 14, 15, 0, 0))
    handler.emit(_record("same day", 2026, 12, 15, 1, 0, 0))
    handler.close()
    _join(handler)
    assert (tmp_path / "registration-2026-12-14.log").read_text() == "before midnight\n"
    assert (tmp_path / "registration-2026-12-15.log").read_text() == "after midnight\nsame day\n"


def test_a_new_day_file_starts_the_cleanup(tmp_path):
    (tmp_path / "registration-2020-01-01.log").write_text("old\n")
    handler = KstDailyFileHandler(str(tmp_path))
    handler.close()
    _join(handler)
    assert not (tmp_path / "registration-2020-01-01.log").exists()


def _touch(d, *names):
    for n in names:
        (d / n).write_text(f"{n}\n")


def test_cleanup_packs_last_months_and_removes_what_is_older_than_three_months(tmp_path):
    _touch(
        tmp_path,
        "registration-2026-12-01.log",
        "registration-2026-12-14.log",
        "registration-2026-11-01.log",
        "registration-2026-11-30.log",
        "registration-2026-10.tar.gz",
        "registration-2026-09.tar.gz",
        "registration-2026-08.tar.gz",
        "registration-2026-07-03.log",
        "notes.txt",
    )
    housekeep(str(tmp_path), date(2026, 12, 14))

    names = sorted(p.name for p in tmp_path.iterdir() if not p.name.startswith("."))
    assert names == [
        "notes.txt",
        "registration-2026-09.tar.gz",
        "registration-2026-10.tar.gz",
        "registration-2026-11.tar.gz",
        "registration-2026-12-01.log",
        "registration-2026-12-14.log",
    ]
    with tarfile.open(tmp_path / "registration-2026-11.tar.gz") as tar:
        assert sorted(tar.getnames()) == [
            "registration-2026-11-01.log",
            "registration-2026-11-30.log",
        ]
        assert (
            tar.extractfile("registration-2026-11-30.log").read()
            == b"registration-2026-11-30.log\n"
        )

    housekeep(str(tmp_path), date(2026, 12, 14))  # again: nothing changes
    assert sorted(p.name for p in tmp_path.iterdir() if not p.name.startswith(".")) == names


def test_daily_files_left_beside_their_archive_are_removed(tmp_path):
    """A run that stopped after writing the archive but before removing the daily files."""
    _touch(tmp_path, "registration-2026-11-01.log")
    with tarfile.open(tmp_path / "registration-2026-11.tar.gz", "w:gz") as tar:
        tar.add(tmp_path / "registration-2026-11-01.log", arcname="registration-2026-11-01.log")
    housekeep(str(tmp_path), date(2026, 12, 1))
    assert not (tmp_path / "registration-2026-11-01.log").exists()
    with tarfile.open(tmp_path / "registration-2026-11.tar.gz") as tar:
        assert tar.getnames() == ["registration-2026-11-01.log"]


def test_without_log_dir_no_file_is_written(tmp_path, root_handlers, monkeypatch):
    monkeypatch.chdir(tmp_path)
    configure_logging("")
    logging.getLogger("app.test").info("hello")
    assert not any(isinstance(h, KstDailyFileHandler) for h in logging.getLogger().handlers)
    assert list(tmp_path.iterdir()) == []


def test_with_log_dir_lines_carry_kst_time_and_request_id(tmp_path, root_handlers):
    configure_logging(str(tmp_path / "logs"))
    configure_logging(str(tmp_path / "logs"))  # create_app may run more than once
    files = [h for h in logging.getLogger().handlers if isinstance(h, KstDailyFileHandler)]
    assert len(files) == 1
    logging.getLogger("app.test").info("hello")
    (log_file,) = (tmp_path / "logs").glob("registration-*.log")
    line = log_file.read_text().splitlines()[-1]
    kst_now = datetime.now(timezone(timedelta(hours=9)))
    assert line.startswith(kst_now.strftime("%Y-%m-%d"))
    assert line.endswith("INFO [-] app.test hello")
    assert log_file.name == kst_now.strftime("registration-%Y-%m-%d.log")


def test_a_log_dir_that_cannot_be_written_stops_the_start(tmp_path, root_handlers):
    (tmp_path / "file").write_text("")
    with pytest.raises(OSError):
        configure_logging(str(tmp_path / "file" / "logs"))


def test_a_late_record_from_the_previous_day_stays_in_the_new_file(tmp_path):
    """Threads may hand records over slightly out of order at midnight; going back would recreate
    a file the cleanup may already have packed (and later drop it as a leftover)."""
    handler = KstDailyFileHandler(str(tmp_path), today=date(2026, 12, 1))
    handler.setFormatter(logging.Formatter("%(message)s"))
    handler.emit(_record("new day", 2026, 11, 30, 15, 0, 0))  # 2026-12-01 00:00 KST
    handler.emit(_record("late", 2026, 11, 30, 14, 59, 59))  # 2026-11-30 23:59:59 KST
    handler.close()
    _join(handler)
    assert (tmp_path / "registration-2026-12-01.log").read_text() == "new day\nlate\n"
    assert not (tmp_path / "registration-2026-11-30.log").exists()
