"""GET /api/v1/me through the auth adapter (X-User-Id → V_HR_USER → V_ADMIN)."""

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from tests.db.helpers import add_user, make_settings


@pytest.fixture
def client(admin_conn):
    add_user(admin_conn, "pm01", "SOC_DEV")
    add_user(admin_conn, "adm01", "DESIGN_SYS", admin=True)
    add_user(admin_conn, "mate01", "DESIGN_SYS")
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


def test_user_in_admin_table_is_admin(client):
    r = client.get("/api/v1/me", headers={"X-User-Id": "adm01"})
    assert r.json()["isAdmin"] is True


def test_teammate_of_an_admin_is_not_admin(client):
    r = client.get("/api/v1/me", headers={"X-User-Id": "mate01"})
    assert r.json()["isAdmin"] is False


def test_missing_header_is_401(client):
    r = client.get("/api/v1/me")
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHENTICATED"


def test_unknown_user_is_401(client):
    r = client.get("/api/v1/me", headers={"X-User-Id": "ghost"})
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHENTICATED"


def test_removing_the_admin_row_revokes_admin(admin_conn, client):
    with admin_conn.cursor() as cur:
        cur.execute("DELETE FROM DEV_ADMIN WHERE USER_ID = 'adm01'")
    admin_conn.commit()
    r = client.get("/api/v1/me", headers={"X-User-Id": "adm01"})
    assert r.json()["isAdmin"] is False


def test_admin_row_without_an_hr_user_is_401(admin_conn, client):
    with admin_conn.cursor() as cur:
        cur.execute("INSERT INTO DEV_ADMIN (USER_ID) VALUES ('ghost')")
    admin_conn.commit()
    assert client.get("/api/v1/me", headers={"X-User-Id": "ghost"}).status_code == 401


def test_user_listed_twice_in_the_admin_view_is_one_admin(admin_conn, client):
    # The company view joins user and role tables, so one ID can come back more than once.
    with admin_conn.cursor() as cur:
        cur.execute("INSERT INTO DEV_ADMIN (USER_ID) VALUES ('adm01')")
    admin_conn.commit()
    r = client.get("/api/v1/me", headers={"X-User-Id": "adm01"})
    assert r.status_code == 200
    assert r.json()["userId"] == "adm01"
    assert r.json()["isAdmin"] is True


def test_healthz_needs_no_user(client):
    assert client.get("/healthz").json() == {"status": "ok"}
