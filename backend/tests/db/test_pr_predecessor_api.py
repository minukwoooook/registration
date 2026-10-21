"""A PR predecessor of a P System: guidance only, judged in every Revision of the Project.

spec.md → PR 선행 → P 후행; api.md → 등록 입력 폼 `predecessors`.
"""

import pytest

from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    create_system,
    publish_system,
    register,
    section,
    text_input,
)

SYS = "/api/v1/admin/systems"


def preds(api, system_id: int, *pred_ids: int) -> None:
    r = api.put(
        f"{SYS}/{system_id}/predecessors", json={"systemIds": list(pred_ids)}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()


def common():
    return section("common", text_input("x"))


@pytest.fixture
def w(api):
    pom = publish_system(api, "POM", "PR", common())
    portal = publish_system(api, "PORTAL", "P", common())
    preds(api, portal["id"], pom["id"])
    p = create_project(api, "PRJ7", "Seven")
    e1 = add_revision(api, p["id"], "EVT1")
    e2 = add_revision(api, p["id"], "EVT2")
    return {"pom": pom, "portal": portal, "p": p, "e1": e1, "e2": e2}


def form_preds(api, reg_id) -> list[dict]:
    r = api.get(f"/api/v1/registrations/{reg_id}/form", headers=PM)
    assert r.status_code == 200, r.json()
    return r.json()["predecessors"]


def test_the_form_lists_the_pr_predecessor_per_revision(api, w):
    pom1 = register(api, w["pom"]["id"], w["p"]["id"], w["e1"]["id"])
    portal = register(api, w["portal"]["id"], w["p"]["id"])
    [got] = form_preds(api, portal["id"])
    assert (got["scope"], got["registrationId"], got["status"]) == ("PR", None, None)
    assert got["revisions"] == [
        {
            "revisionId": w["e1"]["id"],
            "revisionName": "EVT1",
            "registrationId": pom1["id"],
            "status": pom1["status"],
        },
        {
            "revisionId": w["e2"]["id"],
            "revisionName": "EVT2",
            "registrationId": None,
            "status": None,
        },
    ]


def test_the_new_form_and_candidates_list_it_the_same_way(api, w):
    register(api, w["pom"]["id"], w["p"]["id"], w["e2"]["id"])
    r = api.get(
        f"/api/v1/systems/{w['portal']['id']}/new-form?projectId={w['p']['id']}", headers=PM
    )
    assert r.status_code == 200, r.json()
    [got] = r.json()["predecessors"]
    assert [x["registrationId"] is not None for x in got["revisions"]] == [False, True]
    r = api.get(f"/api/v1/projects/{w['p']['id']}/system-candidates", headers=PM)
    [portal] = [c for c in r.json() if c["code"] == "PORTAL"]
    [cand] = portal["predecessors"]
    assert [x["revisionName"] for x in cand["revisions"]] == ["EVT1", "EVT2"]
    assert cand["registrationId"] is None


def hub(api, project_id) -> dict:
    r = api.get(f"/api/v1/projects/{project_id}/hub", headers=PM)
    assert r.status_code == 200, r.json()
    return r.json()


def reasons(cell) -> list[tuple]:
    return [(x["kind"], x.get("successors")) for x in cell.get("recommend") or []]


def test_the_hub_asks_for_the_pr_predecessor_where_it_is_missing(api, w):
    register(api, w["portal"]["id"], w["p"]["id"])
    # POM in no Revision yet: a recommendedOnly row with both Revisions
    [row] = [r for r in hub(api, w["p"]["id"])["recommendedOnly"] if r["name"] == "POM name"]
    want = [("PREDECESSOR_OF_REGISTERED", ["PORTAL name"])]
    assert {k: reasons(c) for k, c in row["cells"].items()} == {
        str(w["e1"]["id"]): want,
        str(w["e2"]["id"]): want,
    }
    register(api, w["pom"]["id"], w["p"]["id"], w["e1"]["id"])
    [row] = [r for r in hub(api, w["p"]["id"])["revisionMatrix"] if r["name"] == "POM name"]
    assert reasons(row["cells"][str(w["e2"]["id"])]) == want
    # an alarm-free recommendation: S1 counts no 추가 필요 for it
    r = api.get("/api/v1/overview?view=project&team=all", headers=PM)
    [prj] = [x for x in r.json()["rows"] if x["projectId"] == w["p"]["id"]]
    assert prj["counts"]["dueSoon"] == 0


def test_the_portal_is_recommended_once_pom_is_in_any_revision(api, w):
    register(api, w["pom"]["id"], w["p"]["id"], w["e2"]["id"])
    [portal] = [c for c in hub(api, w["p"]["id"])["commonSystems"] if c["name"] == "PORTAL name"]
    assert [x["kind"] for x in portal["recommend"]] == ["SUCCESSOR_OF_REGISTERED"]


def test_an_unpublished_or_unused_predecessor_is_unavailable(api, w):
    y = create_system(api, "Y", "P")  # never published
    preds(api, w["portal"]["id"], w["pom"]["id"], y["id"])
    api.patch(f"{SYS}/{w['pom']['id']}", json={"use": False}, headers=ADMIN)
    portal = register(api, w["portal"]["id"], w["p"]["id"])
    got = {p["name"]: p for p in form_preds(api, portal["id"])}
    assert (got["POM name"]["available"], got["POM name"]["unavailableReason"]) == (
        False,
        "NOT_IN_USE",
    )
    assert (got["Y name"]["available"], got["Y name"]["unavailableReason"]) == (
        False,
        "NOT_PUBLISHED",
    )
