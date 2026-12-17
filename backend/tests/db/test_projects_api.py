"""/projects: create, edit, resync, code change, teams, aliases, search, delete."""

from datetime import date

import pytest

from app import clock
from tests.db.helpers import (
    ADMIN,
    PM,
    add_erp_project,
    add_revision,
    add_user,
    create_project,
    events,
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
    )
    assert p["source"] == "ERP"
    assert p["status"] == "ONGOING"
    card = _hub(api, p["id"])
    assert card["name"] == "A-Chip (수정)"
    assert card["teams"] == []  # ADMIN maps teams later


def _body(code, name="x", source="LOCAL", **fields):
    return {
        "code": code,
        "name": name,
        "source": source,
        "productType": "SOC",
        "plmCode": f"LPLM-{code}",
        "plmName": "Platform",
        "praDate": "2026-12-01",
        **fields,
    }


def test_new_local_project_needs_four_fields(api):
    """The PLM values are optional for LOCAL: PLM may not have the Project yet (P9zzj)."""
    r = api.post(BASE, json={"code": "L1", "name": "x", "source": "LOCAL"}, headers=PM)
    assert r.status_code == 400
    assert {f["field"] for f in r.json()["fields"]} == {"productType", "praDate"}
    r = api.post(BASE, json=_body("L1", name=""), headers=PM)
    assert r.status_code == 400


@pytest.mark.parametrize("empty", [None, "", "  "])
def test_new_erp_project_needs_its_plm_values(api, erp, empty):
    body = _body("PRJ1", source="ERP", plmCode=empty, plmName=empty)
    r = api.post(BASE, json=body, headers=PM)
    assert r.status_code == 400
    assert r.json()["fields"] == [
        {"field": "plmCode", "reason": "REQUIRED"},
        {"field": "plmName", "reason": "REQUIRED"},
    ]


def test_local_project_without_plm_values_stores_null(api, admin_conn):
    """Left out, empty and null all store NULL, and NULL PLM codes may repeat (P9zzj)."""
    body = _body("L1")
    del body["plmCode"], body["plmName"]
    ids = [
        api.post(BASE, json=body, headers=PM),
        api.post(BASE, json=_body("L2", plmCode="", plmName=""), headers=PM),
        api.post(BASE, json=_body("L3", plmCode=None, plmName="  "), headers=PM),
    ]
    assert [r.status_code for r in ids] == [201, 201, 201], [r.json() for r in ids]
    assert {r.json()["source"] for r in ids} == {"LOCAL"}
    with admin_conn.cursor() as cur:
        cur.execute("SELECT PROJECT_CODE, PLM_CODE, PLM_NAME FROM R_PROJECT ORDER BY 1")
        assert cur.fetchall() == [("L1", None, None), ("L2", None, None), ("L3", None, None)]
    card = _hub(api, ids[0].json()["id"])
    assert (card["plmCode"], card["plmName"], card["erpRowMissing"]) == (None, None, False)


def test_local_project_gets_its_plm_values_later_and_becomes_erp(api, erp):
    r = api.post(BASE, json=_body("L1", plmCode=None, plmName=None), headers=PM)
    pid = r.json()["id"]
    r = api.patch(f"{BASE}/{pid}", json={"plmName": "Later"}, headers=PM)
    assert (r.status_code, r.json()["source"]) == (200, "LOCAL")
    r = api.patch(f"{BASE}/{pid}", json={"plmCode": "PLM-PRJ2"}, headers=PM)
    assert (r.status_code, r.json()["source"]) == (200, "ERP")
    card = _hub(api, pid)
    assert (card["plmCode"], card["plmName"]) == ("PLM-PRJ2", "Later")


def test_erp_source_needs_an_erp_plm_code(api, erp):
    r = api.post(BASE, json=_body("PRJ1", source="ERP", plmCode="NOPE"), headers=PM)
    assert r.status_code == 400
    assert r.json()["message"] == "This PLM Project Code isn't in PLM"
    assert r.json()["fields"] == [{"field": "plmCode", "reason": "NOT_IN_ERP", "detail": "NOPE"}]


