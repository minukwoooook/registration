"""Predecessors, Input links in Drafts, dependents, graph.

spec.md → 선후행 관계, 선행 Input 연결.
"""

from tests.db.helpers import (
    ADMIN,
    PM,
    create_system,
    publish_system,
    put_draft,
    section,
    text_input,
)

BASE = "/api/v1/admin/systems"


def put_preds(api, system_id: int, *pred_ids: int):
    return api.put(
        f"{BASE}/{system_id}/predecessors", json={"systemIds": list(pred_ids)}, headers=ADMIN
    )


def reasons(r) -> list[tuple]:
    return [(f.get("reason"), f.get("detail")) for f in r.json()["fields"]]


def link(source: str, system: str = "JIRA", mode: str = "LINK") -> dict:
    return {"mode": mode, "systemCode": system, "inputKey": source}


def jira(api):
    return publish_system(api, "JIRA", "P", section("common", text_input("out_path")))


# --- predecessor list ------------------------------------------------------------------------


def test_put_and_get_predecessors(api):
    a = create_system(api, "A", "P")
    z = create_system(api, "Z", "P")
    b = create_system(api, "B", "PR")
    r = put_preds(api, b["id"], z["id"], a["id"])
    assert r.status_code == 200, r.json()
    got = api.get(f"{BASE}/{b['id']}/predecessors", headers=ADMIN).json()
    assert [(p["systemCode"], p["scope"]) for p in got["predecessors"]] == [("A", "P"), ("Z", "P")]
    assert api.get(f"{BASE}/{b['id']}/predecessors", headers=PM).status_code == 403


def test_self_and_cycles_are_409(api):
    a = create_system(api, "A", "PR")
    b = create_system(api, "B", "PR")
    assert reasons(put_preds(api, a["id"], a["id"])) == [("SELF", "A")]
    assert put_preds(api, b["id"], a["id"]).status_code == 200
    r = put_preds(api, a["id"], b["id"])
    assert (r.status_code, reasons(r)) == (409, [("CYCLE", "B")])


def test_a_pr_system_may_precede_a_p_system(api):
    # Guidance only (spec.md → PR 선행 → P 후행): the pair is allowed, Input links are not.
    pom = create_system(api, "POM", "PR")
    portal = create_system(api, "PORTAL", "P")
    r = put_preds(api, portal["id"], pom["id"])
    assert r.status_code == 200, r.json()
    assert [p["systemCode"] for p in r.json()["predecessors"]] == ["POM"]


def test_unknown_predecessor_is_400(api):
    a = create_system(api, "A", "PR")
    r = put_preds(api, a["id"], 999999)
    assert (r.status_code, reasons(r)) == (400, [("UNKNOWN_SYSTEM", "999999")])


# --- links in the Draft ----------------------------------------------------------------------


def test_a_draft_link_is_stored_and_read_back(api):
    j = jira(api)
    b = create_system(api, "B", "PR")
    put_preds(api, b["id"], j["id"])
    r = put_draft(api, b["id"], section("common", text_input("path", reuse=link("out_path"))))
    assert r.status_code == 200, r.json()
    draft = api.get(f"{BASE}/{b['id']}/draft", headers=ADMIN).json()
    reuse = draft["sections"][0]["inputs"][0]["reuse"]
    assert reuse == {**link("out_path"), "systemName": "JIRA name"}
    assert [c["kind"] for c in draft["changes"]] == ["SECTION_ADDED", "INPUT_ADDED"]


def test_a_required_link_to_an_optional_source_is_warned_not_refused(api):
    j = publish_system(
        api,
        "JIRA",
        "P",
        section("common", text_input("out_path"), text_input("key", required=True)),
    )
    b = create_system(api, "B", "PR")
    put_preds(api, b["id"], j["id"])
    r = put_draft(
        api,
        b["id"],
        section(
            "common",
            text_input("path", required=True, reuse=link("out_path")),
            text_input("k", required=True, reuse=link("key")),
        ),
    )
    assert r.status_code == 200, r.json()
    warned = [
        {
            "sectionKey": "common",
            "inputKey": "path",
            "reason": "LINK_SOURCE_OPTIONAL",
            "detail": "JIRA.out_path",
        }
    ]
    assert r.json()["warnings"] == warned
    assert api.get(f"{BASE}/{b['id']}/draft", headers=ADMIN).json()["warnings"] == warned
    r = api.post(f"{BASE}/{b['id']}/draft/publish", json={}, headers=ADMIN)
    assert (r.status_code, r.json()["warnings"]) == (200, warned)


def test_a_link_to_an_unlisted_system_or_unknown_input_is_409(api):
    jira(api)
    b = create_system(api, "B", "PR")
    r = put_draft(api, b["id"], section("common", text_input("path", reuse=link("out_path"))))
    assert (r.status_code, reasons(r)) == (409, [("PRED_NOT_LISTED", "JIRA.out_path")])


