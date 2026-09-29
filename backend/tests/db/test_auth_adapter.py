import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.api.errors import install_error_handlers
from app.auth.adapter import CurrentUser, require_admin
from app.db import lifespan
from tests.db.helpers import add_user, make_settings


@pytest.fixture
def client(admin_conn):
    add_user(admin_conn, "pm01", "SOC_DEV")
    add_user(admin_conn, "adm01", "DESIGN_SYS", admin_team=True)
    app = FastAPI(lifespan=lifespan(make_settings()))
    install_error_handlers(app)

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