def test_erp_project_keeps_the_nickname_and_code_the_pm_typed(api, erp):
    p = create_project(
        api, "PRJ1-A", "은하", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    card = _hub(api, p["id"])
    assert (card["code"], card["name"], card["source"]) == ("PRJ1-A", "은하", "ERP")
    assert card["erpDiff"] == []  # the NickName is ours, not a difference


def test_erp_values_must_match_the_erp_row(api, erp):
    body = _body("PRJ1", source="ERP", plmCode="PLM-1", plmName="mine", productType="SENSOR")
    r = api.post(BASE, json=body, headers=PM)
    assert r.status_code == 400
    assert r.json()["fields"] == [
        {"field": "productType", "reason": "ERP_LOCKED", "detail": "SOC"},
        {"field": "plmName", "reason": "ERP_LOCKED", "detail": "A-Chip Platform"},
    ]


def test_a_value_empty_in_the_erp_row_is_typed_by_the_pm(api, admin_conn):
    add_erp_project(admin_conn, "PRJ1", "A-Chip", plm_name=None)
    p = create_project(api, "PRJ1", "A-Chip", source="ERP", plmName="Typed")
    assert _hub(api, p["id"])["plmName"] == "Typed"


def test_an_erp_row_registers_as_several_projects(api, erp):
    """One PLM code may back Projects with other codes or NickNames (ADR-0048)."""
    first = create_project(
        api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    second = create_project(
        api, "PRJ1-B", "A-Chip B", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    third = create_project(
        api, "PRJ1", "A-Chip C", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    assert len({first["id"], second["id"], third["id"]}) == 3
    assert {p["source"] for p in (first, second, third)} == {"ERP"}
    for p in (first, second, third):
        assert _hub(api, p["id"])["plmCode"] == "PLM-1"


def test_local_projects_may_share_a_plm_code_not_in_erp(api):
    a = create_project(api, "L1", "One", plmCode="LPLM-SHARED")
    b = create_project(api, "L2", "Two", plmCode="LPLM-SHARED")
    assert (a["source"], b["source"]) == ("LOCAL", "LOCAL")


def test_a_shared_plm_code_still_needs_a_free_code_and_nickname(api, erp):
    first = create_project(
        api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    body = _body("prj1 ", name=" a-chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform")
    r = api.post(BASE, json=body, headers=PM)
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "code", "reason": "IN_USE", "detail": str(first["id"])}]


def test_variants_of_a_code_register_as_separate_projects(api, admin_conn):
    add_erp_project(admin_conn, "PRJ1", "A-Chip", plm_code="PLM-0012")
    add_erp_project(admin_conn, "PRJ1", "Uly", plm_code="PLM-0013")
    a = create_project(api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-0012")
    b = create_project(api, "PRJ1-U", "Uly", source="ERP", plmCode="PLM-0013")
    assert (a["source"], b["source"]) == ("ERP", "ERP")


def test_milestones_are_found_by_our_project_code(api, admin_conn):
    add_erp_project(
        admin_conn,
        "PRJ1",
        "A-Chip",
        plm_code="PLM-0012",
        milestones=[("EVT0", "ML1", "2026-03-01")],
    )
    add_erp_project(admin_conn, "PRJ1", "Uly", plm_code="PLM-0013")
    same = create_project(api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-0012")
    other = create_project(api, "PRJ1-U", "Uly", source="ERP", plmCode="PLM-0013")
    for p in (same, other):
        api.post(f"{BASE}/{p['id']}/revisions", json={"name": "EVT0"}, headers=PM)
    rev = api.get(f"{BASE}/{same['id']}/hub", headers=PM).json()["revisions"][0]
    assert rev["milestones"] == [{"code": "ML1", "date": "2026-03-01"}]
    rev = api.get(f"{BASE}/{other['id']}/hub", headers=PM).json()["revisions"][0]
    assert rev["milestones"] == []


def test_local_project(api):
    p = create_project(api, "LOCAL-1", "로컬 과제")
    assert p["source"] == "LOCAL"


def test_typed_in_project_with_an_erp_plm_code_is_erp(api, erp):
    p = create_project(api, "MINE", "직접", plmCode="PLM-PRJ2", plmName="mine")
    assert p["source"] == "ERP"
    assert {d["field"] for d in _hub(api, p["id"])["erpDiff"]} == {"plmName", "productType"}


def test_same_code_with_another_nickname_is_a_new_project(api):
    """Some products share a Project Code; the code + NickName pair is unique (ADR-0044)."""
    first = create_project(api, "DUP", "Alpha")
    second = create_project(api, "DUP", "Beta", plmCode="LPLM-OTHER")
    assert second["id"] != first["id"]
    assert (second["code"], second["name"]) == ("DUP", "Beta")


@pytest.mark.parametrize("name", ["Alpha", "alpha", "  ALPHA  "])
def test_same_code_and_nickname_is_409_with_the_existing_project(api, name):
    """The NickName ignores case and surrounding spaces."""
    first = create_project(api, "DUP", "Alpha")
    r = api.post(BASE, json=_body("DUP", name=name, plmCode="LPLM-OTHER"), headers=PM)
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "code", "reason": "IN_USE", "detail": str(first["id"])}]


@pytest.mark.parametrize("blank", ["   ", "\t"])
def test_a_blank_nickname_is_400_on_every_path(api, blank):
    """Oracle trims a blank name to NULL, which the code + NickName check cannot match."""
    r = api.post(BASE, json=_body("DUP", name=blank), headers=PM)
    assert r.status_code == 400
    assert [f["field"] for f in r.json()["fields"]] == ["name"]
    p = create_project(api, "DUP", "Alpha")
    r = api.patch(f"{BASE}/{p['id']}", json={"name": blank}, headers=PM)
    assert (r.status_code, [f["field"] for f in r.json()["fields"]]) == (400, ["name"])
    r = api.patch(f"{BASE}/{p['id']}/code", json={"code": "NEW", "name": blank}, headers=PM)
    assert (r.status_code, [f["field"] for f in r.json()["fields"]]) == (400, ["name"])
    assert (_hub(api, p["id"])["code"], _hub(api, p["id"])["name"]) == ("DUP", "Alpha")


def test_an_erp_project_may_share_the_code_of_another_erp_row(api, admin_conn, erp):
    add_erp_project(admin_conn, "PRJ1", "A-Chip Lite", plm_code="PLM-1L", plm_name="A-Chip Lite")
    first = create_project(
        api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    lite = create_project(
        api, "PRJ1", "A-Chip Lite", source="ERP", plmCode="PLM-1L", plmName="A-Chip Lite"
    )
    assert lite["id"] != first["id"]
    assert (lite["code"], lite["source"]) == ("PRJ1", "ERP")


def _skip_first_pair_check(monkeypatch):
    """Let the check before the write miss, as when another request commits the same pair
    between the check and the write: the unique index must still give the same 409."""
    from app.api import projects as api_projects

    real = api_projects._check_code_name_free
    calls = {"n": 0}

    def once(*args):
        calls["n"] += 1
        if calls["n"] > 1:
            real(*args)

    monkeypatch.setattr(api_projects, "_check_code_name_free", once)
    return calls


def test_a_pair_saved_meanwhile_is_409_on_create(api, monkeypatch):
    taken = create_project(api, "DUP", "Alpha")
    calls = _skip_first_pair_check(monkeypatch)
    r = api.post(BASE, json=_body("DUP", name="alpha", plmCode="LPLM-OTHER"), headers=PM)
    assert calls["n"] == 2  # the write was refused by the index and checked again
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "code", "reason": "IN_USE", "detail": str(taken["id"])}]


def test_a_pair_saved_meanwhile_is_409_on_rename(api, monkeypatch):
    taken = create_project(api, "DUP", "Alpha")
    other = create_project(api, "DUP", "Beta", plmCode="LPLM-OTHER")
    calls = _skip_first_pair_check(monkeypatch)
    r = api.patch(f"{BASE}/{other['id']}", json={"name": "Alpha"}, headers=PM)
    assert calls["n"] == 2
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "code", "reason": "IN_USE", "detail": str(taken["id"])}]
    assert _hub(api, other["id"])["name"] == "Beta"