def test_a_link_source_must_be_in_the_latest_published_version(api):
    j = jira(api)
    api.post(f"{BASE}/{j['id']}/draft", headers=ADMIN)
    put_draft(api, j["id"], section("common", text_input("out_path"), text_input("draft_only")))
    b = create_system(api, "B", "PR")
    put_preds(api, b["id"], j["id"])
    r = put_draft(api, b["id"], section("common", text_input("p", reuse=link("draft_only"))))
    assert (r.status_code, reasons(r)) == (409, [("SOURCE_NOT_FOUND", "JIRA.draft_only")])


def test_a_linked_predecessor_cannot_be_removed(api):
    j = jira(api)
    b = create_system(api, "B", "PR")
    put_preds(api, b["id"], j["id"])
    put_draft(api, b["id"], section("common", text_input("path", reuse=link("out_path"))))
    r = put_preds(api, b["id"])
    assert (r.status_code, reasons(r)) == (409, [("LINK_IN_USE", "path")])


# --- who depends on whom ---------------------------------------------------------------------


def test_dependents_and_graph(api):
    j = jira(api)
    b = create_system(api, "B", "PR")
    put_preds(api, b["id"], j["id"])
    put_draft(api, b["id"], section("common", text_input("path", reuse=link("out_path"))))
    got = api.get(f"{BASE}/{j['id']}/dependents", headers=ADMIN).json()
    assert [s["systemCode"] for s in got["successors"]] == ["B"]
    assert got["references"] == [
        {
            "systemId": b["id"],
            "systemCode": "B",
            "systemName": "B name",
            "version": "Draft",
            "inputKey": "path",
            "sourceInputKey": "out_path",
            "mode": "LINK",
        }
    ]
    graph = api.get("/api/v1/admin/graph", headers=ADMIN).json()
    nodes = {n["systemCode"]: n for n in graph["nodes"]}
    assert (nodes["JIRA"]["published"], nodes["B"]["published"]) == (True, False)
    assert graph["edges"] == [
        {
            "from": j["id"],
            "to": b["id"],
            "links": [{"inputKey": "path", "sourceInputKey": "out_path", "mode": "LINK"}],
        }
    ]


# --- System delete and Scope change ----------------------------------------------------------


def test_a_referenced_system_cannot_be_deleted_but_a_successor_can(api):
    a = create_system(api, "A", "P")
    b = create_system(api, "B", "PR")
    put_preds(api, b["id"], a["id"])
    r = api.delete(f"{BASE}/{a['id']}", headers=ADMIN)
    assert (r.status_code, reasons(r)) == (409, [("PREDECESSOR_OF", "B")])
    assert api.delete(f"{BASE}/{b['id']}", headers=ADMIN).status_code == 204
    assert api.delete(f"{BASE}/{a['id']}", headers=ADMIN).status_code == 204


def test_scope_change_may_make_a_pr_to_p_pair_without_links(api):
    a = create_system(api, "A", "PR")
    b = create_system(api, "B", "PR")
    put_preds(api, b["id"], a["id"])
    r = api.patch(f"{BASE}/{b['id']}", json={"scope": "P"}, headers=ADMIN)
    assert r.status_code == 200, r.json()


def test_scope_change_may_not_make_a_pr_to_p_link(api):
    # Either side may move: the successor to P, or the predecessor to PR.
    a = publish_system(api, "A", "PR", section("common", text_input("out_path")))
    b = create_system(api, "B", "PR")
    put_preds(api, b["id"], a["id"])
    put_draft(api, b["id"], section("common", text_input("path", reuse=link("out_path", "A"))))
    r = api.patch(f"{BASE}/{b['id']}", json={"scope": "P"}, headers=ADMIN)
    assert (r.status_code, reasons(r)) == (409, [("SCOPE_MISMATCH", "A.out_path")])

    c = publish_system(api, "C", "P", section("common", text_input("out_path")))
    e = create_system(api, "E", "P")
    put_preds(api, e["id"], c["id"])
    put_draft(api, e["id"], section("common", text_input("path", reuse=link("out_path", "C"))))
    r = api.patch(f"{BASE}/{c['id']}", json={"scope": "PR"}, headers=ADMIN)
    assert (r.status_code, reasons(r)) == (409, [("SCOPE_MISMATCH", "C.out_path")])


def test_a_p_system_cannot_link_to_a_pr_predecessor(api):
    pom = publish_system(api, "POM", "PR", section("common", text_input("owner")))
    portal = create_system(api, "PORTAL", "P")
    put_preds(api, portal["id"], pom["id"])
    r = put_draft(
        api, portal["id"], section("common", text_input("owner", reuse=link("owner", "POM")))
    )
    assert (r.status_code, reasons(r)) == (409, [("LINK_PR_TO_P", "POM.owner")])
