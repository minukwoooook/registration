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
    assert row["status"] == "ONGOING"
    assert row["revisions"] == [
        {"revisionId": world["evt0"]["id"], "name": "EVT0"},
        {"revisionId": world["evt1"]["id"], "name": "EVT1"},
    ]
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


def _task(world, kind, system, revision=None, **kw) -> dict:
    return {
        "kind": kind,
        "systemId": world[system]["id"],
        "systemName": f"{system.upper()} name",
        "revisionId": world[revision]["id"] if revision else None,
        "revisionName": revision.upper() if revision else None,
        "registrationId": None,
        "missingCount": None,
        "daysLeft": None,
        "recommend": [],
        **kw,
    }


def _tasks(out, code="PRA") -> list[tuple]:
    row = next(r for r in out["rows"] if r["code"] == code)
    return [(t["kind"], t["systemName"], t["revisionName"], t["daysLeft"]) for t in row["tasks"]]


def test_tasks_list_incomplete_and_add_needed_cells(api, world):
    # BUS is INCOMPLETE without an alarm: still a task; PERF's EVT1 alarm is due in 10 days
    out = overview(api, team="mine")
    tasks = out["rows"][0]["tasks"]
    assert tasks == [
        _task(
            world,
            "ADD_NEEDED",
            "perf",
            "evt1",
            daysLeft=10,
            recommend=[
                {
                    "kind": "ALARM_DUE",
                    "milestone": "ML2",
                    "milestoneDate": "2026-05-11",
                    "daysLeft": 10,
                    "successors": [],
                }
            ],
        ),
        _task(
            world,
            "INCOMPLETE",
            "bus",
            registrationId=world["bus_reg"]["id"],
            missingCount=1,
        ),
    ]
    assert out["rows"][0]["counts"]["addNeeded"] == 1
    assert "alerts" not in out
    assert "systemColumn" not in out["rows"][0]
    # B-Sensor has only an IN_PROGRESS Registration
    assert _tasks(overview(api), "PRB") == []


