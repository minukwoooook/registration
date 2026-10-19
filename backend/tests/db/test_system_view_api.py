"""S12 System 기준 화면: GET /systems/{id}/registrations and /compare (spec.md → 4-1)."""

import pytest

from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    publish_system,
    put_draft,
    register,
    section,
    set_teams,
    text_input,
)

REG = "/api/v1/registrations"
SYS = "/api/v1/systems"

V1 = (
    section("common", text_input("jira", label="Jira", required=True), text_input("note")),
    section("blk", text_input("spec", label="Spec"), subcat="USER_DEFINED", name="Parts"),
)


def save(api, reg_id, changes, items=()):
    r = api.patch(
        f"{REG}/{reg_id}/values",
        json={
            "changes": changes,
            "itemsAdded": [{"sectionKey": "blk", "name": n} for n in items],
        },
        headers=PM,
    )
    assert r.status_code == 200, r.json()


def cell(key, values, item=None):
    return {"inputKey": key, "item": item, "values": values}


@pytest.fixture
def setup(api):
    s = publish_system(api, "DVFS", "PR", *V1)
    mine = create_project(api, "PRJ1", "Mine", praDate="2027-06-30")
    set_teams(api, mine["id"], "SOC_DEV")  # pm01's team
    other = create_project(api, "PRJ2", "Other", headers=ADMIN, praDate="2027-09-30")
    m0 = add_revision(api, mine["id"], "EVT0")
    m1 = add_revision(api, mine["id"], "EVT1")
    o0 = add_revision(api, other["id"], "EVT0")
    a = register(api, s["id"], mine["id"], m0["id"])["id"]
    b = register(api, s["id"], mine["id"], m1["id"])["id"]
    c = register(api, s["id"], other["id"], o0["id"])["id"]
    save(api, a, [cell("jira", ["J-A"]), cell("spec", ["/cpu"], "CPU")], ["CPU"])
    save(api, b, [cell("jira", ["J-B"])])
    save(
        api,
        c,
        [cell("jira", ["J-A"]), cell("spec", ["/cpu2"], "CPU"), cell("spec", ["/npu"], "NPU")],
        ["CPU", "NPU"],
    )
    api.patch(f"{REG}/{c}", json={"supportEnd": "2028-01-31"}, headers=PM)
    return {"system": s, "a": a, "b": b, "c": c}


def test_list_shows_every_registration_with_columns_to_pick(api, setup):
    r = api.get(f"{SYS}/{setup['system']['id']}/registrations", params={"team": "all"}, headers=PM)
    assert r.status_code == 200, r.json()
    body = r.json()
    assert body["system"] == {
        "systemId": setup["system"]["id"],
        "systemCode": "DVFS",
        "systemName": "DVFS name",
        "scope": "PR",
        "description": None,
        "owners": [],
        "latestVersionNo": 1,
    }
    # b has no Item in blk (at least 1): INCOMPLETE
    assert body["counts"] == {"IN_PROGRESS": 2, "INCOMPLETE": 1, "DONE": 0, "DEACTIVATED": 0}
    assert body["columns"] == [
        {"key": "jira", "label": "Jira", "kind": "INPUT"},
        {"key": "note", "label": "note", "kind": "INPUT"},
        {"key": "blk", "label": "Parts", "kind": "SECTION"},
    ]
    rows = {r["registrationId"]: r for r in body["rows"]}
    a, c = rows[setup["a"]], rows[setup["c"]]
    assert (a["projectDisplayName"], a["revisionName"], a["versionNo"]) == ("Mine", "EVT0", 1)
    assert (a["status"], a["missingCount"]) == ("IN_PROGRESS", 0)
    assert (a["supportStart"], a["supportEnd"], a["supportEndDefault"]) == (
        None,
        "2027-06-30",
        True,
    )
    assert a["values"] == {"jira": ["J-A"], "note": [], "blk": ["CPU"]}
    assert (c["supportEnd"], c["supportEndDefault"]) == ("2028-01-31", False)
    assert c["values"]["blk"] == ["CPU", "NPU"]


def test_list_filters_by_team_and_status(api, admin_conn, setup):
    url = f"{SYS}/{setup['system']['id']}/registrations"
    every = api.get(url, headers=PM).json()  # all teams by default
    assert sorted(r["registrationId"] for r in every["rows"]) == sorted(
        [setup["a"], setup["b"], setup["c"]]
    )
    mine = api.get(url, params={"team": "mine"}, headers=PM).json()
    assert sorted(r["registrationId"] for r in mine["rows"]) == [setup["a"], setup["b"]]
    assert sum(mine["counts"].values()) == 3  # counts ignore the filters
    api.post(f"{REG}/{setup['b']}/deactivate", headers=PM)
    off = api.get(url, params={"team": "all", "status": "DEACTIVATED"}, headers=PM).json()
    assert [r["registrationId"] for r in off["rows"]] == [setup["b"]]


