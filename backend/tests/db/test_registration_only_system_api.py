"""A System without Inputs: the Registration itself is the point (spec.md → System 정의)."""

import oracledb

from tests.db.conftest import TEST_DB
from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    publish_system,
    register,
    section,
)


def _as_owner(sql: str) -> list[tuple]:
    with oracledb.connect(dsn=TEST_DB["dsn"], user="REG_OWNER", password="reg_owner") as conn:
        with conn.cursor() as cur:
            cur.execute(f"ALTER SESSION SET CURRENT_SCHEMA = {TEST_DB['user']}")
            cur.execute(sql)
            return cur.fetchall()


def test_registering_a_system_without_inputs(api):
    s = publish_system(api, "SUPPORT", "PR", section("common"))
    p = create_project(api, "PRJ1", "One")
    evt0 = add_revision(api, p["id"], "EVT0", "2027-06-30")

    r = register(api, s["id"], p["id"], evt0["id"])
    assert (r["status"], r["missingCount"]) == ("IN_PROGRESS", 0)

    form = api.get(f"/api/v1/registrations/{r['id']}/form", headers=PM).json()
    assert (form["sections"], form["values"], form["missing"]) == ([], [], [])

    rows = _as_owner(
        "SELECT PROJECT_CODE, REVISION_NAME, STATUS FROM R_V_REG_SUMMARY"
        " WHERE SYSTEM_CODE = 'SUPPORT'"
    )
    assert rows == [("PRJ1", "EVT0", "IN_PROGRESS")]
    assert _as_owner("SELECT * FROM R_V_REG_VALUE WHERE SYSTEM_CODE = 'SUPPORT'") == []

    pivot = api.get(f"/api/v1/admin/systems/{s['id']}/pivot-sql", headers=ADMIN)
    assert pivot.status_code == 200, pivot.json()
    assert _as_owner(pivot.json()["sql"]) == [("PRJ1", "EVT0")]
