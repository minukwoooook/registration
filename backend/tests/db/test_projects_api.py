"""/projects: create, edit, resync, code change, teams, aliases, search, delete."""

import pytest

from tests.db.helpers import (
    ADMIN,
    PM,
    add_erp_project,
    add_user,
    create_project,
    publish_system,
    register,
    section,
    text_input,
)

BASE = "/api/v1/projects"


@pytest.fixture
def erp(admin_conn):
    add_erp_project(admin_conn, "PRJ1", "A-Chip", plm_code="PLM-1", plm_name="A-Chip Platform")
    add_erp_project(admin_conn, "PRJ2", "B-Sensor", product_type="SENSOR")


def _hub(api, pid, headers=PM):
    return api.get(f"{BASE}/{pid}/hub", headers=headers).json()["project"]


def test_pm_creates_an_erp_project_with_no_related_team(api, erp):
    p = create_project(
        api,
        "PRJ1",
        "A-Chip (수정)",
        source="ERP",
        productType="SOC",
        plmCode="PLM-1",
        plmName="A-Chip Platform",
        plmProjectCode="PPC-1",
    )
    assert p["source"] == "ERP"
    assert p["status"] == "ONGOING"
    card = _hub(api, p["id"])
    assert card["name"] == "A-Chip (수정)"
    assert card["teams"] == []  # ADMIN maps teams later


def test_erp_source_needs_an_erp_code(api, erp):
    r = api.post(BASE, json={"code": "NOPE", "name": "x", "source": "ERP"}, headers=PM)
    assert r.status_code == 400
    assert r.json()["fields"] == [{"field": "code", "reason": "NOT_IN_ERP", "detail": "NOPE"}]


def test_local_project(api):
    p = create_project(api, "LOCAL-1", "로컬 과제")
    assert p["source"] == "LOCAL"


def test_duplicate_code_is_409_with_the_existing_project(api):
    first = create_project(api, "DUP")
    r = api.post(BASE, json={"code": "DUP", "name": "y", "source": "LOCAL"}, headers=PM)
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "code", "reason": "IN_USE", "detail": str(first["id"])}]


def test_patch_values_status_and_extension_attributes(api):
    api.post(
        "/api/v1/admin/project-attr-defs",
        json={"attrKey": "owner_div", "label": "담당 사업부"},
        headers=ADMIN,
    )
    p = create_project(api)
    r = api.patch(
        f"{BASE}/{p['id']}",
        headers=PM,
        json={
            "name": "새 이름",
            "plmProjectCode": "PPC-9",
            "status": "CLOSED",
            "attrs": {"owner_div": "System LSI"},
        },
    )
    assert r.status_code == 200
    card = _hub(api, p["id"])
    assert (card["name"], card["plmProjectCode"], card["status"]) == ("새 이름", "PPC-9", "CLOSED")
    assert card["attrs"] == [{"key": "owner_div", "label": "담당 사업부", "value": "System LSI"}]
    api.patch(f"{BASE}/{p['id']}", json={"attrs": {"owner_div": None}}, headers=PM)
    assert _hub(api, p["id"])["attrs"] == [
        {"key": "owner_div", "label": "담당 사업부", "value": None}
    ]


def test_unknown_extension_attribute_is_rejected(api):
    p = create_project(api)
    r = api.patch(f"{BASE}/{p['id']}", json={"attrs": {"nope": "x"}}, headers=PM)
    assert r.status_code == 400
    assert r.json()["fields"] == [{"field": "attrs", "reason": "UNKNOWN_ATTR", "detail": "nope"}]


def test_erp_changes_show_as_a_diff_and_only_chosen_fields_resync(api, admin_conn, erp):
    p = create_project(
        api,
        "PRJ1",
        "A-Chip",
        source="ERP",
        productType="SOC",
        plmCode="PLM-1",
        plmName="A-Chip Platform",
        plmProjectCode="PPC-1",
    )
    assert _hub(api, p["id"])["erpDiff"] == []
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE DEV_ERP_PROJECT SET PLM_NAME = 'v2', PLM_PROJECT_CODE = 'PPC-2'"
            " WHERE PROJECT_CODE = 'PRJ1'"
        )
    admin_conn.commit()
    assert _hub(api, p["id"])["erpDiff"] == [
        {"field": "plmName", "ours": "A-Chip Platform", "erp": "v2"},
        {"field": "plmProjectCode", "ours": "PPC-1", "erp": "PPC-2"},
    ]
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["plmName"]}, headers=PM)
    assert r.status_code == 200
    card = _hub(api, p["id"])
    assert card["plmName"] == "v2"
    assert card["erpDiff"] == [{"field": "plmProjectCode", "ours": "PPC-1", "erp": "PPC-2"}]


