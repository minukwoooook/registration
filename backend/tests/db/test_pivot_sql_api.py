"""GET /admin/systems/{id}/pivot-sql, run as the owner account (spec.md → 조회 SQL 복사)."""

import oracledb
import pytest

from tests.db.conftest import TEST_DB
from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    publish_system,
    put_draft,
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
    evt0 = add_revision(api, p["id"], "EVT0")
    evt1 = add_revision(api, p["id"], "EVT1")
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
        {"sectionKey": "common", "name": "Common"},
        {"sectionKey": "blk", "name": "Parts"},
    ]
    cols, rows = _as_owner(body["sql"])
    pid = rows[0][1]
    assert cols == ["PROJECT_CODE", "PROJECT_ID", "REVISION_NAME", "jira_key", "mods"]
    assert rows == [("PRJ1", pid, "EVT0", "DVFS-A", "m1, m2"), ("PRJ1", pid, "EVT1", None, None)]


def test_item_section_sql_gives_one_row_per_item(api, system):
    body = _pivot(api, system["id"], section="blk").json()
    cols, rows = _as_owner(body["sql"])
    pid = rows[0][1]
    assert cols == ["PROJECT_CODE", "PROJECT_ID", "REVISION_NAME", "ITEM_NAME", "spec"]
    assert rows == [
        ("PRJ1", pid, "EVT0", "CPU", "/c"),
        ("PRJ1", pid, "EVT0", "GPU", "/g"),
        ("PRJ1", pid, "EVT1", None, None),
    ]


def test_active_only_keeps_in_progress_registrations(api, admin_conn, system):
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REGISTRATION SET STATUS = 'DEACTIVATED' WHERE REVISION_ID ="
            " (SELECT REVISION_ID FROM R_PROJECT_REVISION WHERE REVISION_NAME = 'EVT1')"
        )
    admin_conn.commit()
    _, rows = _as_owner(_pivot(api, system["id"], activeOnly="true").json()["sql"])
    assert [r[2] for r in rows] == ["EVT0"]


def test_unknown_version_or_section_is_404(api, system):
    assert _pivot(api, system["id"], version=9).status_code == 404
    assert _pivot(api, system["id"], section="nope").status_code == 404


def test_pivot_sql_is_admin_only(api, system):
    r = api.get(f"/api/v1/admin/systems/{system['id']}/pivot-sql", headers=PM)
    assert r.status_code == 403


# --- long format (P9zzf): every Section, one row per value, INPUT_DATA -------------------------


def test_long_sql_gives_one_row_per_value_for_every_section(api, system):
    body = _pivot(api, system["id"], section="blk").json()  # Section choice does not matter
    assert body["longSql"] == _pivot(api, system["id"]).json()["longSql"]
    cols, rows = _as_owner(body["longSql"])
    assert cols == [
        "PROJECT_CODE",
        "PROJECT_ID",
        "REVISION_NAME",
        "SECTION_KEY",
        "INPUT_GROUP_NAME",  # P9zzs: the zone on the input form (ADR-0047)
        "ITEM_NAME",
        "INPUT_KEY",
        "VALUE_SEQ",
        "INPUT_DATA",
    ]
    pid = rows[0][1]
    assert rows == [
        ("PRJ1", pid, "EVT0", "blk", "Parts", "CPU", "spec", 1, "/c"),
        ("PRJ1", pid, "EVT0", "blk", "Parts", "GPU", "spec", 1, "/g"),
        ("PRJ1", pid, "EVT0", "common", "Common", None, "jira_key", 1, "DVFS-A"),
        ("PRJ1", pid, "EVT0", "common", "Common", None, "mods", 1, "m1"),
        ("PRJ1", pid, "EVT0", "common", "Common", None, "mods", 2, "m2"),
        ("PRJ1", pid, "EVT1", None, None, None, None, None, None),  # no values: one empty row
    ]


def test_long_sql_active_only_keeps_in_progress_registrations(api, admin_conn, system):
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REGISTRATION SET STATUS = 'DEACTIVATED' WHERE REVISION_ID ="
            " (SELECT REVISION_ID FROM R_PROJECT_REVISION WHERE REVISION_NAME = 'EVT1')"
        )
    admin_conn.commit()
    _, rows = _as_owner(_pivot(api, system["id"], activeOnly="true").json()["longSql"])
    assert {r[2] for r in rows} == {"EVT0"}


def test_long_sql_leaves_out_inputs_dropped_from_the_version(api, admin_conn, system):
    sid = system["id"]
    api.post(f"/api/v1/admin/systems/{sid}/draft", headers=ADMIN)
    put_draft(
        api,
        sid,
        section("common", _button("mods")),  # jira_key dropped in v2
        section("blk", text_input("spec"), subcat="USER_DEFINED", name="Parts"),
    )
    v2 = api.post(f"/api/v1/admin/systems/{sid}/draft/publish", json={}, headers=ADMIN).json()
    with admin_conn.cursor() as cur:
        cur.execute("SELECT REG_ID FROM R_REGISTRATION WHERE SYSTEM_ID = :s", s=sid)
        regs = [r[0] for r in cur.fetchall()]
    r = api.post(
        f"/api/v1/admin/versions/{v2['versionId']}/apply",
        json={"registrationIds": regs},
        headers=ADMIN,
    )
    assert r.status_code == 200, r.json()
    _, rows = _as_owner(_pivot(api, sid).json()["longSql"])
    assert [(r[2], r[6]) for r in rows] == [
        ("EVT0", "spec"),
        ("EVT0", "spec"),
        ("EVT0", "mods"),
        ("EVT0", "mods"),
        ("EVT1", None),
    ]


def test_long_sql_p_system_has_no_revision_column(api):
    s = publish_system(api, "PSYS", "P", section("common", text_input("note")))
    p = create_project(api, "PRJ2", "Two")
    register(api, s["id"], p["id"])
    cols, rows = _as_owner(_pivot(api, s["id"]).json()["longSql"])
    assert "REVISION_NAME" not in cols
    assert rows == [("PRJ2", p["id"], None, None, None, None, None, None)]  # other Systems stay out


def test_projects_sharing_a_code_keep_their_own_rows(api):
    """A Project Code may repeat across products (ADR-0044): rows are told apart by PROJECT_ID."""
    s = publish_system(api, "PSYS", "P", section("common", text_input("note")))
    ids = []
    for name, note in (("Alpha", "a"), ("Beta", "b")):
        p = create_project(api, "TWIN", name, plmCode=f"PLM-{name}")
        reg = register(api, s["id"], p["id"])
        r = api.patch(
            f"{REG}/{reg['id']}/values",
            json={"changes": [{"inputKey": "note", "item": None, "values": [note]}]},
            headers=PM,
        )
        assert r.status_code == 200, r.json()
        ids.append(p["id"])
    body = _pivot(api, s["id"]).json()
    _, rows = _as_owner(body["sql"])
    assert rows == [("TWIN", ids[0], "a"), ("TWIN", ids[1], "b")]
    _, rows = _as_owner(body["longSql"])
    assert [(r[1], r[-1]) for r in rows] == [(ids[0], "a"), (ids[1], "b")]
