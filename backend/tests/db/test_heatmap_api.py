"""S6 히트맵: GET /health/heatmap (spec.md → 시스템 현황 (Health Check) 페이지; api.md)."""

import pytest

from tests.db.helpers import (
    PM,
    add_revision,
    add_user,
    create_project,
    publish_system,
    register,
    section,
    set_teams,
    text_input,
)
from tests.db.test_health_api import SPEC_SQL, put_health

V1 = "/api/v1"
PM2 = {"X-User-Id": "pm02"}


def heatmap(api, query: str = "") -> dict:
    r = api.get(f"{V1}/health/heatmap{query}", headers=PM)
    assert r.status_code == 200, r.json()
    return r.json()


@pytest.fixture
def world(api, admin_conn):
    """A-Chip (pm01's team; EVT0, EVT1): PERF (PR, checked) FAIL on EVT0 and OK on EVT1,
    JIRA (P, no check) IN_PROGRESS, BUS (P) INCOMPLETE. B-Sensor (pm02's team): JIRA
    DEACTIVATED. OLD (PR) has no Registration."""
    add_user(admin_conn, "pm02", "VERIFY")
    spec = section("common", text_input("spec_path"))
    perf = publish_system(api, "PERF", "PR", spec)
    jira = publish_system(api, "JIRA", "P", section("common", text_input("x")))
    bus = publish_system(api, "BUS", "P", section("common", text_input("x", required=True)))
    publish_system(api, "OLD", "PR", section("common", text_input("x")))
    put_health(api, perf["id"], SPEC_SQL)
    a = create_project(api, "PRA", "A-Chip")
    set_teams(api, a["id"], "SOC_DEV")
    evt0 = add_revision(api, a["id"], "EVT0")
    evt1 = add_revision(api, a["id"], "EVT1")
    bad = [{"inputKey": "spec_path", "values": ["bad"]}]
    good = [{"inputKey": "spec_path", "values": ["good"]}]
    perf0 = register(api, perf["id"], a["id"], evt0["id"], changes=bad)
    perf1 = register(api, perf["id"], a["id"], evt1["id"], changes=good)
    jira_a = register(api, jira["id"], a["id"])
    register(api, bus["id"], a["id"])
    b = create_project(api, "PRB", "B-Sensor", headers=PM2)
    set_teams(api, b["id"], "VERIFY")
    jira_b = register(api, jira["id"], b["id"], headers=PM2)
    api.post(f"{V1}/registrations/{jira_b['id']}/deactivate", headers=PM2)
    assert api.post(f"{V1}/health/run-all", headers=PM).status_code == 202
    return {
        "perf": perf,
        "jira": jira,
        "bus": bus,
        "a": a,
        "b": b,
        "perf0": perf0["id"],
        "perf1": perf1["id"],
        "jira_a": jira_a["id"],
    }


def names(body: dict) -> list[str]:
    return [c["name"] for c in body["columns"]]


def test_project_view_shows_my_ongoing_projects(api, world):
    body = heatmap(api, "?team=mine")
    assert body["summary"] == {
        "ERROR": 1,
        "WARNING": 0,
        "INCOMPLETE": 1,
        "OK": 2,
        "DONE": 0,
        "DEACTIVATED": 0,
    }
    assert names(body) == ["BUS name", "JIRA name", "PERF name"]  # OLD is used by nobody
    assert body["checkedAt"]
    (row,) = body["rows"]
    assert (row["projectId"], row["displayName"], row["revisionId"]) == (
        world["a"]["id"],
        "A-Chip",
        None,
    )
    cells = row["cells"]
    perf = cells[str(world["perf"]["id"])]
    assert perf["state"] == "ERROR"  # the worst of its Revisions
    assert [(d["revisionName"], d["state"], d["streak"]) for d in perf["detail"]] == [
        ("EVT0", "ERROR", 1),
        ("EVT1", "OK", 0),
    ]
    first = perf["detail"][0]
    assert (first["registrationId"], first["message"], first["noCheck"]) == (
        world["perf0"],
        "PRA/EVT0:bad",
        False,
    )
    assert first["checkedAt"]
    jira = cells[str(world["jira"]["id"])]
    assert jira["state"] == "OK"
    assert [(d["revisionName"], d["noCheck"], d["checkedAt"]) for d in jira["detail"]] == [
        (None, True, None)  # "체크 없음"
    ]
    assert cells[str(world["bus"]["id"])]["state"] == "INCOMPLETE"


def test_all_teams_is_the_default_and_adds_other_projects(api, world):
    body = heatmap(api)
    assert [r["displayName"] for r in body["rows"]] == ["A-Chip", "B-Sensor"]
    assert body["rows"][1]["cells"][str(world["jira"]["id"])]["state"] == "DEACTIVATED"
    assert body["summary"]["DEACTIVATED"] == 1


