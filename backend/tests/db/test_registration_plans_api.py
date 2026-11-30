"""Registration plans: the unregistered predecessors to register first, in order.

spec.md → 선행 System 순차 등록; api.md → POST /registration-plans.
"""

import pytest

from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    create_system,
    events,
    publish_system,
    register,
    section,
    text_input,
)

PLANS = "/api/v1/registration-plans"
SYS = "/api/v1/admin/systems"


def preds(api, system_id: int, *pred_ids: int) -> None:
    r = api.put(
        f"{SYS}/{system_id}/predecessors", json={"systemIds": list(pred_ids)}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()


def common():
    return section("common", text_input("x"))


@pytest.fixture
def chain(api):
    z = publish_system(api, "Z", "P", common())
    a = publish_system(api, "A", "PR", common())
    b = publish_system(api, "B", "PR", common())
    preds(api, a["id"], z["id"])
    preds(api, b["id"], a["id"])
    p = create_project(api, "PRJ5", "Five")
    rev = add_revision(api, p["id"], "EVT1")
    return {"z": z, "a": a, "b": b, "p": p, "rev": rev}


def plan(api, system_id, project_id, revision_id=None):
    body = {"systemId": system_id, "projectId": project_id, "revisionId": revision_id}
    r = api.post(PLANS, json=body, headers=PM)
    assert r.status_code == 200, r.json()
    return r.json()


def steps(out) -> list[tuple]:
    return [(s["systemName"], s["revisionId"]) for s in out["steps"]]


def test_every_unregistered_ancestor_comes_first_in_order(api, chain):
    c = chain
    out = plan(api, c["b"]["id"], c["p"]["id"], c["rev"]["id"])
    assert steps(out) == [("Z name", None), ("A name", c["rev"]["id"]), ("B name", c["rev"]["id"])]
    assert out["unavailable"] == []


def test_a_registered_predecessor_is_skipped_but_not_its_ancestors(api, chain):
    c = chain
    register(api, c["a"]["id"], c["p"]["id"], c["rev"]["id"])
    out = plan(api, c["b"]["id"], c["p"]["id"], c["rev"]["id"])
    assert steps(out) == [("Z name", None), ("B name", c["rev"]["id"])]


def test_a_deactivated_predecessor_counts_as_registered(api, chain):
    c = chain
    z = register(api, c["z"]["id"], c["p"]["id"])["id"]
    api.post(f"/api/v1/registrations/{z}/deactivate", headers=PM)
    out = plan(api, c["b"]["id"], c["p"]["id"], c["rev"]["id"])
    assert steps(out) == [("A name", c["rev"]["id"]), ("B name", c["rev"]["id"])]


def test_unpublished_or_unused_predecessors_are_unavailable(api, chain):
    c = chain
    y = create_system(api, "Y", "P")  # never published
    api.patch(f"{SYS}/{c['z']['id']}", json={"use": False}, headers=ADMIN)
    preds(api, c["a"]["id"], c["z"]["id"], y["id"])
    out = plan(api, c["a"]["id"], c["p"]["id"], c["rev"]["id"])
    assert steps(out) == [("A name", c["rev"]["id"])]
    assert [(u["systemName"], u["reason"]) for u in out["unavailable"]] == [
        ("Y name", "NOT_PUBLISHED"),
        ("Z name", "NOT_IN_USE"),
    ]


def test_a_pr_target_needs_its_revision(api, chain):
    c = chain
    body = {"systemId": c["b"]["id"], "projectId": c["p"]["id"], "revisionId": None}
    r = api.post(PLANS, json=body, headers=PM)
    assert (r.status_code, r.json()["message"]) == (400, "Check what you're adding")


def test_a_predecessor_step_is_created_with_origin_predecessor(api, admin_conn, chain):
    c = chain
    z = register(api, c["z"]["id"], c["p"]["id"], origin="PREDECESSOR")["id"]
    assert events(admin_conn, z)[0] == ("CREATE", None, "PREDECESSOR", "CREATE")
    r = api.post(
        "/api/v1/registrations",
        json={
            "systemId": c["a"]["id"],
            "projectId": c["p"]["id"],
            "revisionId": c["rev"]["id"],
            "origin": "DEFAULT_SYS",
        },
        headers=PM,
    )
    assert r.status_code == 400  # only MANUAL or PREDECESSOR from the screen


# --- PR predecessor → P successor (spec.md → PR 선행 → P 후행) --------------------------------


@pytest.fixture
def portal(api):
    pom = publish_system(api, "POM", "PR", common())
    portal = publish_system(api, "PORTAL", "P", common())
    preds(api, portal["id"], pom["id"])
    p = create_project(api, "PRJ6", "Six")
    return {"pom": pom, "portal": portal, "p": p}


def test_a_p_target_asks_its_pr_predecessor_in_every_revision_without_one(api, portal):
    c = portal
    e1 = add_revision(api, c["p"]["id"], "EVT1")["id"]
    e2 = add_revision(api, c["p"]["id"], "EVT2")["id"]
    out = plan(api, c["portal"]["id"], c["p"]["id"])
    assert steps(out) == [("POM name", e1), ("POM name", e2), ("PORTAL name", None)]
    assert out["noRevision"] == []
    register(api, c["pom"]["id"], c["p"]["id"], e1)
    assert steps(plan(api, c["portal"]["id"], c["p"]["id"])) == [
        ("POM name", e2),
        ("PORTAL name", None),
    ]
    register(api, c["pom"]["id"], c["p"]["id"], e2)
    assert steps(plan(api, c["portal"]["id"], c["p"]["id"])) == [("PORTAL name", None)]


def test_without_revisions_the_pr_predecessor_is_named_not_asked(api, portal):
    c = portal
    out = plan(api, c["portal"]["id"], c["p"]["id"])
    assert steps(out) == [("PORTAL name", None)]
    assert out["noRevision"] == [{"systemId": c["pom"]["id"], "systemName": "POM name"}]


def test_a_pr_target_asks_a_pr_predecessor_past_a_p_one_in_its_revision_only(api, portal):
    c = portal
    y = publish_system(api, "Y", "PR", common())
    preds(api, y["id"], c["portal"]["id"])
    add_revision(api, c["p"]["id"], "EVT1")
    e2 = add_revision(api, c["p"]["id"], "EVT2")["id"]
    out = plan(api, y["id"], c["p"]["id"], e2)
    assert steps(out) == [("POM name", e2), ("PORTAL name", None), ("Y name", e2)]