def test_list_of_an_unknown_system_is_404(api):
    assert api.get(f"{SYS}/999/registrations", headers=PM).status_code == 404


def _compare(api, system_id, regs, base=None):
    params = {"regs": ",".join(map(str, regs))}
    if base is not None:
        params["base"] = base
    return api.get(f"{SYS}/{system_id}/compare", params=params, headers=PM)


def test_compare_lines_up_inputs_and_items_against_the_base(api, setup):
    r = _compare(api, setup["system"]["id"], [setup["a"], setup["c"]])
    assert r.status_code == 200, r.json()
    body = r.json()
    assert body["base"] == setup["a"]
    assert [(c["registrationId"], c["label"], c["versionNo"]) for c in body["columns"]] == [
        (setup["a"], "Mine/EVT0", 1),
        (setup["c"], "Other/EVT0", 1),
    ]
    rows = {(x["sectionKey"], x["item"], x["inputKey"]): x for x in body["rows"]}
    assert list(rows) == [
        ("common", None, "jira"),
        ("common", None, "note"),
        ("blk", "CPU", "spec"),
        ("blk", "NPU", "spec"),
    ]
    a, c = str(setup["a"]), str(setup["c"])
    jira = rows[("common", None, "jira")]
    assert (jira["label"], jira["required"], jira["sectionName"]) == ("Jira", True, "common")
    assert jira["cells"][c] == {
        "values": ["J-A"],
        "source": "USER",
        "absent": None,
        "versionNo": None,
        "diff": False,
    }
    assert rows[("blk", "CPU", "spec")]["cells"][c]["diff"] is True
    npu = rows[("blk", "NPU", "spec")]["cells"]
    assert (npu[a]["absent"], npu[c]["diff"]) == ("NO_ITEM", True)


def test_compare_marks_an_input_the_version_does_not_have(api, setup):
    sid = setup["system"]["id"]
    api.post(f"/api/v1/admin/systems/{sid}/draft", headers=ADMIN)
    v2 = (
        section(
            "common",
            text_input("jira", label="Jira v2", required=True),
            text_input("pd", label="Power"),
        ),
        V1[1],
    )
    put_draft(api, sid, *v2)
    vid = api.post(f"/api/v1/admin/systems/{sid}/draft/publish", json={}, headers=ADMIN).json()
    r = api.post(
        f"/api/v1/admin/versions/{vid['versionId']}/apply",
        json={"registrationIds": [setup["b"]]},
        headers=ADMIN,
    )
    assert r.status_code == 200, r.json()
    save(api, setup["b"], [cell("pd", ["PD"])])

    body = _compare(api, sid, [setup["a"], setup["b"]], base=setup["b"]).json()
    assert body["base"] == setup["b"]
    rows = {x["inputKey"]: x for x in body["rows"] if x["item"] is None}
    assert list(rows) == ["jira", "pd", "note"]  # the latest version's order, then the rest
    assert rows["jira"]["label"] == "Jira v2"
    assert rows["note"]["label"] == "note"  # from the latest version that has it
    pd_a = rows["pd"]["cells"][str(setup["a"])]
    assert (pd_a["absent"], pd_a["versionNo"], pd_a["diff"]) == ("NOT_IN_VERSION", 1, True)
    note_b = rows["note"]["cells"][str(setup["b"])]
    assert note_b["absent"] == "NOT_IN_VERSION"


def test_compare_with_one_registration_is_allowed(api, setup):
    body = _compare(api, setup["system"]["id"], [setup["a"]]).json()
    assert [c["registrationId"] for c in body["columns"]] == [setup["a"]]


def test_compare_rejects_registrations_of_another_system(api, setup):
    other = publish_system(api, "OTHER", "P", section("common", text_input("x")))
    p = create_project(api, "PRJ3", "Three")
    oreg = register(api, other["id"], p["id"])["id"]
    assert _compare(api, setup["system"]["id"], [setup["a"], oreg]).status_code == 400
    assert _compare(api, setup["system"]["id"], []).status_code == 400
    assert _compare(api, setup["system"]["id"], [setup["a"]], base=oreg).status_code == 400
