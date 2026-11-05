"""Bulk apply of a new System Version, and RETIRED versions (spec.md → 버전 관리, 일괄 적용).

ADR-0008: applying moves the version pointer only; values stay (an Input the new version drops
keeps its value, shown with IN_VERSION_YN='N').
"""

import pytest

from app import clock
from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    create_query,
    events,
    publish_system,
    put_draft,
    register,
    section,
    text_input,
)

REG = "/api/v1/registrations"
SYS = "/api/v1/admin/systems"
VER = "/api/v1/admin/versions"


@pytest.fixture(autouse=True)
def _real_clock():
    yield
    clock.set_fixed(None)


def static_default(key: str, value: str, **kw) -> dict:
    attrs = [
        {"key": "default_source", "values": ["STATIC"]},
        {"key": "default_value", "values": [value]},
    ]
    return text_input(key, attrs=attrs, **kw)


def sql_checkbox(key: str, query_id: int) -> dict:
    attrs = [
        {"key": "action_type", "values": ["SQL"]},
        {"key": "action_query_id", "values": [str(query_id)]},
    ]
    return {"inputKey": key, "type": "CHECKBOX", "label": key, "attrs": attrs}


def link(system: str, source: str) -> dict:
    return {"mode": "LINK", "systemCode": system, "inputKey": source}