def test_a_pair_saved_meanwhile_is_409_on_code_change(api, admin_conn, monkeypatch):
    taken = create_project(api, "DUP", "Alpha")
    other = create_project(api, "OLD", "Alpha", plmCode="LPLM-OTHER")
    calls = _skip_first_pair_check(monkeypatch)
    r = api.patch(f"{BASE}/{other['id']}/code", json={"code": "DUP"}, headers=PM)
    assert calls["n"] == 2
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "code", "reason": "IN_USE", "detail": str(taken["id"])}]
    assert _hub(api, other["id"])["code"] == "OLD"
    with admin_conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_PROJECT_CODE_HIST WHERE PROJECT_ID = :p", p=other["id"])
        assert cur.fetchone()[0] == 0


@pytest.mark.parametrize("code", ["dup", " DUP ", "Dup"])
def test_the_code_also_ignores_case_and_outer_spaces(api, code):
    """Both halves of the pair ignore case and surrounding spaces (ADR-0044)."""
    first = create_project(api, "DUP", "Alpha")
    r = api.post(BASE, json=_body(code, name="alpha", plmCode="LPLM-OTHER"), headers=PM)
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "code", "reason": "IN_USE", "detail": str(first["id"])}]
    other = create_project(api, "OTHER", "Alpha", plmCode="LPLM-O2")
    r = api.patch(f"{BASE}/{other['id']}/code", json={"code": code}, headers=PM)
    assert r.status_code == 409


