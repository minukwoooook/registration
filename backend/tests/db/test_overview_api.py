"""S1 Project System 현황: GET /overview.

spec.md → Project System 현황 페이지; api.md → GET /overview.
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
    add_user,
    create_project,
    publish_system,
    register,
    section,
    set_teams,
    text_input,
)

SYS = "/api/v1/admin/systems"
PM2 = {"X-User-Id": "pm02"}


@pytest.fixture(autouse=True)
def _setup(admin_conn):
    add_product_types(admin_conn, "SOC")
    add_user(admin_conn, "pm02", "VERIFY")
    clock.set_fixed(date(2026, 5, 1))
    yield
    clock.set_fixed(None)


@pytest.fixture
def world(api, admin_conn):
    """A-Chip (pm01's team, SoC, PRA 07-22, EVT0, EVT1 with ML2 05-11):
    JIRA (P) IN_PROGRESS, BUS (P) INCOMPLETE, PERF (PR, rule ML2 [14]) unregistered.
    B-Sensor (pm02's team): JIRA IN_PROGRESS."""
    add_erp_project(admin_conn, "PRA", "A-Chip", milestones=[("EVT1", "ML2", "2026-05-11")])
    jira = publish_system(api, "JIRA", "P", section("common", text_input("x")))
    bus = publish_system(api, "BUS", "P", section("common", text_input("x", required=True)))
    perf = publish_system(api, "PERF", "PR", section("common", text_input("x")))
    r = api.post(
        f"{SYS}/{perf['id']}/alarm-rules",
        json={"productType": "SOC", "milestone": "ML2", "days": [14]},
        headers=ADMIN,
    )
    assert r.status_code == 201
    a = create_project(api, "PRA", "A-Chip", source="ERP", productType="SOC", praDate="2026-07-22")
    set_teams(api, a["id"], "SOC_DEV")
    evt0 = add_revision(api, a["id"], "EVT0")
    evt1 = add_revision(api, a["id"], "EVT1")
    register(api, jira["id"], a["id"])
    bus_reg = register(api, bus["id"], a["id"])
    b = create_project(api, "PRB", "B-Sensor", headers=PM2)
    set_teams(api, b["id"], "VERIFY")
    register(api, jira["id"], b["id"], headers=PM2)
    return {
        "a": a,
        "b": b,
        "evt0": evt0,
        "evt1": evt1,
        "jira": jira,
        "bus": bus,
        "perf": perf,
        "bus_reg": bus_reg,
    }


def overview(api, headers=PM, **params):
    r = api.get("/api/v1/overview", params=params, headers=headers)
    assert r.status_code == 200, r.json()
    return r.json()


def test_project_rows_default_to_all_teams_ongoing(api, world):
    assert [r["code"] for r in overview(api)["rows"]] == ["PRA", "PRB"]


def test_my_team_rows(api, world):
    out = overview(api, team="mine")
    assert [r["code"] for r in out["rows"]] == ["PRA"]
    row = out["rows"][0]
    assert row["displayName"] == "A-Chip"
    assert row["plmName"] == "Platform"
    assert row["productType"] == "SOC"
    assert (row["revisionCount"], row["praDate"]) == (2, "2026-07-22")
    assert row["counts"] == {
        "registered": 2,
        "inProgress": 1,
        "incomplete": 1,
        "addNeeded": 1,
    }


def test_team_and_status_filters(api, world):
    api.patch(f"/api/v1/projects/{world['a']['id']}", json={"status": "CLOSED"}, headers=PM)
    assert overview(api, team="mine")["rows"] == []
    assert [r["code"] for r in overview(api, team="mine", status="all")["rows"]] == ["PRA"]


def test_search_matches_code_names_and_any_alias(api, world):
    api.put(
        f"/api/v1/projects/{world['b']['id']}/aliases",
        json={"aliases": [{"teamCode": "VERIFY", "alias": "비센서"}]},
        headers=ADMIN,
    )
    api.patch(f"/api/v1/projects/{world['b']['id']}", json={"plmName": "B 플랫폼"}, headers=PM)
    assert [r["code"] for r in overview(api, team="all", q="b 플랫")["rows"]] == ["PRB"]
    assert [r["code"] for r in overview(api, team="all", q="센서")["rows"]] == ["PRB"]
    assert [r["code"] for r in overview(api, team="all", q="pra")["rows"]] == ["PRA"]
    assert [r["code"] for r in overview(api, team="all", q="chip")["rows"]] == ["PRA"]


def test_display_name_is_the_viewers_team_alias(api, world):
    api.put(
        f"/api/v1/projects/{world['b']['id']}/aliases",
        json={"aliases": [{"teamCode": "VERIFY", "alias": "비센서"}]},
        headers=ADMIN,
    )
    assert overview(api, team="mine", headers=PM2)["rows"][0]["displayName"] == "비센서"


def test_alerts_list_due_cells_of_the_team_filter(api, world):
    # BUS is INCOMPLETE without an alarm: the table shows it, the alert bar does not
    alerts = overview(api, team="mine")["alerts"]
    assert alerts == [
        {
            "kind": "DUE_SOON",
            "projectId": world["a"]["id"],
            "revisionId": world["evt1"]["id"],
            "systemId": world["perf"]["id"],
            "registrationId": None,
            "label": "A-Chip/EVT1 · PERF name",
            "missingCount": None,
            "daysLeft": 10,
            "successors": [],
            "target": {"screen": "S4"},
        },
    ]
    assert overview(api, team="mine", headers=PM2)["alerts"] == []
    assert overview(api, headers=PM2)["alerts"] == alerts  # all teams: every ongoing Project


def preds(api, system_id: int, *pred_ids: int) -> None:
    r = api.put(
        f"{SYS}/{system_id}/predecessors", json={"systemIds": list(pred_ids)}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()


def test_a_missing_predecessor_counts_as_add_needed_and_alerts(api, world):
    # DV (P) is the predecessor of the registered BUS: missing at Project level, no alarm
    dv = publish_system(api, "DV", "P", section("common", text_input("x")))
    preds(api, world["bus"]["id"], dv["id"])
    out = overview(api, team="mine")
    assert out["rows"][0]["counts"]["addNeeded"] == 2  # PERF's alarm + DV
    assert out["alerts"][-1] == {
        "kind": "MISSING_PREDECESSOR",
        "projectId": world["a"]["id"],
        "revisionId": None,
        "systemId": dv["id"],
        "registrationId": None,
        "label": "A-Chip · DV name",
        "missingCount": None,
        "daysLeft": None,
        "successors": ["BUS name"],
        "target": {"screen": "S4"},
    }
    rows = {r["name"]: r for r in overview(api, view="system", team="mine")["systemRows"]}
    assert rows["DV name"]["counts"]["addNeeded"] == 1


def test_an_alarm_and_a_missing_predecessor_in_one_cell_count_once(api, world):
    # SIM (PR) in EVT1 needs PERF in EVT1, where PERF's alarm is also due
    sim = publish_system(api, "SIM", "PR", section("common", text_input("x")))
    preds(api, sim["id"], world["perf"]["id"])
    register(api, sim["id"], world["a"]["id"], world["evt1"]["id"])
    out = overview(api, team="mine")
    assert out["rows"][0]["counts"]["addNeeded"] == 1
    assert [(a["kind"], a["systemId"]) for a in out["alerts"]] == [
        ("DUE_SOON", world["perf"]["id"])
    ]
    rows = {r["name"]: r for r in overview(api, view="system", team="mine")["systemRows"]}
    assert rows["PERF name"]["counts"]["addNeeded"] == 1


def test_alerts_put_dated_items_first_then_missing_predecessors(api, world):
    # BUS gets an alarm (ML2 in EVT1, 10 days), so its 입력 필요 joins PERF's due cell
    r = api.post(
        f"{SYS}/{world['bus']['id']}/alarm-rules",
        json={"productType": "SOC", "milestone": "ML2", "days": [14]},
        headers=ADMIN,
    )
    assert r.status_code == 201
    zed = publish_system(api, "ZED", "P", section("common", text_input("x")))
    dv = publish_system(api, "DV", "P", section("common", text_input("x")))
    preds(api, world["bus"]["id"], zed["id"], dv["id"])
    alerts = overview(api, team="mine")["alerts"]
    assert [(a["kind"], a["label"], a["daysLeft"]) for a in alerts] == [
        ("INCOMPLETE", "A-Chip · BUS name", 10),
        ("DUE_SOON", "A-Chip/EVT1 · PERF name", 10),
        ("MISSING_PREDECESSOR", "A-Chip · DV name", None),
        ("MISSING_PREDECESSOR", "A-Chip · ZED name", None),
    ]


def test_alerts_ignore_the_status_filter_and_search(api, world):
    alerts = overview(api)["alerts"]
    assert overview(api, status="all", q="sensor")["alerts"] == alerts
    api.patch(f"/api/v1/projects/{world['a']['id']}", json={"status": "CLOSED"}, headers=PM)
    assert overview(api, status="all")["alerts"] == []  # ongoing Projects only


def test_system_filter_narrows_rows_and_adds_a_column(api, world):
    out = overview(api, team="all", system=str(world["perf"]["id"]))
    assert [r["code"] for r in out["rows"]] == ["PRA"]  # recommended there
    cells = out["rows"][0]["systemColumn"]["cells"]
    assert [(c["revisionName"], c["registrationId"], c["daysLeft"]) for c in cells] == [
        ("EVT1", None, 10)
    ]
    out = overview(api, team="all", system=str(world["jira"]["id"]))
    assert [r["code"] for r in out["rows"]] == ["PRA", "PRB"]
    cell = out["rows"][0]["systemColumn"]["cells"][0]
    assert (cell["revisionName"], cell["status"]) == (None, "IN_PROGRESS")


def test_system_view_rows_and_chips(api, world):
    out = overview(api, view="system", team="all")
    assert out["rows"] == []
    rows = {r["name"]: r for r in out["systemRows"]}
    assert set(rows) == {"JIRA name", "BUS name", "PERF name"}
    jira = rows["JIRA name"]
    assert jira["counts"]["inProgress"] == 2
    assert [(c["displayName"], c["status"]) for c in jira["chips"]] == [
        ("A-Chip", "IN_PROGRESS"),
        ("B-Sensor", "IN_PROGRESS"),
    ]
    perf = rows["PERF name"]
    assert perf["counts"] == {
        "inProgress": 0,
        "incomplete": 0,
        "done": 0,
        "deactivated": 0,
        "addNeeded": 1,
    }
    chip = perf["chips"][0]
    assert (chip["revisionName"], chip["registrationId"], chip["daysLeft"]) == ("EVT1", None, 10)
    assert chip["recommend"][0]["kind"] == "ALARM_DUE"


def _default(api, *system_ids: int):
    """SOC's Default Systems, set after A-Chip exists: it is recommended there, not registered."""
    r = api.put(
        "/api/v1/admin/product-types/SOC/defaults",
        json={"systemIds": list(system_ids)},
        headers=ADMIN,
    )
    assert r.status_code == 200, r.json()


def test_a_default_only_cell_is_no_chip_and_keeps_no_project(api, world, admin_conn):
    # S1 shows only 추가 필요 of the unregistered cells (spec.md → Project System 현황 페이지)
    lib = publish_system(api, "LIB", "P", section("common", text_input("x")))
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = 'Lib' WHERE SYSTEM_ID = :s", s=lib["id"]
        )
    admin_conn.commit()
    _default(api, lib["id"])
    assert "LIB name" not in {r["name"] for r in overview(api, view="system")["systemRows"]}
    assert overview(api, system=lib["id"])["rows"] == []
    assert overview(api, systemGroup="Lib")["rows"] == []

    # registered in B-Sensor: the row is there, with B-Sensor's chip only
    register(api, lib["id"], world["b"]["id"], headers=PM2)
    rows = {r["name"]: r for r in overview(api, view="system")["systemRows"]}
    assert [c["displayName"] for c in rows["LIB name"]["chips"]] == ["B-Sensor"]
    out = overview(api, system=lib["id"])
    assert [r["code"] for r in out["rows"]] == ["PRB"]


def test_a_default_cell_with_a_due_alarm_stays_a_chip(api, world):
    # PERF (PR) is a Default System: EVT0 is only that, EVT1 also has the alarm
    _default(api, world["perf"]["id"])
    rows = {r["name"]: r for r in overview(api, view="system")["systemRows"]}
    chips = rows["PERF name"]["chips"]
    assert [c["revisionName"] for c in chips] == ["EVT1"]
    assert [r["kind"] for r in chips[0]["recommend"]] == ["DEFAULT_SYSTEM", "ALARM_DUE"]
    cells = overview(api, system=world["perf"]["id"])["rows"][0]["systemColumn"]["cells"]
    assert [(c["revisionName"], c["daysLeft"]) for c in cells] == [("EVT1", 10)]


def test_system_view_follows_the_team_filter(api, world):
    rows = overview(api, view="system", team="mine", headers=PM2)["systemRows"]
    assert [(r["name"], len(r["chips"])) for r in rows] == [("JIRA name", 1)]


@pytest.fixture
def grouped(world, admin_conn):
    """JIRA in Tools, BUS in Infra, PERF unclassified."""
    with admin_conn.cursor() as cur:
        for key, group in [("jira", "Tools"), ("bus", "Infra"), ("perf", None)]:
            cur.execute(
                "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = :g WHERE SYSTEM_ID = :s",
                g=group,
                s=world[key]["id"],
            )
    admin_conn.commit()
    return world


def _counts(out) -> dict:
    return {r["code"]: r["counts"] for r in out["rows"]}


def test_group_filter_narrows_rows_and_counts_to_the_group(api, grouped):
    zero = dict.fromkeys(["registered", "inProgress", "incomplete", "addNeeded"], 0)
    assert _counts(overview(api, systemGroup="Infra")) == {
        "PRA": {**zero, "registered": 1, "incomplete": 1}
    }  # B-Sensor has no Infra System
    assert _counts(overview(api, systemGroup="Tools")) == {
        "PRA": {**zero, "registered": 1, "inProgress": 1},
        "PRB": {**zero, "registered": 1, "inProgress": 1},
    }
    assert overview(api, systemGroup="tools")["rows"] == []  # the exact name only


def test_unclassified_filter_takes_systems_without_a_group(api, grouped):
    # PERF is only recommended (alarm due) in A-Chip.
    zero = dict.fromkeys(["registered", "inProgress", "incomplete"], 0)
    assert _counts(overview(api, systemGroup="__NONE__")) == {"PRA": {**zero, "addNeeded": 1}}


def test_group_and_system_filters_both_apply(api, grouped):
    out = overview(api, systemGroup="Tools", system=grouped["jira"]["id"])
    assert [r["code"] for r in out["rows"]] == ["PRA", "PRB"]
    assert out["rows"][0]["systemColumn"]["cells"][0]["status"] == "IN_PROGRESS"
    # Each filter on its own: A-Chip has a Tools System and BUS; B-Sensor has no BUS.
    out = overview(api, systemGroup="Tools", system=grouped["bus"]["id"])
    assert [r["code"] for r in out["rows"]] == ["PRA"]
    assert out["rows"][0]["counts"]["registered"] == 1  # counts stay those of the group


def test_alerts_follow_the_group_and_system_filters(api, grouped):
    # The only alert is PERF's due alarm, and PERF is unclassified (ADR-0030).
    alerts = overview(api)["alerts"]
    assert [a["systemId"] for a in alerts] == [grouped["perf"]["id"]]
    assert overview(api, systemGroup="Tools")["alerts"] == []
    assert overview(api, systemGroup="__NONE__")["alerts"] == alerts
    assert overview(api, system=grouped["jira"]["id"])["alerts"] == []
    assert overview(api, system=grouped["perf"]["id"])["alerts"] == alerts
    assert overview(api, view="system", systemGroup="Tools")["alerts"] == []


def test_system_view_with_a_group_shows_only_its_systems(api, grouped):
    rows = overview(api, view="system", systemGroup="Tools")["systemRows"]
    assert [(r["name"], len(r["chips"])) for r in rows] == [("JIRA name", 2)]
