from datetime import date, datetime, timedelta

import pytest

from app import clock


@pytest.fixture(autouse=True)
def _unfix():
    yield
    clock.set_fixed(None)


def test_now_is_kst():
    assert clock.now().utcoffset() == timedelta(hours=9)


def test_today_follows_kst_not_utc():
    utc_late_evening = datetime(2026, 9, 28, 16, 0, tzinfo=clock.UTC)
    assert clock.today(at=utc_late_evening) == date(2026, 9, 29)


def test_fixed_date_overrides_today():
    clock.set_fixed(date(2026, 5, 1))
    assert clock.today() == date(2026, 5, 1)


def test_clearing_fixed_date_returns_to_real_today():
    clock.set_fixed(date(2000, 1, 1))
    clock.set_fixed(None)
    assert clock.today() == clock.now().date()
