"""GET /api/v1/me through the auth adapter (X-User-Id → V_HR_USER → ADMIN_TEAM)."""

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from tests.db.helpers import add_user, make_settings


@pytest.fixture
def client(admin_conn):
    add_user(admin_conn, "pm01", "SOC_DEV")
    add_user(admin_conn, "adm01", "DESIGN_SYS", admin_team=True)
    with TestClient(create_app(make_settings())) as c:
        yield c


def test_pm_is_not_admin(client):
    r = client.get("/api/v1/me", headers={"X-User-Id": "pm01"})
    assert r.status_code == 200
    assert r.json() == {
        "userId": "pm01",
        "name": "name-pm01",
        "teamCode": "SOC_DEV",
        "teamName": "team-SOC_DEV",
        "isAdmin": False,
    }


def test_user_in_admin_team_is_admin(client):
    r = client.get("/api/v1/me", headers={"X-User-Id": "adm01"})
    assert r.json()["isAdmin"] is True


def test_missing_header_is_401(client):
    r = client.get("/api/v1/me")
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHENTICATED"


def test_unknown_user_is_401(client):
    r = client.get("/api/v1/me", headers={"X-User-Id": "ghost"})
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHENTICATED"


def test_unused_admin_team_code_does_not_grant_admin(admin_conn, client):
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE R_CODE SET USE_YN = 'N' WHERE CODE_GROUP = 'ADMIN_TEAM'")
    admin_conn.commit()
    r = client.get("/api/v1/me", headers={"X-User-Id": "adm01"})
    assert r.json()["isAdmin"] is False


def test_healthz_needs_no_user(client):
    assert client.get("/healthz").json() == {"status": "ok"}