def test_resync_rejects_unknown_fields(api, erp):
    p = create_project(api, "PRJ1", "A-Chip", source="ERP")
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["code"]}, headers=PM)
    assert r.status_code == 400


def _nameless_erp_project(api, admin_conn):
    """An ERP Project whose company name is empty, registered under a name the PM typed."""
    add_erp_project(admin_conn, "PRJ9", None, plm_code="PLM-1")
    return create_project(
        api,
        "PRJ9",
        "직접 입력한 이름",
        source="ERP",
        productType="SOC",
        plmCode="PLM-1",
        plmName="Platform",
        plmProjectCode="PPC-1",
    )


def test_hub_shows_an_empty_erp_name_as_a_diff(api, admin_conn):
    p = _nameless_erp_project(api, admin_conn)
    r = api.get(f"{BASE}/{p['id']}/hub", headers=PM)
    assert r.status_code == 200
    assert r.json()["project"]["erpDiff"] == [
        {"field": "projectName", "ours": "직접 입력한 이름", "erp": None}
    ]


def test_resync_refuses_an_empty_erp_name(api, admin_conn):
    p = _nameless_erp_project(api, admin_conn)
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["projectName"]}, headers=PM)
    assert r.status_code == 409
    assert r.json()["code"] == "RULE_VIOLATION"
    assert _hub(api, p["id"])["name"] == "직접 입력한 이름"


def _project_of_a_repeated_code(api, admin_conn):
    """PRJ1 has two ERP rows (variants); ours was registered from the PLM-0013 one."""
    add_erp_project(
        admin_conn, "PRJ1", "A-Chip", plm_code="PLM-0012", plm_name="A", plm_project_code="PPC-1"
    )
    add_erp_project(
        admin_conn, "PRJ1", "Uly", plm_code="PLM-0013", plm_name="U", plm_project_code="PPC-2"
    )
    return create_project(
        api,
        "PRJ1",
        "Uly",
        source="ERP",
        productType="SOC",
        plmCode="PLM-0013",
        plmName="U",
        plmProjectCode="PPC-2",
    )


def test_hub_compares_with_the_erp_row_of_our_plm_code(api, admin_conn):
    p = _project_of_a_repeated_code(api, admin_conn)
    card = _hub(api, p["id"])
    assert card["erpDiff"] == []  # the other variant's values are not a difference
    assert card["erpRowMissing"] is False
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE DEV_ERP_PROJECT SET PLM_PROJECT_CODE = 'PPC-3' WHERE PLM_CODE = 'PLM-0013'"
        )
    admin_conn.commit()
    assert _hub(api, p["id"])["erpDiff"] == [
        {"field": "plmProjectCode", "ours": "PPC-2", "erp": "PPC-3"}
    ]
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["plmProjectCode"]}, headers=PM)
    assert r.status_code == 200
    assert _hub(api, p["id"])["plmProjectCode"] == "PPC-3"


def test_plm_code_is_the_link_so_it_cannot_be_resynced(api, admin_conn):
    p = _project_of_a_repeated_code(api, admin_conn)
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["plmCode"]}, headers=PM)
    assert r.status_code == 400


def test_hub_says_when_no_erp_row_has_our_plm_code(api, admin_conn):
    p = _project_of_a_repeated_code(api, admin_conn)
    api.patch(f"{BASE}/{p['id']}", json={"plmCode": "PLM-EDITED"}, headers=PM)
    card = _hub(api, p["id"])
    assert card["erpRowMissing"] is True
    assert card["erpDiff"] == []
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["plmProjectCode"]}, headers=PM)
    assert r.status_code == 409


