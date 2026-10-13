"""Registration rules reaching other screens: recompute triggers from Revisions, delete rules,
System locks, S4 candidates, hub cells (P4)."""

from datetime import date

import pytest

from app import clock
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


@pytest.fixture(autouse=True)
def _clock():
    clock.set_fixed(date(2026, 10, 10))
    yield
    clock.set_fixed(None)


@pytest.fixture
def systems(api):
    return {
        "pr": publish_system(api, "PRS", "PR", section("common", text_input("a"))),
        "p": publish_system(api, "PS", "P", section("common", text_input("a"))),
    }


def _status(api, reg_id):
    return api.get(f"/api/v1/registrations/{reg_id}/form", headers=PM).json()["registration"][
        "status"
    ]


# --- recompute triggers ----------------------------------------------------------------------


def test_mto_change_recomputes_that_revisions_pr_and_the_projects_p_registrations(
    api, admin_conn, systems
):
    p = create_project(api)
    rev = add_revision(api, p["id"], "EVT0", "2026-12-31")
    pr = register(api, systems["pr"]["id"], p["id"], rev["id"])
    pp = register(api, systems["p"]["id"], p["id"])
    assert (pr["status"], pp["status"]) == ("IN_PROGRESS", "IN_PROGRESS")

    api.patch(f"/api/v1/revisions/{rev['id']}", json={"mto": "2026-10-01"}, headers=PM)
    assert (_status(api, pr["id"]), _status(api, pp["id"])) == ("DONE", "DONE")
    assert events(admin_conn, pr["id"])[-1] == ("STATUS", "IN_PROGRESS", "DONE", "MTO_CHANGE")
    assert events(admin_conn, pp["id"])[-1] == ("STATUS", "IN_PROGRESS", "DONE", "MTO_CHANGE")


def test_adding_a_revision_without_mto_reopens_a_p_registration(api, admin_conn, systems):
    p = create_project(api)
    add_revision(api, p["id"], "EVT0", "2026-10-01")
    pp = register(api, systems["p"]["id"], p["id"])
    assert pp["status"] == "DONE"
    rev = add_revision(api, p["id"], "EVT1")  # MTO 미정 → no end
    assert _status(api, pp["id"]) == "IN_PROGRESS"
    assert events(admin_conn, pp["id"])[-1] == ("STATUS", "DONE", "IN_PROGRESS", "REVISION_ADD")
    api.delete(f"/api/v1/revisions/{rev['id']}", headers=PM)
    assert _status(api, pp["id"]) == "DONE"
    assert events(admin_conn, pp["id"])[-1] == ("STATUS", "IN_PROGRESS", "DONE", "REVISION_DELETE")


# --- delete rules ----------------------------------------------------------------------------


def test_project_delete_dry_run_lists_registrations_and_who_may_delete_them(api, systems):
    p = create_project(api)
    rev = add_revision(api, p["id"], "EVT0")
    blank = register(api, systems["p"]["id"], p["id"])
    typed = register(
        api,
        systems["pr"]["id"],
        p["id"],
        rev["id"],
        changes=[{"inputKey": "a", "item": None, "values": ["x"]}],
    )
    r = api.delete(f"/api/v1/projects/{p['id']}?dryRun=true", headers=PM)
    assert r.status_code == 200
    assert r.json() == {
        "deletable": False,
        "registrations": [  # by System Code
            {
                "id": typed["id"],
                "systemName": "PRS name",
                "revisionName": "EVT0",
                "deletable": False,
            },
            {"id": blank["id"], "systemName": "PS name", "revisionName": None, "deletable": True},
        ],
    }
    assert api.delete(f"/api/v1/projects/{p['id']}", headers=PM).status_code == 409
    assert (
        api.delete(f"/api/v1/projects/{p['id']}?dryRun=true", headers=ADMIN).json()["deletable"]
        is True
    )
    assert api.delete(f"/api/v1/projects/{p['id']}", headers=ADMIN).status_code == 204
    assert api.get(f"/api/v1/registrations/{typed['id']}/form", headers=PM).status_code == 404


