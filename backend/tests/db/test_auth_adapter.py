import logging

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.api.errors import install_error_handlers
from app.api.request_log import RequestLog
from app.auth.adapter import CurrentUser, require_admin
from app.db import lifespan
from tests.db.helpers import add_user, make_settings


@pytest.fixture
def client(admin_conn):
    add_user(admin_conn, "pm01", "SOC_DEV")
    add_user(admin_conn, "adm01", "DESIGN_SYS", admin=True)
    app = FastAPI(lifespan=lifespan(make_settings()))
    install_error_handlers(app)
    app.add_middleware(RequestLog)

    @app.get("/admin-only")
    def admin_only(user: CurrentUser = Depends(require_admin)):
        return {"userId": user.user_id}

    with TestClient(app) as c:
        yield c


def test_admin_passes_require_admin(client):
    r = client.get("/admin-only", headers={"X-User-Id": "adm01"})
    assert r.status_code == 200
    assert r.json() == {"userId": "adm01"}


def test_pm_is_forbidden(client):
    r = client.get("/admin-only", headers={"X-User-Id": "pm01"})
    assert r.status_code == 403
    assert r.json()["code"] == "FORBIDDEN"


def test_no_user_is_401_not_403(client):
    assert client.get("/admin-only").status_code == 401


def test_the_request_line_shows_the_user_even_when_refused(client, caplog):
    caplog.set_level(logging.INFO)
    client.get("/admin-only", headers={"X-User-Id": "adm01"})
    client.get("/admin-only", headers={"X-User-Id": "pm01"})
    client.get("/admin-only", headers={"X-User-Id": "ghost"})
    client.get("/admin-only")
    lines = [r.getMessage() for r in caplog.records if r.name == "app.request"]
    assert [(m.split()[2], m.split()[-1]) for m in lines] == [
        ("200", "user=adm01"),
        ("403", "user=pm01"),
        ("401", "user=ghost"),
        ("401", "user=-"),
    ]