def test_local_project_has_no_missing_erp_row(api):
    p = create_project(api, "LOCAL-1", "로컬")
    assert _hub(api, p["id"])["erpRowMissing"] is False


def test_repeated_code_still_registers_and_relinks(api, admin_conn):
    add_erp_project(admin_conn, "PRJ1", "A-Chip", plm_code="PLM-0012")
    add_erp_project(admin_conn, "PRJ1", "Uly", plm_code="PLM-0013")
    assert create_project(api, "PRJ1", "Uly", source="ERP")["source"] == "ERP"
    local = create_project(api, "LOCAL-1", "로컬")
    api.delete(f"{BASE}/{_id_of(api, 'PRJ1')}", headers=PM)
    r = api.patch(f"{BASE}/{local['id']}/code", json={"code": "PRJ1"}, headers=PM)
    assert r.json()["source"] == "ERP"


def _id_of(api, code):
    return api.get(f"{BASE}?q={code}", headers=PM).json()[0]["id"]


def test_code_change_to_a_used_code_is_409_with_that_project(api, erp):
    taken = create_project(api, "PRJ1", "A-Chip", source="ERP")
    local = create_project(api, "LOCAL-1", "로컬")
    r = api.patch(f"{BASE}/{local['id']}/code", json={"code": "PRJ1"}, headers=PM)
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "code", "reason": "IN_USE", "detail": str(taken["id"])}]


def test_code_change_to_an_erp_code_links_the_project_and_is_recorded(api, admin_conn, erp):
    local = create_project(api, "LOCAL-1", "로컬")
    r = api.patch(f"{BASE}/{local['id']}/code", json={"code": "PRJ2"}, headers=PM)
    assert r.status_code == 200
    card = _hub(api, local["id"])
    assert (card["code"], card["source"], card["name"]) == ("PRJ2", "ERP", "로컬")
    # No PLM code yet, so no ERP row is linked until the PM enters it (ADR-0025).
    assert (card["erpRowMissing"], card["erpDiff"]) == (True, [])
    api.patch(f"{BASE}/{local['id']}", json={"plmCode": "PLM-PRJ2"}, headers=PM)
    card = _hub(api, local["id"])
    assert card["erpRowMissing"] is False
    assert {d["field"] for d in card["erpDiff"]} >= {"projectName"}
    api.patch(f"{BASE}/{local['id']}/code", json={"code": "LOCAL-2"}, headers=PM)
    assert _hub(api, local["id"])["source"] == "LOCAL"
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT OLD_CODE, NEW_CODE, CHANGED_BY FROM R_PROJECT_CODE_HIST ORDER BY HIST_ID"
        )
        assert cur.fetchall() == [("LOCAL-1", "PRJ2", "pm01"), ("PRJ2", "LOCAL-2", "pm01")]


def test_teams_are_replaced_and_must_exist(api, admin_conn):
    add_user(admin_conn, "u1", "TEAM_B")
    p = create_project(api)
    r = api.put(f"{BASE}/{p['id']}/teams", json={"teamCodes": ["TEAM_B", "SOC_DEV"]}, headers=ADMIN)
    assert r.status_code == 200
    assert _hub(api, p["id"])["teams"] == ["SOC_DEV", "TEAM_B"]
    r = api.put(f"{BASE}/{p['id']}/teams", json={"teamCodes": ["NOPE"]}, headers=ADMIN)
    assert r.status_code == 400
    assert r.json()["fields"] == [
        {"field": "teamCodes", "reason": "UNKNOWN_TEAM", "detail": "NOPE"}
    ]


def test_only_admin_edits_teams_and_aliases(api):
    p = create_project(api)
    r = api.put(f"{BASE}/{p['id']}/teams", json={"teamCodes": ["SOC_DEV"]}, headers=PM)
    assert (r.status_code, r.json()["code"]) == (403, "FORBIDDEN")
    r = api.put(
        f"{BASE}/{p['id']}/aliases",
        json={"aliases": [{"teamCode": "SOC_DEV", "alias": "a"}]},
        headers=PM,
    )
    assert (r.status_code, r.json()["code"]) == (403, "FORBIDDEN")
    hub = _hub(api, p["id"])
    assert (hub["teams"], hub["aliases"]) == ([], [])


