"""Recommendations in the hub (S3) and the System candidates (S4).

spec.md → 추천, Project 허브; api.md → GET /projects/{id}/hub, system-candidates.
"""

from datetime import date

import pytest

from app import clock
from tests.db.helpers import (
    ADMIN,
    PM,
    add_erp_project,
    add_product_types,
    add_revision,
    create_project,
    publish_system,
    register,
    section,
    text_input,
)

SYS = "/api/v1/admin/systems"


@pytest.fixture(autouse=True)
def _setup(admin_conn):
    add_product_types(admin_conn, "SOC", "SENSOR")
    clock.set_fixed(date(2026, 5, 1))
    yield
    clock.set_fixed(None)


def common():
    return section("common", text_input("x"))


def preds(api, system_id, *pred_ids):
    r = api.put(
        f"{SYS}/{system_id}/predecessors", json={"systemIds": list(pred_ids)}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()


@pytest.fixture
def world(api, admin_conn):
    """JIRA (P) → DVFS (PR) → POWER (PR); LIB (P) is a SoC default added after the Project;
    PERF (PR) has rule SoC ML2 [14]. A-Chip (SoC): EVT0, EVT1 (ML2 05-11, 10 days left)."""
    add_erp_project(admin_conn, "PRA", "A-Chip", milestones=[("EVT1", "ML2", "2026-05-11")])
    s = {
        c: publish_system(api, c, sc, common())
        for c, sc in [("JIRA", "P"), ("DVFS", "PR"), ("POWER", "PR"), ("LIB", "P")]
    }
    s["PERF"] = publish_system(api, "PERF", "PR", section("common", text_input("x", required=True)))
    preds(api, s["DVFS"]["id"], s["JIRA"]["id"])
    preds(api, s["POWER"]["id"], s["DVFS"]["id"])
    r = api.post(
        f"{SYS}/{s['PERF']['id']}/alarm-rules",
        json={"productType": "SOC", "milestone": "ML2", "days": [14]},
        headers=ADMIN,
    )
    assert r.status_code == 201
    p = create_project(
        api, "PRA", "A-Chip", source="ERP", productType="SOC", praDate="2026-07-22"
    )
    evt0 = add_revision(api, p["id"], "EVT0")
    evt1 = add_revision(api, p["id"], "EVT1")
    api.put(f"{SYS}/{s['LIB']['id']}/default-ptypes", json={"productTypes": ["SOC"]}, headers=ADMIN)
    jira = register(api, s["JIRA"]["id"], p["id"])
    dvfs = register(api, s["DVFS"]["id"], p["id"], evt0["id"])
    return {"s": s, "p": p, "evt0": evt0, "evt1": evt1, "jira": jira, "dvfs": dvfs}


def hub(api, project_id):
    r = api.get(f"/api/v1/projects/{project_id}/hub", headers=PM)
    assert r.status_code == 200, r.json()
    return r.json()


def kinds(cell) -> list[str]:
    return [x["kind"] for x in cell.get("recommend") or []]


def test_hub_common_systems_add_recommended_p_systems(api, world):
    out = hub(api, world["p"]["id"])
    chips = {c["name"]: c for c in out["commonSystems"]}
    assert chips["JIRA name"]["registrationId"] == world["jira"]["id"]
    assert chips["LIB name"]["registrationId"] is None
    assert kinds(chips["LIB name"]) == ["DEFAULT_SYSTEM"]


def test_hub_matrix_row_has_recommended_cells_and_predecessors(api, world):
    out = hub(api, world["p"]["id"])
    rows = {r["name"]: r for r in out["revisionMatrix"]}
    dvfs = rows["DVFS name"]
    assert dvfs["predecessors"] == ["JIRA name"]
    assert dvfs["cells"][str(world["evt0"]["id"])]["registrationId"] == world["dvfs"]["id"]
    # a registered predecessor recommends no successor (POWER, DVFS in EVT1)
    assert not dvfs["cells"].get(str(world["evt1"]["id"]), {}).get("recommend")
    assert "POWER name" not in {r["name"] for r in out["recommendedOnly"]}


def test_hub_asks_for_the_missing_predecessor_of_a_registered_successor(api, world):
    register(api, world["s"]["POWER"]["id"], world["p"]["id"], world["evt1"]["id"])
    rows = {r["name"]: r for r in hub(api, world["p"]["id"])["revisionMatrix"]}
    evt1 = rows["DVFS name"]["cells"][str(world["evt1"]["id"])]
    assert evt1["registrationId"] is None
    assert evt1["recommend"] == [
        {
            "kind": "PREDECESSOR_OF_REGISTERED",
            "milestone": None,
            "milestoneDate": None,
            "daysLeft": None,
            "successors": ["POWER name"],
        }
    ]


def test_hub_recommended_only_holds_pr_systems_registered_nowhere(api, world):
    out = hub(api, world["p"]["id"])
    only = {r["name"]: r for r in out["recommendedOnly"]}
    assert set(only) == {"PERF name"}
    perf = only["PERF name"]["cells"][str(world["evt1"]["id"])]
    assert perf["daysLeft"] == 10
    assert perf["recommend"][0] == {
        "kind": "ALARM_DUE",
        "milestone": "ML2",
        "milestoneDate": "2026-05-11",
        "daysLeft": 10,
        "successors": [],
    }


def test_hub_marks_default_systems(api, world):
    api.put(
        f"{SYS}/{world['s']['DVFS']['id']}/default-ptypes",
        json={"productTypes": ["SOC"]},
        headers=ADMIN,
    )
    rows = {r["name"]: r for r in hub(api, world["p"]["id"])["revisionMatrix"]}
    assert rows["DVFS name"]["defaultSystem"] is True


def test_hub_incomplete_cell_gets_days_left(api, world):
    reg = register(api, world["s"]["PERF"]["id"], world["p"]["id"], world["evt1"]["id"])
    assert reg["status"] == "INCOMPLETE"
    rows = {r["name"]: r for r in hub(api, world["p"]["id"])["revisionMatrix"]}
    cell = rows["PERF name"]["cells"][str(world["evt1"]["id"])]
    assert (cell["registrationId"], cell["daysLeft"]) == (reg["id"], 10)
    dvfs = rows["DVFS name"]["cells"][str(world["evt0"]["id"])]
    assert dvfs.get("daysLeft") is None


def test_closed_project_has_no_recommendation(api, world):
    api.patch(f"/api/v1/projects/{world['p']['id']}", json={"status": "CLOSED"}, headers=PM)
    out = hub(api, world["p"]["id"])
    assert [c["name"] for c in out["commonSystems"]] == ["JIRA name"]
    assert out["recommendedOnly"] == []


def test_close_suggested_after_the_pra_date(api, world):
    assert hub(api, world["p"]["id"])["project"]["closeSuggested"] is False
    clock.set_fixed(date(2026, 7, 23))
    assert hub(api, world["p"]["id"])["project"]["closeSuggested"] is True


# --- S4 candidates ---------------------------------------------------------------------------


def candidates(api, project_id, revision_id=None):
    q = f"?revisionId={revision_id}" if revision_id else ""
    r = api.get(f"/api/v1/projects/{project_id}/system-candidates{q}", headers=PM)
    assert r.status_code == 200, r.json()
    return {c["name"]: c for c in r.json()}


def test_candidates_carry_reasons_for_the_revision(api, world):
    register(api, world["s"]["POWER"]["id"], world["p"]["id"], world["evt1"]["id"])
    got = candidates(api, world["p"]["id"], world["evt1"]["id"])
    assert kinds(got["DVFS name"]) == ["PREDECESSOR_OF_REGISTERED"]
    assert kinds(got["PERF name"]) == ["ALARM_DUE"] and got["PERF name"]["daysLeft"] == 10
    assert kinds(got["LIB name"]) == ["DEFAULT_SYSTEM"]
    assert kinds(got["JIRA name"]) == []
    # EVT0 has DVFS but no POWER: nothing to ask either way
    got = candidates(api, world["p"]["id"], world["evt0"]["id"])
    assert kinds(got["POWER name"]) == []


def test_candidates_without_revision_merge_pr_reasons(api, world):
    register(api, world["s"]["POWER"]["id"], world["p"]["id"], world["evt1"]["id"])
    got = candidates(api, world["p"]["id"])
    assert kinds(got["DVFS name"]) == ["PREDECESSOR_OF_REGISTERED"]
    assert got["PERF name"]["daysLeft"] == 10
    # the merged alarm keeps the date of the Revision it came from (EVT1 ML2)
    assert got["PERF name"]["recommend"][0]["milestoneDate"] == "2026-05-11"


def test_candidates_show_predecessor_registrations(api, world):
    got = candidates(api, world["p"]["id"], world["evt0"]["id"])
    assert got["POWER name"]["predecessors"] == [
        {
            "systemId": world["s"]["DVFS"]["id"],
            "name": "DVFS name",
            "description": None,
            "scope": "PR",
            "available": True,
            "unavailableReason": None,
            "registrationId": world["dvfs"]["id"],
            "status": world["dvfs"]["status"],
            "missingCount": world["dvfs"]["missingCount"],
            "revisions": None,
        }
    ]
    got = candidates(api, world["p"]["id"], world["evt1"]["id"])
    assert got["POWER name"]["predecessors"][0]["registrationId"] is None


def test_candidates_carry_the_system_group(api, admin_conn):
    p = create_project(api)
    publish_system(api, "NET", "P", common(), group="Infra")
    loose = publish_system(api, "OLD", "P", common())
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = NULL WHERE SYSTEM_ID = :s", s=loose["id"]
        )
    admin_conn.commit()
    got = candidates(api, p["id"])
    assert (got["NET name"]["group"], got["OLD name"]["group"]) == ("Infra", None)