def preds(api, system_id: int, *pred_ids: int) -> None:
    r = api.put(
        f"{SYS}/{system_id}/predecessors", json={"systemIds": list(pred_ids)}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()


def test_a_missing_predecessor_is_an_add_needed_task(api, world):
    # DV (P) is the predecessor of the registered BUS: missing at Project level, no alarm
    dv = publish_system(api, "DV", "P", section("common", text_input("x")))
    preds(api, world["bus"]["id"], dv["id"])
    out = overview(api, team="mine")
    assert out["rows"][0]["counts"]["addNeeded"] == 2  # PERF's alarm + DV
    task = next(t for t in out["rows"][0]["tasks"] if t["systemId"] == dv["id"])
    assert (task["kind"], task["revisionId"], task["daysLeft"]) == ("ADD_NEEDED", None, None)
    assert task["recommend"] == [
        {
            "kind": "PREDECESSOR_OF_REGISTERED",
            "milestone": None,
            "milestoneDate": None,
            "daysLeft": None,
            "successors": ["BUS name"],
        }
    ]
    rows = {r["name"]: r for r in overview(api, view="system", team="mine")["systemRows"]}
    assert rows["DV name"]["counts"]["addNeeded"] == 1


def test_an_alarm_and_a_missing_predecessor_in_one_cell_are_one_task(api, world):
    # SIM (PR) in EVT1 needs PERF in EVT1, where PERF's alarm is also due
    sim = publish_system(api, "SIM", "PR", section("common", text_input("x")))
    preds(api, sim["id"], world["perf"]["id"])
    register(api, sim["id"], world["a"]["id"], world["evt1"]["id"])
    out = overview(api, team="mine")
    assert out["rows"][0]["counts"]["addNeeded"] == 1
    perf = [t for t in out["rows"][0]["tasks"] if t["systemId"] == world["perf"]["id"]]
    assert [sorted(r["kind"] for r in t["recommend"]) for t in perf] == [
        ["ALARM_DUE", "PREDECESSOR_OF_REGISTERED"]
    ]
    rows = {r["name"]: r for r in overview(api, view="system", team="mine")["systemRows"]}
    assert rows["PERF name"]["counts"]["addNeeded"] == 1


def test_tasks_put_dated_items_first_then_the_rest_by_system_name(api, world):
    # BUS gets an alarm (ML2 in EVT1, 10 days), so its 입력 필요 is dated like PERF's cell
    r = api.post(
        f"{SYS}/{world['bus']['id']}/alarm-rules",
        json={"productType": "SOC", "milestone": "ML2", "days": [14]},
        headers=ADMIN,
    )
    assert r.status_code == 201
    zed = publish_system(api, "ZED", "P", section("common", text_input("x")))
    dv = publish_system(api, "DV", "P", section("common", text_input("x")))
    preds(api, world["bus"]["id"], zed["id"], dv["id"])
    assert _tasks(overview(api, team="mine")) == [
        ("INCOMPLETE", "BUS name", None, 10),
        ("ADD_NEEDED", "PERF name", "EVT1", 10),
        ("ADD_NEEDED", "DV name", None, None),
        ("ADD_NEEDED", "ZED name", None, None),
    ]


def test_a_closed_project_has_no_add_needed_task(api, world):
    api.patch(f"/api/v1/projects/{world['a']['id']}", json={"status": "CLOSED"}, headers=PM)
    out = overview(api, status="all")
    row = next(r for r in out["rows"] if r["code"] == "PRA")
    assert row["status"] == "CLOSED"
    assert _tasks(out) == [("INCOMPLETE", "BUS name", None, None)]
    assert row["counts"]["addNeeded"] == 0


def test_system_filter_narrows_rows_counts_and_tasks(api, world):
    out = overview(api, team="all", system=str(world["perf"]["id"]))
    assert [r["code"] for r in out["rows"]] == ["PRA"]  # recommended there
    assert _tasks(out) == [("ADD_NEEDED", "PERF name", "EVT1", 10)]
    assert out["rows"][0]["counts"] == {
        "registered": 0,
        "inProgress": 0,
        "incomplete": 0,
        "addNeeded": 1,
    }
    out = overview(api, team="all", system=str(world["jira"]["id"]))
    assert [r["code"] for r in out["rows"]] == ["PRA", "PRB"]
    assert _tasks(out) == []
    assert out["rows"][0]["counts"]["registered"] == 1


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
    assert _tasks(overview(api, system=world["perf"]["id"])) == [
        ("ADD_NEEDED", "PERF name", "EVT1", 10)
    ]


def test_system_view_chips_carry_what_a_task_needs(api, world):
    # BUS is INCOMPLETE: its chip has the missing count for the 남은 일 card
    rows = {r["name"]: r for r in overview(api, view="system", team="mine")["systemRows"]}
    chip = rows["BUS name"]["chips"][0]
    assert (chip["status"], chip["registrationId"], chip["missingCount"]) == (
        "INCOMPLETE",
        world["bus_reg"]["id"],
        1,
    )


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
    assert out["rows"][0]["counts"]["registered"] == 1  # JIRA only
    # A System outside the group leaves nothing in range (the screen never sends this)
    assert overview(api, systemGroup="Tools", system=grouped["bus"]["id"])["rows"] == []


def test_tasks_follow_the_group_filter(api, grouped):
    # BUS (Infra) is INCOMPLETE, PERF (unclassified) is due
    assert _tasks(overview(api, systemGroup="Infra")) == [("INCOMPLETE", "BUS name", None, None)]
    assert _tasks(overview(api, systemGroup="__NONE__")) == [
        ("ADD_NEEDED", "PERF name", "EVT1", 10)
    ]
    assert _tasks(overview(api, systemGroup="Tools")) == []


def test_system_view_with_a_group_shows_only_its_systems(api, grouped):
    rows = overview(api, view="system", systemGroup="Tools")["systemRows"]
    assert [(r["name"], len(r["chips"])) for r in rows] == [("JIRA name", 2)]