def test_revision_view_has_a_row_per_revision_and_p_systems_on_the_first(api, world):
    body = heatmap(api, "?team=mine&view=revision")
    rows = [(r["revisionName"], sorted(r["cells"])) for r in body["rows"]]
    ids = {k: str(world[k]["id"]) for k in ("perf", "jira", "bus")}
    assert rows == [
        ("EVT0", sorted([ids["perf"], ids["jira"], ids["bus"]])),
        ("EVT1", [ids["perf"]]),
    ]
    assert body["rows"][0]["cells"][ids["perf"]]["state"] == "ERROR"
    assert body["rows"][1]["cells"][ids["perf"]]["state"] == "OK"


def test_a_state_filter_keeps_only_cells_in_that_state(api, world):
    body = heatmap(api, "?team=mine&state=ERROR")
    assert names(body) == ["PERF name"]
    (row,) = body["rows"]
    assert list(row["cells"]) == [str(world["perf"]["id"])]
    assert body["summary"]["OK"] == 2  # the cards still count everything shown


def test_project_and_system_filters(api, world):
    body = heatmap(api, f"?projectIds={world['b']['id']}")
    assert [r["displayName"] for r in body["rows"]] == ["B-Sensor"]
    # The Project filter offers every Project of the team/status filters.
    assert body["projectOptions"] == [
        {"projectId": world["a"]["id"], "displayName": "A-Chip"},
        {"projectId": world["b"]["id"], "displayName": "B-Sensor"},
    ]
    body = heatmap(api, f"?team=mine&systemIds={world['perf']['id']},{world['bus']['id']}")
    assert names(body) == ["BUS name", "PERF name"]
    assert body["summary"]["OK"] == 1


def test_a_closed_project_shows_only_with_all(api, world):
    r = api.patch(f"{V1}/projects/{world['a']['id']}", json={"status": "CLOSED"}, headers=PM)
    assert r.status_code == 200, r.json()
    assert heatmap(api, "?team=mine")["rows"] == []
    assert [r["displayName"] for r in heatmap(api, "?team=mine&status=all")["rows"]] == [
        "A-Chip"
    ]


def test_turning_the_check_off_shows_no_check(api, world):
    put_health(api, world["perf"]["id"], SPEC_SQL, use=False)
    perf = heatmap(api)["rows"][0]["cells"][str(world["perf"]["id"])]
    assert perf["state"] == "OK"
    assert all(d["noCheck"] for d in perf["detail"])


@pytest.fixture
def grouped(world, admin_conn):
    """PERF in Perf, JIRA and BUS in Tools, OLD (no Registration) unclassified."""
    with admin_conn.cursor() as cur:
        for code, group in [("PERF", "Perf"), ("JIRA", "Tools"), ("BUS", "Tools"), ("OLD", None)]:
            cur.execute(
                "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = :g WHERE SYSTEM_CODE = :c", g=group, c=code
            )
    admin_conn.commit()
    return world


def test_group_filter_narrows_columns_counts_and_rows(api, grouped):
    body = heatmap(api, "?systemGroup=Perf")
    assert names(body) == ["PERF name"]
    assert [r["displayName"] for r in body["rows"]] == ["A-Chip"]  # B-Sensor has no Perf cell
    assert body["summary"] == {
        "ERROR": 1,
        "WARNING": 0,
        "INCOMPLETE": 0,
        "OK": 1,
        "DONE": 0,
        "DEACTIVATED": 0,
    }
    assert heatmap(api, "?systemGroup=__NONE__")["rows"] == []  # OLD has no Registration


def test_a_system_filter_alone_hides_rows_without_its_cells(api, grouped):
    # Like the group filter (P9zf): B-Sensor has no PERF Registration.
    body = heatmap(api, f"?systemIds={grouped['perf']['id']}")
    assert [r["displayName"] for r in body["rows"]] == ["A-Chip"]
    # With several Systems, a row with any of them stays.
    body = heatmap(api, f"?systemIds={grouped['perf']['id']},{grouped['jira']['id']}")
    assert [r["displayName"] for r in body["rows"]] == ["A-Chip", "B-Sensor"]
    body = heatmap(api, f"?view=revision&systemIds={grouped['perf']['id']}")
    assert [(r["displayName"], r["revisionName"]) for r in body["rows"]] == [
        ("A-Chip", "EVT0"),
        ("A-Chip", "EVT1"),
    ]


def test_group_and_system_filters_both_apply(api, grouped):
    body = heatmap(api, f"?systemGroup=Tools&systemIds={grouped['bus']['id']}")
    assert names(body) == ["BUS name"]
    assert [r["displayName"] for r in body["rows"]] == ["A-Chip"]


def test_group_filter_in_the_revision_view_hides_rows_without_its_cells(api, grouped):
    body = heatmap(api, "?view=revision&systemGroup=Tools")
    assert [(r["displayName"], r["revisionName"]) for r in body["rows"]] == [
        ("A-Chip", "EVT0"),  # EVT1 has only PERF
        ("B-Sensor", None),
    ]
