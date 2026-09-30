"""POST /internal/dev/clock (D7): only when DEV_CLOCK_ENABLED, never in production."""

from datetime import date

import pytest
from fastapi.testclient import TestClient

from app import clock
from app.main import create_app
from tests.db.helpers import make_settings


@pytest.fixture(autouse=True)
def _real_clock():
    yield
    clock.set_fixed(None)


def _client(enabled: bool) -> TestClient:
    return TestClient(create_app(make_settings().model_copy(update={"dev_clock_enabled": enabled})))


def test_route_does_not_exist_unless_enabled(admin_conn):
    with _client(False) as c:
        assert c.post("/internal/dev/clock", json={"date": "2026-05-01"}).status_code == 404


def test_fixes_and_releases_today(admin_conn):
    with _client(True) as c:
        r = c.post("/internal/dev/clock", json={"date": "2026-05-01"})
        assert r.status_code == 200
        assert r.json() == {"today": "2026-05-01", "fixed": True}
        assert clock.today() == date(2026, 5, 1)
        r = c.post("/internal/dev/clock", json={"date": None})
        assert r.json()["fixed"] is False
        assert clock.today() == clock.now().date()
