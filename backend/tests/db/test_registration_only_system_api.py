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
    evt0 = add_revision(api, p["id"], "EVT0")

    r = register(api, s["id"], p["id"], evt0["id"])
    assert (r["status"], r["missingCount"]) == ("IN_PROGRESS", 0)

    form = api.get(f"/api/v1/registrations/{r['id']}/form", headers=PM).json()
    assert (form["sections"], form["values"], form["missing"]) == ([], [], [])

    rows = _as_owner(
        "SELECT PROJECT_CODE, REVISION_NAME, STATUS FROM R_V_REG_SUMMARY"
        " WHERE SYSTEM_CODE = 'SUPPORT'"
    )
    assert rows == [("PRJ1", "EVT0", "IN_PROGRESS")]
    # one blank row, so owners query every System the same way (erd.md 8, P9zzd)
    assert _as_owner(
        "SELECT PROJECT_CODE, REVISION_NAME, INPUT_KEY, VALUE_TEXT, STATUS FROM R_V_REG_VALUE"
        " WHERE SYSTEM_CODE = 'SUPPORT'"
    ) == [("PRJ1", "EVT0", None, None, "IN_PROGRESS")]

    pivot = api.get(f"/api/v1/admin/systems/{s['id']}/pivot-sql", headers=ADMIN)
    assert pivot.status_code == 200, pivot.json()
    assert _as_owner(pivot.json()["sql"]) == [("PRJ1", p["id"], "EVT0")]  # PROJECT_ID: P9zzm
