"""GET /admin/systems/{id}/pivot-sql, run as the owner account (spec.md → PIVOT SQL 복사)."""

import oracledb
import pytest

from tests.db.conftest import TEST_DB
from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    publish_system,
    register,
    section,
    text_input,
)

REG = "/api/v1/registrations"


def _button(key: str) -> dict:
    return {
        "inputKey": key,
        "type": "BUTTON",
        "label": key,
        "attrs": [
            {"key": "option_source", "values": ["STATIC"]},
            {"key": "multi_yn", "values": ["Y"]},
        ],
        "options": [{"value": o, "label": o} for o in ("m1", "m2", "m3")],
    }


def _as_owner(sql: str) -> tuple[list[str], list[tuple]]:
    """Run the copied SQL the way a System owner would: their own account, the views only."""
    with oracledb.connect(dsn=TEST_DB["dsn"], user="REG_OWNER", password="reg_owner") as conn:
        with conn.cursor() as cur:
            cur.execute(f"ALTER SESSION SET CURRENT_SCHEMA = {TEST_DB['user']}")
            cur.execute(sql)
            return [d[0] for d in cur.description], cur.fetchall()


def _pivot(api, system_id, **params):
    return api.get(f"/api/v1/admin/systems/{system_id}/pivot-sql", params=params, headers=ADMIN)


@pytest.fixture
def system(api):
    s = publish_system(
        api,
        "DVFS",
        "PR",
        section("common", text_input("jira_key"), _button("mods")),
        section("blk", text_input("spec"), subcat="USER_DEFINED", name="Parts"),
    )
    p = create_project(api, "PRJ1", "One")
    evt0 = add_revision(api, p["id"], "EVT0", "2027-06-30")
    evt1 = add_revision(api, p["id"], "EVT1", "2027-12-31")
    r0 = register(api, s["id"], p["id"], evt0["id"])
    register(api, s["id"], p["id"], evt1["id"])  # no values: still a row
    r = api.patch(
        f"{REG}/{r0['id']}/values",
        json={
            "changes": [
                {"inputKey": "jira_key", "item": None, "values": ["DVFS-A"]},
                {"inputKey": "mods", "item": None, "values": ["m2", "m1"]},
                {"inputKey": "spec", "item": "CPU", "values": ["/c"]},
                {"inputKey": "spec", "item": "GPU", "values": ["/g"]},
            ],
            "itemsAdded": [
                {"sectionKey": "blk", "name": "CPU"},
                {"sectionKey": "blk", "name": "GPU"},
            ],
        },
        headers=PM,
    )
    assert r.status_code == 200, r.json()
    return s


def test_common_section_sql_gives_one_wide_row_per_registration(api, system):
    r = _pivot(api, system["id"])
    assert r.status_code == 200, r.json()
    body = r.json()
    assert body["versionNo"] == 1
    assert body["sectionKey"] == "common"
    assert body["sections"] == [
        {"sectionKey": "common", "name": "common"},
        {"sectionKey": "blk", "name": "Parts"},
    ]
    cols, rows = _as_owner(body["sql"])
    assert cols == ["PROJECT_CODE", "REVISION_NAME", "jira_key", "mods"]
    assert rows == [("PRJ1", "EVT0", "DVFS-A", "m2, m1"), ("PRJ1", "EVT1", None, None)]


def test_item_section_sql_gives_one_row_per_item(api, system):
    body = _pivot(api, system["id"], section="blk").json()
    cols, rows = _as_owner(body["sql"])
    assert cols == ["PROJECT_CODE", "REVISION_NAME", "ITEM_NAME", "spec"]
    assert rows == [
        ("PRJ1", "EVT0", "CPU", "/c"),
        ("PRJ1", "EVT0", "GPU", "/g"),
        ("PRJ1", "EVT1", None, None),
    ]


def test_active_only_keeps_in_progress_registrations(api, admin_conn, system):
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REGISTRATION SET STATUS = 'DEACTIVATED' WHERE REVISION_ID ="
            " (SELECT REVISION_ID FROM R_PROJECT_REVISION WHERE REVISION_NAME = 'EVT1')"
        )
    admin_conn.commit()
    _, rows = _as_owner(_pivot(api, system["id"], activeOnly="true").json()["sql"])
    assert [r[1] for r in rows] == ["EVT0"]


def test_unknown_version_or_section_is_404(api, system):
    assert _pivot(api, system["id"], version=9).status_code == 404
    assert _pivot(api, system["id"], section="nope").status_code == 404


def test_pivot_sql_is_admin_only(api, system):
    r = api.get(f"/api/v1/admin/systems/{system['id']}/pivot-sql", headers=PM)
    assert r.status_code == 403