def test_a_blank_code_is_400(api):
    r = api.post(BASE, json=_body("   "), headers=PM)
    assert (r.status_code, [f["field"] for f in r.json()["fields"]]) == (400, ["code"])
    p = create_project(api, "DUP", "Alpha")
    r = api.patch(f"{BASE}/{p['id']}/code", json={"code": "  "}, headers=PM)
    assert (r.status_code, [f["field"] for f in r.json()["fields"]]) == (400, ["code"])


def test_same_nickname_with_another_code_is_allowed(api):
    create_project(api, "C1", "Alpha")
    assert create_project(api, "C2", "Alpha")["name"] == "Alpha"


def test_renaming_to_a_used_code_and_nickname_is_409(api):
    taken = create_project(api, "DUP", "Alpha")
    other = create_project(api, "DUP", "Beta", plmCode="LPLM-OTHER")
    r = api.patch(f"{BASE}/{other['id']}", json={"name": "ALPHA "}, headers=PM)
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "code", "reason": "IN_USE", "detail": str(taken["id"])}]
    assert _hub(api, other["id"])["name"] == "Beta"


def test_renaming_within_the_own_nickname_is_not_a_conflict(api):
    p = create_project(api, "DUP", "Alpha")
    r = api.patch(f"{BASE}/{p['id']}", json={"name": "ALPHA"}, headers=PM)
    assert (r.status_code, r.json()["name"]) == (200, "ALPHA")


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
            "plmName": "새 PLM",
            "status": "CLOSED",
            "attrs": {"owner_div": "System LSI"},
        },
    )
    assert r.status_code == 200
    card = _hub(api, p["id"])
    assert (card["name"], card["plmName"], card["status"]) == ("새 이름", "새 PLM", "CLOSED")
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
    )
    assert _hub(api, p["id"])["erpDiff"] == []
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE DEV_ERP_PROJECT SET PLM_NAME = 'v2', PRA_DATE = DATE '2026-12-15'"
            " WHERE PROJECT_CODE = 'PRJ1'"
        )
    admin_conn.commit()
    assert _hub(api, p["id"])["erpDiff"] == [
        {"field": "plmName", "ours": "A-Chip Platform", "erp": "v2"},
        {"field": "praDate", "ours": "2099-12-31", "erp": "2026-12-15"},
    ]
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["plmName"]}, headers=PM)
    assert r.status_code == 200
    card = _hub(api, p["id"])
    assert card["plmName"] == "v2"
    assert card["erpDiff"] == [{"field": "praDate", "ours": "2099-12-31", "erp": "2026-12-15"}]


def test_pra_date_is_stored_and_may_differ_from_the_erp_row(api, admin_conn):
    add_erp_project(admin_conn, "PRJ5", "E", pra_date="2026-12-15")
    p = create_project(api, "PRJ5", "E", source="ERP", praDate="2027-01-31")
    card = _hub(api, p["id"])
    assert card["praDate"] == "2027-01-31"  # a default the PM may change, never locked
    assert card["erpDiff"] == [{"field": "praDate", "ours": "2027-01-31", "erp": "2026-12-15"}]
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["praDate"]}, headers=PM)
    assert r.status_code == 200
    card = _hub(api, p["id"])
    assert (card["praDate"], card["erpDiff"]) == ("2026-12-15", [])


def test_an_empty_erp_pra_date_is_not_a_difference(api, admin_conn):
    add_erp_project(admin_conn, "PRJ5", "E", pra_date=None)
    p = create_project(api, "PRJ5", "E", source="ERP", praDate="2027-01-31")
    assert _hub(api, p["id"])["erpDiff"] == []