def new_version(api, system_id: int, *sections) -> dict:
    r = api.post(f"{SYS}/{system_id}/draft", headers=ADMIN)
    assert r.status_code == 201, r.json()
    r = put_draft(api, system_id, *sections)
    assert r.status_code == 200, r.json()
    r = api.post(f"{SYS}/{system_id}/draft/publish", json={}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    return r.json()


def versions(api, system_id: int) -> dict[int, str]:
    rows = api.get(f"{SYS}/{system_id}/versions", headers=ADMIN).json()
    return {v["versionNo"]: v["state"] for v in rows if v["versionNo"] is not None}


def preview(api, version_id: int, *from_ids: int):
    return api.post(
        f"{VER}/{version_id}/apply-preview", json={"fromVersionIds": list(from_ids)}, headers=ADMIN
    )


def apply(api, version_id: int, *reg_ids: int):
    return api.post(
        f"{VER}/{version_id}/apply", json={"registrationIds": list(reg_ids)}, headers=ADMIN
    )


def save(api, reg_id: int, *changes):
    r = api.patch(f"{REG}/{reg_id}/values", json={"changes": list(changes)}, headers=PM)
    assert r.status_code == 200, r.json()
    return r.json()


def reason(kind, key, values=(), section="common", item=None):
    return {
        "kind": kind,
        "sectionKey": section,
        "inputKey": key,
        "item": item,
        "values": list(values),
    }


def cell(key, values, item=None):
    return {"inputKey": key, "item": item, "values": values}


def form(api, reg_id: int) -> dict:
    return api.get(f"{REG}/{reg_id}/form", headers=PM).json()


def form_value(api, reg_id: int, key: str):
    v = next((v for v in form(api, reg_id)["values"] if v["inputKey"] == key), None)
    return {"values": v["values"], "source": v["source"]} if v else None


V1 = section("common", text_input("a", required=True), text_input("old"))
V2 = section(
    "common",
    text_input("a", required=True),
    static_default("pd", "PD_MAIN", required=True),
    text_input("spec", required=True),
)


@pytest.fixture
def setup(api):
    """System S (v1) with three Registrations: IN_PROGRESS, INCOMPLETE, DONE."""
    s = publish_system(api, "S", "PR", V1)
    p = create_project(api, "PRJ1", "One")
    revs = [add_revision(api, p["id"], n) for n in ("EVT0", "EVT1", "EVT2")]
    regs = [register(api, s["id"], p["id"], r["id"]) for r in revs]
    save(api, regs[0]["id"], cell("a", ["x"]), cell("old", ["keep"]))
    save(api, regs[2]["id"], cell("a", ["z"]))
    api.patch(f"{REG}/{regs[2]['id']}", json={"supportEnd": "2026-01-31"}, headers=PM)
    v1 = s["latestVersionId"]
    v2 = new_version(api, s["id"], V2)
    return {"system": s, "v1": v1, "v2": v2["versionId"], "regs": [r["id"] for r in regs]}


def test_preview_shows_current_and_after_status_without_writing(api, admin_conn, setup):
    r = preview(api, setup["v2"], setup["v1"])
    assert r.status_code == 200, r.json()
    body = r.json()
    assert body["versionNo"] == 2
    by_reg = {i["registrationId"]: i for i in body["items"]}
    ip, inc, done = (by_reg[i] for i in setup["regs"])
    assert (ip["revisionName"], ip["fromVersionNo"]) == ("EVT0", 1)
    assert (ip["currentStatus"], ip["currentMissing"]) == ("IN_PROGRESS", 0)
    assert (ip["afterStatus"], ip["afterMissing"]) == ("INCOMPLETE", 1)
    assert ip["defaultsFilled"] == 1
    assert ip["selectedByDefault"] is True
    assert ip["reasons"] == [
        reason("DEFAULT_FILLED", "pd", ["PD_MAIN"]),
        reason("MISSING_ADDED", "spec"),
    ]
    assert (inc["currentStatus"], inc["afterStatus"], inc["afterMissing"]) == (
        "INCOMPLETE",
        "INCOMPLETE",
        2,
    )
    assert inc["selectedByDefault"] is True
    assert done["currentStatus"] == done["afterStatus"] == "DONE"
    assert done["selectedByDefault"] is False
    # nothing written: still v1, no default value
    assert form_value(api, setup["regs"][0], "pd") is None
    assert versions(api, setup["system"]["id"]) == {1: "PUBLISHED", 2: "PUBLISHED"}


def test_preview_reports_a_resolved_missing_field(api, setup):
    v3 = new_version(api, setup["system"]["id"], section("common", text_input("a")))
    by_reg = {
        i["registrationId"]: i for i in preview(api, v3["versionId"], setup["v1"]).json()["items"]
    }
    inc = by_reg[setup["regs"][1]]
    assert inc["reasons"] == [reason("MISSING_RESOLVED", "a")]
    assert inc["afterStatus"] == "IN_PROGRESS"


def test_apply_moves_the_version_fills_defaults_and_keeps_dropped_values(api, admin_conn, setup):
    reg = setup["regs"][0]
    r = apply(api, setup["v2"], reg)
    assert r.status_code == 200, r.json()
    assert r.json() == {"applied": 1, "retired": []}

    head = form(api, reg)["registration"]
    assert head["versionNo"] == 2
    assert (head["status"], head["missingCount"]) == ("INCOMPLETE", 1)
    assert form_value(api, reg, "pd") == {"values": ["PD_MAIN"], "source": "DEFAULT"}
    assert events(admin_conn, reg)[-2:] == [
        ("VERSION", "v1", "v2", "VERSION_APPLY"),
        ("STATUS", "IN_PROGRESS", "INCOMPLETE", "VERSION_APPLY"),
    ]
    with admin_conn.cursor() as cur:
        cur.execute("SELECT VALUE_TEXT, IN_VERSION_YN FROM R_V_REG_VALUE WHERE INPUT_KEY = 'old'")
        assert cur.fetchall() == [("keep", "N")]


def test_old_version_retires_when_its_last_registration_moves(api, setup):
    r = apply(api, setup["v2"], *setup["regs"])
    assert r.json() == {"applied": 3, "retired": [1]}
    assert versions(api, setup["system"]["id"]) == {1: "RETIRED", 2: "PUBLISHED"}


def test_only_the_latest_published_version_can_be_applied(api, setup):
    new_version(api, setup["system"]["id"], V2)
    assert apply(api, setup["v2"], setup["regs"][0]).status_code == 409
    assert preview(api, setup["v2"], setup["v1"]).status_code == 409


def test_apply_rejects_registrations_already_on_it_or_of_another_system(api, setup):
    assert apply(api, setup["v2"], setup["regs"][0]).status_code == 200
    assert apply(api, setup["v2"], setup["regs"][0]).status_code == 400
    other = publish_system(api, "OTHER", "PR", section("common", text_input("a")))
    p = create_project(api, "PRJ2", "Two")
    rev = add_revision(api, p["id"], "EVT0")
    oreg = register(api, other["id"], p["id"], rev["id"])
    assert apply(api, setup["v2"], oreg["id"]).status_code == 400


def test_preview_rejects_versions_of_another_system(api, setup):
    other = publish_system(api, "OTHER", "PR", section("common", text_input("a")))
    assert preview(api, setup["v2"], other["latestVersionId"]).status_code == 400


def test_bulk_apply_is_admin_only(api, setup):
    r = api.post(f"{VER}/{setup['v2']}/apply", json={"registrationIds": setup["regs"]}, headers=PM)
    assert r.status_code == 403


def test_a_checked_checkbox_stays_checked_without_rerunning_its_action(api):
    ok = create_query(api, "ACTION", "SELECT 'OK' STATUS, 'ok' MESSAGE FROM DUAL")
    fail = create_query(api, "ACTION", "SELECT 'FAIL' STATUS, 'no' MESSAGE FROM DUAL")
    s = publish_system(api, "S", "P", section("common", sql_checkbox("chk", ok)))
    p = create_project(api, "PRJ1", "One")
    reg = register(api, s["id"], p["id"])["id"]
    save(api, reg, cell("chk", ["Y"]))
    v2 = new_version(api, s["id"], section("common", sql_checkbox("chk", fail)))
    assert apply(api, v2["versionId"], reg).status_code == 200
    assert form_value(api, reg, "chk")["values"] == ["Y"]


def test_a_version_that_only_groups_inputs_applies_without_touching_values_or_status(api):
    s = publish_system(
        api, "S", "P", section("common", text_input("a", required=True), text_input("b"))
    )
    p = create_project(api, "PRJ1", "One")
    reg = register(api, s["id"], p["id"])["id"]
    save(api, reg, cell("a", ["x"]))
    grouped = section("common", text_input("a", required=True, inputGroup="Env"), text_input("b"))
    grouped["inputs"].reverse()  # b (Common) first, then the Env block
    v2 = new_version(api, s["id"], grouped)
    assert [c["kind"] for c in v2["changes"]] == [
        "INPUT_GROUP_CHANGED",
        "DISPLAY_CHANGED",
        "DISPLAY_CHANGED",
    ]
    assert apply(api, v2["versionId"], reg).status_code == 200
    got = form(api, reg)
    assert (got["registration"]["versionNo"], got["registration"]["status"]) == (2, "IN_PROGRESS")
    assert form_value(api, reg, "a") == {"values": ["x"], "source": "USER"}
    assert [(i["inputKey"], i["inputGroup"]) for i in got["sections"][0]["inputs"]] == [
        ("b", None),
        ("a", "Env"),
    ]


def test_a_version_that_only_changes_item_guidance_applies_without_touching_values(api):
    ud = section("ud", text_input("jql", required=True), subcat="USER_DEFINED", name="Dashboards")
    s = publish_system(api, "S", "P", section("common"), ud)
    p = create_project(api, "PRJ1", "One")
    reg = register(api, s["id"], p["id"])["id"]
    r = api.patch(
        f"/api/v1/registrations/{reg}/values",
        json={
            "changes": [{"inputKey": "jql", "item": "버그", "values": ["project = A"]}],
            "itemsAdded": [{"sectionKey": "ud", "name": "버그"}],
        },
        headers=PM,
    )
    assert r.status_code == 200, r.json()
    v2 = new_version(api, s["id"], section("common"), {**ud, "itemLabel": "Dashboard"})
    assert [(c["kind"], c["sectionKey"]) for c in v2["changes"]] == [("DISPLAY_CHANGED", "ud")]
    assert apply(api, v2["versionId"], reg).status_code == 200
    got = form(api, reg)
    assert (got["registration"]["versionNo"], got["registration"]["status"]) == (2, "IN_PROGRESS")
    ud_form = next(s for s in got["sections"] if s["sectionKey"] == "ud")
    assert ud_form["itemLabel"] == "Dashboard"
    assert [i["name"] for i in got["items"]] == ["버그"]


def test_apply_syncs_links_of_the_moved_registration_and_its_successors(api):
    z = publish_system(api, "Z", "P", section("common", text_input("out"), text_input("out2")))
    body = {"systemCode": "A", "systemName": "A", "scope": "P", "systemGroup": "Core"}
    a = api.post(SYS, json=body, headers=ADMIN).json()
    api.put(f"{SYS}/{a['id']}/predecessors", json={"systemIds": [z["id"]]}, headers=ADMIN)
    assert (
        put_draft(
            api,
            a["id"],
            section("common", text_input("got", required=True, reuse=link("Z", "out"))),
        ).status_code
        == 200
    )
    api.post(f"{SYS}/{a['id']}/draft/publish", json={}, headers=ADMIN)
    p = create_project(api, "PRJ1", "One")
    zreg = register(api, z["id"], p["id"])["id"]
    save(api, zreg, cell("out", ["/o"]), cell("out2", ["/o2"]))
    areg = register(api, a["id"], p["id"])
    assert areg["status"] == "IN_PROGRESS"

    # Z v2 drops `out`: A's link breaks once Z moves to v2
    zv2 = new_version(api, z["id"], section("common", text_input("out2")))
    assert apply(api, zv2["versionId"], zreg).status_code == 200
    head = form(api, areg["id"])["registration"]
    assert (head["status"], head["missingCount"]) == ("INCOMPLETE", 1)

    # A v2 gains a Link to out2: filled from Z on apply
    av2 = new_version(
        api,
        a["id"],
        section("common", text_input("got2", required=True, reuse=link("Z", "out2"))),
    )
    assert apply(api, av2["versionId"], areg["id"]).status_code == 200
    assert form_value(api, areg["id"], "got2") == {"values": ["/o2"], "source": "LINK"}
    assert form(api, areg["id"])["registration"]["status"] == "IN_PROGRESS"


def test_publishing_retires_an_old_version_nobody_follows(api):
    s = publish_system(api, "S", "PR", V1)
    new_version(api, s["id"], V2)
    assert versions(api, s["id"]) == {1: "RETIRED", 2: "PUBLISHED"}


def test_deleting_a_revision_with_the_last_old_registration_retires_the_version(
    api, admin_conn, setup
):
    apply(api, setup["v2"], setup["regs"][0], setup["regs"][1])
    with admin_conn.cursor() as cur:
        cur.execute("SELECT REVISION_ID FROM R_REGISTRATION WHERE REG_ID = :r", r=setup["regs"][2])
        (rev_id,) = cur.fetchone()
    assert api.delete(f"/api/v1/revisions/{rev_id}", headers=ADMIN).status_code == 204
    assert versions(api, setup["system"]["id"]) == {1: "RETIRED", 2: "PUBLISHED"}


def test_deleting_the_last_registration_of_an_old_version_retires_it(api, setup):
    apply(api, setup["v2"], setup["regs"][0], setup["regs"][1])
    r = api.delete(f"{REG}/{setup['regs'][2]}", headers=ADMIN)
    assert r.status_code == 204
    assert versions(api, setup["system"]["id"]) == {1: "RETIRED", 2: "PUBLISHED"}