def test_revision_delete_takes_its_registrations_along(api, systems):
    p = create_project(api)
    rev = add_revision(api, p["id"], "EVT0")
    reg = register(api, systems["pr"]["id"], p["id"], rev["id"])
    dry = api.delete(f"/api/v1/revisions/{rev['id']}?dryRun=true", headers=PM).json()
    assert dry["registrations"][0]["id"] == reg["id"]
    assert api.delete(f"/api/v1/revisions/{rev['id']}", headers=PM).status_code == 204
    assert api.get(f"/api/v1/registrations/{reg['id']}/form", headers=PM).status_code == 404


# --- System locks ----------------------------------------------------------------------------


def test_system_with_registrations_cannot_change_scope_or_be_deleted(api, systems):
    p = create_project(api)
    register(api, systems["p"]["id"], p["id"])
    sid = systems["p"]["id"]
    r = api.patch(f"/api/v1/admin/systems/{sid}", json={"scope": "PR"}, headers=ADMIN)
    assert r.status_code == 409
    assert api.delete(f"/api/v1/admin/systems/{sid}", headers=ADMIN).status_code == 409


# --- S4 candidates ---------------------------------------------------------------------------


def test_candidates_list_published_systems_with_registration_and_ownership(api, systems):
    api.put(
        f"/api/v1/admin/systems/{systems['p']['id']}/owners",
        json={"userIds": ["pm01"]},
        headers=ADMIN,
    )
    api.post(
        "/api/v1/admin/systems",
        headers=ADMIN,
        json={"systemCode": "DRAFTONLY", "systemName": "x", "scope": "P", "systemGroup": "Core"},
    )
    off = publish_system(api, "OFF", "P", section("common", text_input("a")))
    api.patch(f"/api/v1/admin/systems/{off['id']}", json={"use": False}, headers=ADMIN)
    p = create_project(api)
    rev = add_revision(api, p["id"], "EVT0")
    reg = register(api, systems["pr"]["id"], p["id"], rev["id"])

    got = api.get(
        f"/api/v1/projects/{p['id']}/system-candidates?revisionId={rev['id']}", headers=PM
    ).json()
    assert [(c["code"], c["scope"], c["registrationId"], c["status"], c["mine"]) for c in got] == [
        ("PRS", "PR", reg["id"], "IN_PROGRESS", False),
        ("PS", "P", None, None, True),
    ]
    assert [(c["description"], c["ownerNames"]) for c in got] == [(None, []), (None, ["name-pm01"])]
    without_rev = api.get(f"/api/v1/projects/{p['id']}/system-candidates", headers=PM).json()
    assert [c["registrationId"] for c in without_rev] == [None, None]


# --- hub -------------------------------------------------------------------------------------


def test_hub_shows_common_system_chips_and_the_revision_matrix(api, systems):
    p = create_project(api)
    r0 = add_revision(api, p["id"], "EVT0")
    add_revision(api, p["id"], "EVT1")
    pp = register(api, systems["p"]["id"], p["id"])
    pr = register(api, systems["pr"]["id"], p["id"], r0["id"])
    hub = api.get(f"/api/v1/projects/{p['id']}/hub", headers=PM).json()
    assert hub["commonSystems"] == [
        {
            "systemId": systems["p"]["id"],
            "name": "PS name",
            "group": "Core",
            "description": None,
            "registrationId": pp["id"],
            "status": "IN_PROGRESS",
            "missingCount": 0,
            "recommend": None,
            "daysLeft": None,
        }
    ]
    assert hub["revisionMatrix"] == [
        {
            "systemId": systems["pr"]["id"],
            "name": "PRS name",
            "group": "Core",
            "description": None,
            "predecessors": [],
            "defaultSystem": False,
            "cells": {
                str(r0["id"]): {
                    "registrationId": pr["id"],
                    "status": "IN_PROGRESS",
                    "missingCount": 0,
                    "recommend": None,
                    "daysLeft": None,
                }
            },
        }
    ]