def test_pra_date_cannot_be_cleared(api):
    p = create_project(api)
    r = api.patch(f"{BASE}/{p['id']}", json={"praDate": None}, headers=PM)
    assert r.status_code == 400
    assert _hub(api, p["id"])["praDate"] == "2099-12-31"


def test_pra_date_change_recomputes_every_registration_of_the_project(api, admin_conn):
    clock.set_fixed(date(2026, 10, 10))
    try:
        pr_sys = publish_system(api, "PRS", "PR", section("common", text_input("a")))
        p_sys = publish_system(api, "PS", "P", section("common", text_input("a")))
        p = create_project(api, praDate="2026-12-31")
        rev = add_revision(api, p["id"], "EVT0")
        pr = register(api, pr_sys["id"], p["id"], rev["id"])
        pp = register(api, p_sys["id"], p["id"])
        assert (pr["status"], pp["status"]) == ("IN_PROGRESS", "IN_PROGRESS")

        r = api.patch(f"{BASE}/{p['id']}", json={"praDate": "2026-10-01"}, headers=PM)
        assert r.status_code == 200
        for reg in (pr, pp):
            assert events(admin_conn, reg["id"])[-1] == (
                "STATUS",
                "IN_PROGRESS",
                "DONE",
                "PRA_CHANGE",
            )
        # A patch that leaves the PRA Date alone records nothing.
        api.patch(f"{BASE}/{p['id']}", json={"name": "Nine 2"}, headers=PM)
        assert events(admin_conn, pp["id"])[-1][3] == "PRA_CHANGE"
    finally:
        clock.set_fixed(None)


def test_resync_rejects_unknown_fields_and_the_nickname(api, erp):
    p = create_project(
        api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    for field in ("code", "projectName"):
        r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": [field]}, headers=PM)
        assert r.status_code == 400, field


def test_resync_refuses_the_removed_plm_project_code(api, erp):
    # Only a screen opened before the deployment can still send it (P9zr).
    p = create_project(
        api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["plmProjectCode"]}, headers=PM)
    assert r.status_code == 400
    assert r.json()["fields"][0]["reason"] == "UNKNOWN_FIELD"


def test_create_and_patch_ignore_the_removed_plm_project_code(api):
    p = create_project(api, plmProjectCode="PPC-OLD")
    r = api.patch(f"{BASE}/{p['id']}", json={"plmProjectCode": "PPC-NEW"}, headers=PM)
    assert r.status_code == 200
    assert "plmProjectCode" not in _hub(api, p["id"])


def test_erp_project_cannot_edit_what_its_erp_row_has(api, erp):
    p = create_project(
        api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    r = api.patch(f"{BASE}/{p['id']}", json={"plmName": "mine", "plmCode": "PLM-X"}, headers=PM)
    assert r.status_code == 400
    assert [f["reason"] for f in r.json()["fields"]] == ["ERP_LOCKED", "ERP_LOCKED"]
    # Sending the values it already has (the edit dialog sends all fields) is fine.
    body = {"name": "은하", "plmName": "A-Chip Platform", "plmCode": "PLM-1"}
    assert api.patch(f"{BASE}/{p['id']}", json=body, headers=PM).status_code == 200
    assert _hub(api, p["id"])["name"] == "은하"


def test_erp_project_fills_what_its_erp_row_lacks(api, admin_conn):
    add_erp_project(admin_conn, "PRJ1", "A-Chip", plm_name=None)
    p = create_project(api, "PRJ1", "A-Chip", source="ERP", plmName="A")
    r = api.patch(f"{BASE}/{p['id']}", json={"plmName": "B"}, headers=PM)
    assert r.status_code == 200
    assert _hub(api, p["id"])["plmName"] == "B"


def _project_of_a_repeated_code(api, admin_conn):
    """PRJ1 has two ERP rows (variants); ours was registered from the PLM-0013 one."""
    add_erp_project(admin_conn, "PRJ1", "A-Chip", plm_code="PLM-0012", plm_name="A")
    add_erp_project(admin_conn, "PRJ1", "Uly", plm_code="PLM-0013", plm_name="U")
    return create_project(
        api,
        "PRJ1",
        "Uly",
        source="ERP",
        productType="SOC",
        plmCode="PLM-0013",
        plmName="U",
    )


def test_hub_compares_with_the_erp_row_of_our_plm_code(api, admin_conn):
    p = _project_of_a_repeated_code(api, admin_conn)
    card = _hub(api, p["id"])
    assert card["erpDiff"] == []  # the other variant's values are not a difference
    assert card["erpRowMissing"] is False
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE DEV_ERP_PROJECT SET PLM_NAME = 'U2' WHERE PLM_CODE = 'PLM-0013'")
    admin_conn.commit()
    assert _hub(api, p["id"])["erpDiff"] == [{"field": "plmName", "ours": "U", "erp": "U2"}]
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["plmName"]}, headers=PM)
    assert r.status_code == 200
    assert _hub(api, p["id"])["plmName"] == "U2"