def test_team_alias_is_what_that_team_sees(api, admin_conn):
    add_user(admin_conn, "b01", "TEAM_B")
    p = create_project(api, "PRJ9", "Nine")
    r = api.put(
        f"{BASE}/{p['id']}/aliases",
        json={"aliases": [{"teamCode": "TEAM_B", "alias": "구번"}]},
        headers=ADMIN,
    )
    assert r.status_code == 200
    assert _hub(api, p["id"], {"X-User-Id": "b01"})["displayName"] == "구번"
    assert _hub(api, p["id"], PM)["displayName"] == "Nine"
    assert _hub(api, p["id"])["aliases"] == [{"teamCode": "TEAM_B", "alias": "구번"}]


def test_search_matches_code_common_name_and_any_alias(api, admin_conn):
    add_user(admin_conn, "b01", "TEAM_B")
    p = create_project(api, "PRJ9", "Nine")
    create_project(api, "OTHER", "Other")
    api.put(
        f"{BASE}/{p['id']}/aliases",
        json={"aliases": [{"teamCode": "TEAM_B", "alias": "구번"}]},
        headers=ADMIN,
    )
    for q in ("prj9", "nin", "구번"):
        got = api.get(f"{BASE}?q={q}", headers=PM).json()
        assert [x["id"] for x in got] == [p["id"]], q
    got = api.get(f"{BASE}?q=nine", headers={"X-User-Id": "b01"}).json()
    assert got == [
        {
            "id": p["id"],
            "code": "PRJ9",
            "name": "Nine",
            "displayName": "구번",
            "productType": None,
            "status": "ONGOING",
        }
    ]


def test_search_registered_keeps_only_projects_with_a_registration(api):
    s = publish_system(api, "SYS1", "P", section("common", text_input("note")))
    used = create_project(api, "PRJ1", "One")
    create_project(api, "PRJ2", "Two")
    register(api, s["id"], used["id"])
    got = api.get(f"{BASE}?q=prj&registered=true", headers=PM).json()
    assert [x["id"] for x in got] == [used["id"]]
    assert len(api.get(f"{BASE}?q=prj", headers=PM).json()) == 2


def test_search_without_a_term_lists_the_first_projects_by_code(api):
    s = publish_system(api, "SYS1", "P", section("common", text_input("note")))
    b = create_project(api, "PRJ2", "Two")
    a = create_project(api, "PRJ1", "One")
    create_project(api, "PRJ3", "Three")
    register(api, s["id"], b["id"])
    got = api.get(f"{BASE}?q=", headers=PM).json()
    assert [x["code"] for x in got] == ["PRJ1", "PRJ2", "PRJ3"]
    got = api.get(f"{BASE}?registered=true", headers=PM).json()
    assert [x["id"] for x in got] == [b["id"]]
    assert a["id"] not in [x["id"] for x in got]


def test_delete_removes_the_project_with_its_revisions_teams_and_aliases(api, admin_conn):
    p = create_project(api)
    api.post(f"{BASE}/{p['id']}/revisions", json={"name": "EVT0"}, headers=PM)
    api.put(f"{BASE}/{p['id']}/teams", json={"teamCodes": ["SOC_DEV"]}, headers=ADMIN)
    api.put(
        f"{BASE}/{p['id']}/aliases",
        json={"aliases": [{"teamCode": "SOC_DEV", "alias": "a"}]},
        headers=ADMIN,
    )
    assert api.delete(f"{BASE}/{p['id']}", headers=PM).status_code == 204
    assert api.get(f"{BASE}/{p['id']}/hub", headers=PM).status_code == 404
    with admin_conn.cursor() as cur:
        for t in ("R_PROJECT", "R_PROJECT_REVISION", "R_PROJECT_TEAM", "R_PROJECT_ALIAS"):
            cur.execute(f"SELECT COUNT(*) FROM {t}")
            assert cur.fetchone()[0] == 0, t


def test_missing_project_is_404(api):
    assert api.patch(f"{BASE}/999999", json={"name": "x"}, headers=PM).status_code == 404
