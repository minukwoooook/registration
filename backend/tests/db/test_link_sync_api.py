"""Link / Prefill sync across Registrations, in the same transaction as the write that caused it.

spec.md → 선행 Input 연결 (Link / Prefill), Registration Status (필수 Link Input), 삭제;
ADR-0010. Chain used throughout: Z (P) → A (PR) → B (PR).
"""

import pytest

from app.services import registrations as registrations_service
from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    events,
    publish_system,
    register,
    section,
    text_input,
)

REG = "/api/v1/registrations"
SYS = "/api/v1/admin/systems"


def link(system: str, source: str, mode: str = "LINK") -> dict:
    return {"mode": mode, "systemCode": system, "inputKey": source}


def preds(api, system_id: int, *pred_ids: int) -> None:
    r = api.put(
        f"{SYS}/{system_id}/predecessors", json={"systemIds": list(pred_ids)}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()


def publish_linked(api, code: str, scope: str, pred_ids: list[int], *sections) -> dict:
    """Like publish_system, but sets the predecessors before the Draft is saved."""
    body = {"systemCode": code, "systemName": code, "scope": scope, "systemGroup": "Core"}
    r = api.post(SYS, json=body, headers=ADMIN)
    s = r.json()
    preds(api, s["id"], *pred_ids)
    r = api.put(f"{SYS}/{s['id']}/draft", json={"sections": list(sections)}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    r = api.post(f"{SYS}/{s['id']}/draft/publish", json={}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    return s


@pytest.fixture
def chain(api):
    z = publish_system(api, "Z", "P", section("common", text_input("out_path")))
    a = publish_linked(
        api,
        "A",
        "PR",
        [z["id"]],
        section(
            "common",
            text_input("a_path", required=True, reuse=link("Z", "out_path")),
            text_input("a_note", reuse=link("Z", "out_path", "PREFILL")),
            text_input("a_opt", reuse=link("Z", "out_path")),  # an optional Link
        ),
    )
    b = publish_linked(
        api,
        "B",
        "PR",
        [a["id"]],
        section("common", text_input("b_path", required=True, reuse=link("A", "a_path"))),
    )
    p = create_project(api, "PRJ6", "Six")
    revs = [add_revision(api, p["id"], n) for n in ("EVT0", "EVT1")]
    return {"z": z, "a": a, "b": b, "p": p, "revs": revs}


def save(api, reg_id, *changes, headers=PM, status=200):
    r = api.patch(f"{REG}/{reg_id}/values", json={"changes": list(changes)}, headers=headers)
    assert r.status_code == status, r.json()
    return r.json()


def change(key, values, item=None):
    return {"inputKey": key, "item": item, "values": values}


def form(api, reg_id) -> dict:
    return api.get(f"{REG}/{reg_id}/form", headers=PM).json()


def values(api, reg_id) -> dict:
    return {
        (v["inputKey"], v["item"]): (v["values"], v["source"]) for v in form(api, reg_id)["values"]
    }


def status(api, reg_id) -> tuple:
    f = form(api, reg_id)["registration"]
    return f["status"], f["missingCount"]


# --- filling a new Registration --------------------------------------------------------------


def test_a_new_successor_takes_link_and_prefill_values(api, chain):
    c = chain
    z = register(api, c["z"]["id"], c["p"]["id"], changes=[change("out_path", ["/z"])])
    a = register(api, c["a"]["id"], c["p"]["id"], c["revs"][0]["id"])
    assert values(api, a["id"]) == {
        ("a_path", None): (["/z"], "LINK"),
        ("a_note", None): (["/z"], "PREFILL"),
        ("a_opt", None): (["/z"], "LINK"),
    }
    assert (a["status"], a["missingCount"]) == ("IN_PROGRESS", 0)
    got = form(api, a["id"])
    assert got["predecessors"] == [
        {
            "systemId": c["z"]["id"],
            "name": "Z name",
            "description": None,
            "scope": "P",
            "available": True,
            "unavailableReason": None,
            "registrationId": z["id"],
            "status": "IN_PROGRESS",
            "revisions": None,
        }
    ]
    inputs = {i["inputKey"]: i for i in got["sections"][0]["inputs"]}
    assert inputs["a_path"]["reuse"] == {**link("Z", "out_path"), "systemName": "Z name"}


def test_without_a_predecessor_a_required_link_is_a_predecessor_cause(api, chain):
    c = chain
    a = register(api, c["a"]["id"], c["p"]["id"], c["revs"][0]["id"])
    assert (a["status"], a["missingCount"]) == ("INCOMPLETE", 1)
    got = form(api, a["id"])
    assert got["missing"] == [
        {
            "sectionKey": "common",
            "inputKey": "a_path",
            "item": None,
            "cause": "PREDECESSOR",
            "detail": "PRED_EMPTY",
        }
    ]
    assert {(i["inputKey"], i["detail"]) for i in got["linkIssues"]} == {
        ("a_path", "PRED_EMPTY"),
        ("a_opt", "PRED_EMPTY"),  # shown, but not counted
    }


def test_a_link_issue_names_the_predecessor_to_fix(api, chain):
    c = chain
    rev0, rev1 = (r["id"] for r in c["revs"])
    a = register(api, c["a"]["id"], c["p"]["id"], rev0)
    b = register(api, c["b"]["id"], c["p"]["id"], rev0)
    issue = next(i for i in form(api, a["id"])["linkIssues"] if i["inputKey"] == "a_path")
    assert (issue["predecessorSystemId"], issue["predecessorRegistrationId"]) == (
        c["z"]["id"],
        None,  # Z is not registered yet: register it (S4)
    )
    z = register(api, c["z"]["id"], c["p"]["id"])  # registered, but out_path stays empty
    issue = next(i for i in form(api, a["id"])["linkIssues"] if i["inputKey"] == "a_path")
    assert (issue["detail"], issue["predecessorRegistrationId"]) == ("PRED_EMPTY", z["id"])
    # PR → PR: the predecessor of the same Revision
    register(api, c["a"]["id"], c["p"]["id"], rev1)
    (issue,) = form(api, b["id"])["linkIssues"]
    assert (issue["predecessorSystemId"], issue["predecessorRegistrationId"]) == (
        c["a"]["id"],
        a["id"],
    )


def test_a_predecessor_created_later_fills_existing_successors(api, admin_conn, chain):
    c = chain
    a0 = register(api, c["a"]["id"], c["p"]["id"], c["revs"][0]["id"])["id"]
    a1 = register(api, c["a"]["id"], c["p"]["id"], c["revs"][1]["id"])["id"]
    z = register(api, c["z"]["id"], c["p"]["id"], changes=[change("out_path", ["/z"])])
    assert z["linkedUpdated"] == 2  # P → PR: every Revision gets the value
    for a in (a0, a1):
        assert values(api, a)[("a_path", None)] == (["/z"], "LINK")
        assert status(api, a) == ("IN_PROGRESS", 0)
        assert events(admin_conn, a)[-1] == ("STATUS", "INCOMPLETE", "IN_PROGRESS", "LINK_CHANGE")


# --- propagation -----------------------------------------------------------------------------


def test_a_change_cascades_down_the_chain_with_history(api, admin_conn, chain):
    c = chain
    z = register(api, c["z"]["id"], c["p"]["id"], changes=[change("out_path", ["/z"])])["id"]
    a = register(api, c["a"]["id"], c["p"]["id"], c["revs"][1]["id"])["id"]
    b = register(api, c["b"]["id"], c["p"]["id"], c["revs"][1]["id"])["id"]
    assert values(api, b)[("b_path", None)] == (["/z"], "LINK")

    out = save(api, z, change("out_path", ["/z2"]))
    assert out["linkedUpdated"] == 2  # A and, through it, B
    assert values(api, a)[("a_path", None)] == (["/z2"], "LINK")
    assert values(api, a)[("a_note", None)] == (["/z"], "PREFILL")  # Prefill is not followed
    assert values(api, b)[("b_path", None)] == (["/z2"], "LINK")
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT OLD_VALUE, NEW_VALUE, VALUE_SOURCE, CHANGED_BY FROM R_REG_VALUE_HIST"
            " WHERE REG_ID = :r ORDER BY HIST_ID",
            r=b,
        )
        assert cur.fetchall()[-1] == ("/z", "/z2", "LINK", "pm01")


def test_emptying_the_predecessor_empties_the_link(api, chain):
    c = chain
    z = register(api, c["z"]["id"], c["p"]["id"], changes=[change("out_path", ["/z"])])["id"]
    a = register(api, c["a"]["id"], c["p"]["id"], c["revs"][0]["id"])["id"]
    save(api, z, change("out_path", []))
    assert ("a_path", None) not in values(api, a)
    assert values(api, a)[("a_note", None)] == (["/z"], "PREFILL")
    assert status(api, a) == ("INCOMPLETE", 1)


def test_a_prefill_edited_by_the_user_is_never_overwritten(api, chain):
    c = chain
    a = register(api, c["a"]["id"], c["p"]["id"], c["revs"][0]["id"])["id"]
    save(api, a, change("a_note", ["mine"]))
    z = register(api, c["z"]["id"], c["p"]["id"], changes=[change("out_path", ["/z"])])["id"]
    save(api, z, change("out_path", ["/z2"]))
    assert values(api, a)[("a_note", None)] == (["mine"], "USER")


def test_copy_skips_links_and_prefills_that_have_a_predecessor_value(api, chain):
    c = chain
    register(api, c["z"]["id"], c["p"]["id"], changes=[change("out_path", ["/z"])])
    a0 = register(api, c["a"]["id"], c["p"]["id"], c["revs"][0]["id"])["id"]
    a1 = register(api, c["a"]["id"], c["p"]["id"], c["revs"][1]["id"])["id"]
    save(api, a1, change("a_note", ["mine"]))
    r = api.post(f"{REG}/{a0}/copy-preview", json={"sourceId": a1}, headers=PM)
    assert r.status_code == 200, r.json()
    assert r.json()["changes"] == []
    assert r.json()["skipped"] == [
        {"inputKey": "a_path", "item": None, "reason": "LINK"},
        {"inputKey": "a_note", "item": None, "reason": "PREFILL"},
        {"inputKey": "a_opt", "item": None, "reason": "LINK"},
    ]


def test_copy_takes_a_prefill_without_a_predecessor_value(api, chain):
    c = chain
    a0 = register(api, c["a"]["id"], c["p"]["id"], c["revs"][0]["id"])["id"]
    a1 = register(api, c["a"]["id"], c["p"]["id"], c["revs"][1]["id"])["id"]
    save(api, a1, change("a_note", ["mine"]))
    r = api.post(f"{REG}/{a0}/copy-preview", json={"sourceId": a1}, headers=PM)
    assert [(x["inputKey"], x["values"]) for x in r.json()["changes"]] == [("a_note", ["mine"])]


def test_a_link_input_cannot_be_written(api, chain):
    c = chain
    a = register(api, c["a"]["id"], c["p"]["id"], c["revs"][0]["id"])["id"]
    out = save(api, a, change("a_path", ["x"]), status=400)
    assert out["fields"] == [{"inputKey": "a_path", "item": None, "reason": "READ_ONLY"}]


def test_a_failing_sync_rolls_the_whole_save_back(api, chain, monkeypatch):
    c = chain
    z = register(api, c["z"]["id"], c["p"]["id"], changes=[change("out_path", ["/z"])])["id"]
    a = register(api, c["a"]["id"], c["p"]["id"], c["revs"][0]["id"])["id"]
    real = registrations_service.recompute

    def failing(conn, reg_id, reason, *args, **kw):
        if reason == "LINK_CHANGE":
            raise RuntimeError("boom")
        return real(conn, reg_id, reason, *args, **kw)

    monkeypatch.setattr(registrations_service, "recompute", failing)
    with pytest.raises(RuntimeError):
        api.patch(f"{REG}/{z}/values", json={"changes": [change("out_path", ["/z2"])]}, headers=PM)
    monkeypatch.undo()
    assert values(api, z)[("out_path", None)] == (["/z"], "USER")
    assert values(api, a)[("a_path", None)] == (["/z"], "LINK")


# --- deactivate / delete the predecessor -----------------------------------------------------


def test_deactivating_a_predecessor_breaks_the_link_until_reactivated(api, admin_conn, chain):
    c = chain
    register(api, c["z"]["id"], c["p"]["id"], changes=[change("out_path", ["/z"])])
    a = register(api, c["a"]["id"], c["p"]["id"], c["revs"][0]["id"])["id"]
    b = register(api, c["b"]["id"], c["p"]["id"], c["revs"][0]["id"])["id"]
    api.post(f"{REG}/{a}/deactivate", headers=PM)
    assert status(api, b) == ("INCOMPLETE", 1)
    assert values(api, b)[("b_path", None)] == (["/z"], "LINK")  # the copy is kept
    assert form(api, b)["missing"][0]["detail"] == "PRED_DEACTIVATED"
    assert events(admin_conn, b)[-1] == ("STATUS", "IN_PROGRESS", "INCOMPLETE", "PRED_DEACTIVATE")
    api.post(f"{REG}/{a}/reactivate", headers=PM)
    assert status(api, b) == ("IN_PROGRESS", 0)
    assert events(admin_conn, b)[-1] == ("STATUS", "INCOMPLETE", "IN_PROGRESS", "PRED_REACTIVATE")


def test_deleting_a_predecessor_lists_and_breaks_its_successors(api, admin_conn, chain):
    c = chain
    z = register(api, c["z"]["id"], c["p"]["id"], changes=[change("out_path", ["/z"])])["id"]
    a0 = register(api, c["a"]["id"], c["p"]["id"], c["revs"][0]["id"])["id"]
    a1 = register(api, c["a"]["id"], c["p"]["id"], c["revs"][1]["id"])["id"]
    dry = api.delete(f"{REG}/{z}", params={"dryRun": "true"}, headers=ADMIN).json()
    assert [
        (s["registrationId"], s["systemName"], s["revisionName"]) for s in dry["successors"]
    ] == [
        (a0, "A", "EVT0"),
        (a1, "A", "EVT1"),
    ]
    assert api.delete(f"{REG}/{z}", headers=ADMIN).status_code == 204
    assert values(api, a0)[("a_path", None)] == (["/z"], "LINK")
    assert status(api, a0) == ("INCOMPLETE", 1)
    assert events(admin_conn, a0)[-1] == ("STATUS", "IN_PROGRESS", "INCOMPLETE", "PRED_DELETE")


# --- Items -----------------------------------------------------------------------------------


def test_item_to_item_links_match_names_and_follow_item_changes(api):
    ud = "USER_DEFINED"
    x = publish_system(
        api, "X", "PR", section("common"), section("ud", text_input("spec"), subcat=ud)
    )
    y = publish_linked(
        api,
        "Y",
        "PR",
        [x["id"]],
        section("common"),
        section("ud", text_input("spec", required=True, reuse=link("X", "spec")), subcat=ud),
    )
    p = create_project(api, "PRJ8", "Eight")
    rev = add_revision(api, p["id"], "EVT0")
    xr = register(
        api, x["id"], p["id"], rev["id"], itemsAdded=[{"sectionKey": "ud", "name": "CPU"}]
    )
    yr = register(
        api,
        y["id"],
        p["id"],
        rev["id"],
        itemsAdded=[{"sectionKey": "ud", "name": "CPU"}, {"sectionKey": "ud", "name": "NPU"}],
    )["id"]
    save(api, xr["id"], change("spec", ["cpu.yaml"], "CPU"))
    assert values(api, yr) == {("spec", "CPU"): (["cpu.yaml"], "LINK")}
    assert status(api, yr) == ("INCOMPLETE", 1)  # NPU has no predecessor Item

    r = api.patch(
        f"{REG}/{xr['id']}/values",
        json={
            "itemsAdded": [{"sectionKey": "ud", "name": "NPU"}],
            "changes": [change("spec", ["npu.yaml"], "NPU")],
        },
        headers=PM,
    )
    assert r.status_code == 200, r.json()
    assert values(api, yr)[("spec", "NPU")] == (["npu.yaml"], "LINK")
    api.patch(
        f"{REG}/{xr['id']}/values",
        json={"itemsRemoved": [{"sectionKey": "ud", "name": "CPU"}]},
        headers=PM,
    )
    assert ("spec", "CPU") not in values(api, yr)  # the predecessor Item is gone: no value