def test_plm_code_is_the_link_so_it_cannot_be_resynced(api, admin_conn):
    p = _project_of_a_repeated_code(api, admin_conn)
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["plmCode"]}, headers=PM)
    assert r.status_code == 400


def test_hub_says_when_no_erp_row_has_our_plm_code_and_the_pm_relinks(api, admin_conn):
    p = _project_of_a_repeated_code(api, admin_conn)
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE DEV_ERP_PROJECT SET PLM_CODE = 'PLM-NEW' WHERE PLM_CODE = 'PLM-0013'")
    admin_conn.commit()
    card = _hub(api, p["id"])
    assert card["erpRowMissing"] is True
    assert card["erpDiff"] == []
    r = api.post(f"{BASE}/{p['id']}/resync", json={"fields": ["plmName"]}, headers=PM)
    assert r.status_code == 409
    # Nothing is locked without a linked row, so the PM can enter the new PLM code.
    r = api.patch(f"{BASE}/{p['id']}", json={"plmCode": "PLM-NEW"}, headers=PM)
    assert r.status_code == 200
    assert _hub(api, p["id"])["erpRowMissing"] is False


def test_local_project_has_no_missing_erp_row(api):
    p = create_project(api, "LOCAL-1", "로컬")
    assert _hub(api, p["id"])["erpRowMissing"] is False


def test_local_project_becomes_erp_with_an_erp_plm_code(api, erp):
    local = create_project(api, "LOCAL-1", "로컬", plmName="mine")
    r = api.patch(f"{BASE}/{local['id']}", json={"plmCode": "PLM-PRJ2"}, headers=PM)
    assert (r.status_code, r.json()["source"]) == (200, "ERP")
    card = _hub(api, local["id"])
    assert (card["code"], card["name"], card["plmName"]) == ("LOCAL-1", "로컬", "mine")
    assert {d["field"] for d in card["erpDiff"]} == {"plmName", "productType"}


def test_local_project_takes_a_plm_code_another_project_uses(api, erp):
    """The PLM code is no longer a key of ours (ADR-0048); the LOCAL one becomes ERP."""
    taken = create_project(api, "PRJ2", "B", source="ERP", productType="SENSOR")
    local = create_project(api, "LOCAL-1", "로컬")
    r = api.patch(f"{BASE}/{local['id']}", json={"plmCode": "PLM-PRJ2"}, headers=PM)
    assert (r.status_code, r.json()["source"]) == (200, "ERP")
    assert _hub(api, taken["id"])["plmCode"] == _hub(api, local["id"])["plmCode"] == "PLM-PRJ2"


def test_erp_project_whose_row_is_gone_takes_a_plm_code_another_project_uses(
    api, admin_conn, erp
):
    """Nothing is locked without a row, and the PLM code is not a key of ours (ADR-0048)."""
    taken = create_project(api, "PRJ2", "B", source="ERP", productType="SENSOR")
    gone = create_project(
        api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    with admin_conn.cursor() as cur:
        cur.execute("DELETE FROM DEV_ERP_PROJECT WHERE PLM_CODE = 'PLM-1'")
    admin_conn.commit()
    r = api.patch(f"{BASE}/{gone['id']}", json={"plmCode": "PLM-PRJ2"}, headers=PM)
    assert r.status_code == 200, r.json()
    assert _hub(api, taken["id"])["plmCode"] == _hub(api, gone["id"])["plmCode"] == "PLM-PRJ2"


def test_projects_sharing_a_plm_code_compare_and_resync_on_their_own(api, admin_conn):
    add_erp_project(admin_conn, "PRJ1", "A-Chip", plm_code="PLM-0012", plm_name="A")
    a = create_project(api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-0012", plmName="A")
    b = create_project(api, "PRJ1-X", "Other", source="ERP", plmCode="PLM-0012", plmName="A")
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE DEV_ERP_PROJECT SET PLM_NAME = 'A2' WHERE PLM_CODE = 'PLM-0012'")
    admin_conn.commit()
    diff = [{"field": "plmName", "ours": "A", "erp": "A2"}]
    assert _hub(api, a["id"])["erpDiff"] == _hub(api, b["id"])["erpDiff"] == diff
    r = api.post(f"{BASE}/{a['id']}/resync", json={"fields": ["plmName"]}, headers=PM)
    assert r.status_code == 200
    assert (_hub(api, a["id"])["plmName"], _hub(api, a["id"])["erpDiff"]) == ("A2", [])
    assert (_hub(api, b["id"])["plmName"], _hub(api, b["id"])["erpDiff"]) == ("A", diff)


def test_code_change_to_a_used_code_and_nickname_is_409_with_that_project(api, erp):
    taken = create_project(
        api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    local = create_project(api, "LOCAL-1", "a-chip")
    r = api.patch(f"{BASE}/{local['id']}/code", json={"code": "PRJ1"}, headers=PM)
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "code", "reason": "IN_USE", "detail": str(taken["id"])}]


def test_code_change_to_a_used_code_with_another_nickname_is_allowed(api, erp):
    create_project(api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform")
    local = create_project(api, "LOCAL-1", "로컬")
    r = api.patch(f"{BASE}/{local['id']}/code", json={"code": "PRJ1"}, headers=PM)
    assert (r.status_code, r.json()["code"]) == (200, "PRJ1")


def test_code_change_with_a_new_nickname_checks_and_saves_the_pair(api):
    """The hub edit changes both at once: the pair is judged together (ADR-0044)."""
    create_project(api, "TWIN", "Alpha")
    p = create_project(api, "OLD", "Alpha", plmCode="LPLM-X")
    r = api.patch(f"{BASE}/{p['id']}/code", json={"code": "TWIN", "name": "Beta"}, headers=PM)
    assert (r.status_code, r.json()["code"], r.json()["name"]) == (200, "TWIN", "Beta")


def test_a_new_nickname_with_the_same_code_is_saved(api):
    """`name` goes with `code`; an unchanged code still saves the NickName (api.md)."""
    create_project(api, "TWIN", "Alpha")
    p = create_project(api, "TWIN", "Beta", plmCode="LPLM-X")
    r = api.patch(f"{BASE}/{p['id']}/code", json={"code": "TWIN", "name": "Gamma"}, headers=PM)
    assert (r.status_code, r.json()["code"], r.json()["name"]) == (200, "TWIN", "Gamma")
    r = api.patch(f"{BASE}/{p['id']}/code", json={"code": "TWIN", "name": "ALPHA"}, headers=PM)
    assert r.status_code == 409
    assert _hub(api, p["id"])["name"] == "Gamma"


def test_code_change_to_a_used_pair_saves_nothing(api):
    taken = create_project(api, "TWIN", "Alpha")
    p = create_project(api, "OLD", "Beta", plmCode="LPLM-X")
    r = api.patch(f"{BASE}/{p['id']}/code", json={"code": "TWIN", "name": "alpha"}, headers=PM)
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "code", "reason": "IN_USE", "detail": str(taken["id"])}]
    card = _hub(api, p["id"])
    assert (card["code"], card["name"]) == ("OLD", "Beta")


def test_code_change_keeps_the_source_and_is_recorded(api, admin_conn, erp):
    local = create_project(api, "LOCAL-1", "로컬")
    r = api.patch(f"{BASE}/{local['id']}/code", json={"code": "PRJ2"}, headers=PM)
    assert (r.status_code, r.json()["source"]) == (200, "LOCAL")  # ERP-ness is the PLM code
    ours = create_project(
        api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    r = api.patch(f"{BASE}/{ours['id']}/code", json={"code": "PRJ1-A"}, headers=PM)
    assert (r.status_code, r.json()["source"]) == (200, "ERP")
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT OLD_CODE, NEW_CODE, CHANGED_BY FROM R_PROJECT_CODE_HIST ORDER BY HIST_ID"
        )
        assert cur.fetchall() == [("LOCAL-1", "PRJ2", "pm01"), ("PRJ1", "PRJ1-A", "pm01")]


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
            "productType": "SOC",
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
