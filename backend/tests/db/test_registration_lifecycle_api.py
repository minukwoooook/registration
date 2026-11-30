"""Registration history, deactivate / reactivate, delete (P5).

spec.md → 변경 이력 탭, 비활성화 / 해제, 삭제; api.md → GET /registrations/{id}/history.
"""

import pytest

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


@pytest.fixture
def reg(api):
    s = publish_system(
        api,
        "LIFE",
        "PR",
        section("common", text_input("jira_key", required=True, label="Jira Key")),
        {**section("ud", text_input("note"), subcat="USER_DEFINED"), "minItems": 0},
    )
    p = create_project(api, "PRJ7", "Seven")
    rev = add_revision(api, p["id"], "EVT1")
    return register(api, s["id"], p["id"], rev["id"])["id"]


def _save(api, reg_id, *changes, headers=PM, **extra):
    r = api.patch(
        f"{REG}/{reg_id}/values", json={"changes": list(changes), **extra}, headers=headers
    )
    assert r.status_code == 200, r.json()
    return r.json()


def change(key, values, item=None):
    return {"inputKey": key, "item": item, "values": values}


# --- deactivate / reactivate -----------------------------------------------------------------


def test_deactivate_and_reactivate_record_events_and_recompute(api, admin_conn, reg):
    r = api.post(f"{REG}/{reg}/deactivate", headers=PM)
    assert r.status_code == 200, r.json()
    assert r.json() == {"status": "DEACTIVATED", "missingCount": 1}
    assert api.post(f"{REG}/{reg}/deactivate", headers=PM).status_code == 409

    r = api.post(f"{REG}/{reg}/reactivate", headers=PM)
    assert r.json() == {"status": "INCOMPLETE", "missingCount": 1}
    assert api.post(f"{REG}/{reg}/reactivate", headers=PM).status_code == 409
    assert events(admin_conn, reg)[2:] == [
        ("DEACTIVATE", None, "Y", "MANUAL"),
        ("STATUS", "INCOMPLETE", "DEACTIVATED", "MANUAL"),
        ("DEACTIVATE", None, "N", "MANUAL"),
        ("STATUS", "DEACTIVATED", "INCOMPLETE", "MANUAL"),
    ]


def test_a_deactivated_registration_cannot_be_edited_until_reactivated(api, reg):
    api.post(f"{REG}/{reg}/deactivate", headers=PM)
    msg = "A deactivated System can't be edited"

    r = api.patch(
        f"{REG}/{reg}/values",
        json={"changes": [change("jira_key", ["A"])]},
        headers=PM,
    )
    assert (r.status_code, r.json()["code"], r.json()["message"]) == (
        409,
        "RULE_VIOLATION",
        msg,
    )
    r = api.patch(f"{REG}/{reg}", json={"supportStart": "2026-11-01"}, headers=PM)
    assert (r.status_code, r.json()["message"]) == (409, msg)

    api.post(f"{REG}/{reg}/reactivate", headers=PM)
    out = _save(api, reg, change("jira_key", ["A"]))
    assert (out["status"], out["missingCount"]) == ("IN_PROGRESS", 0)


def test_who_and_when_it_was_deactivated_is_shown_until_it_is_reactivated(api, reg):
    def seen():
        head = api.get(f"{REG}/{reg}/form", headers=PM).json()["registration"]
        q = f"revisionId={head['revision']['id']}"
        cands = api.get(
            f"/api/v1/projects/{head['project']['id']}/system-candidates?{q}", headers=PM
        )
        cand = next(c for c in cands.json() if c["registrationId"] == reg)
        return (head["deactivatedBy"], head["deactivatedAt"]), (
            cand["deactivatedBy"],
            cand["deactivatedAt"],
        )

    assert seen() == ((None, None), (None, None))
    api.post(f"{REG}/{reg}/deactivate", headers=PM)
    (form_by, form_at), (cand_by, cand_at) = seen()
    assert (form_by, cand_by) == ("name-pm01", "name-pm01")
    assert form_at is not None and cand_at == form_at
    api.post(f"{REG}/{reg}/reactivate", headers=PM)
    assert seen() == ((None, None), (None, None))


# --- delete ----------------------------------------------------------------------------------


def test_pm_cannot_delete_a_registration_with_user_input_but_admin_can(api, reg):
    _save(api, reg, change("jira_key", ["A"]))
    r = api.delete(f"{REG}/{reg}", params={"dryRun": "true"}, headers=PM)
    assert r.status_code == 200
    assert r.json() == {"deletable": False, "successors": []}
    assert api.delete(f"{REG}/{reg}", headers=PM).status_code == 409

    assert api.delete(f"{REG}/{reg}", params={"dryRun": "true"}, headers=ADMIN).json() == {
        "deletable": True,
        "successors": [],
    }
    assert api.delete(f"{REG}/{reg}", headers=ADMIN).status_code == 204
    assert api.get(f"{REG}/{reg}/form", headers=PM).status_code == 404


def test_pm_can_delete_a_registration_without_user_input(api, reg):
    assert api.delete(f"{REG}/{reg}", headers=PM).status_code == 204


def test_deleting_a_missing_registration_is_not_found(api):
    assert api.delete(f"{REG}/999999", headers=ADMIN).status_code == 404


# --- history ---------------------------------------------------------------------------------


def _history(api, reg_id, **params):
    r = api.get(f"{REG}/{reg_id}/history", params=params, headers=PM)
    assert r.status_code == 200, r.json()
    return r.json()


def test_history_merges_value_and_event_entries_newest_first(api, reg):
    _save(api, reg, change("jira_key", ["A"]))
    _save(
        api,
        reg,
        change("jira_key", ["B"]),
        change("note", ["n"], "Extra"),
        itemsAdded=[{"sectionKey": "ud", "name": "Extra"}],
    )
    entries = _history(api, reg)["entries"]
    assert [(e["kind"], e.get("eventType") or e["inputKey"]) for e in entries] == [
        ("VALUE", "note"),
        ("VALUE", "jira_key"),
        ("EVENT", "ITEM"),
        ("EVENT", "STATUS"),
        ("VALUE", "jira_key"),
        ("EVENT", "STATUS"),
        ("EVENT", "CREATE"),
    ]
    first_value = next(e for e in entries if e["kind"] == "VALUE" and e["inputKey"] == "jira_key")
    assert first_value == {
        "kind": "VALUE",
        "at": first_value["at"],
        "by": "pm01",
        "byName": "name-pm01",
        "inputKey": "jira_key",
        "label": "Jira Key",
        "item": None,
        "valueSeq": 1,
        "oldValue": "A",
        "newValue": "B",
        "source": "USER",
    }
    create = entries[-1]
    assert (create["kind"], create["eventType"], create["toValue"], create["reason"]) == (
        "EVENT",
        "CREATE",
        "MANUAL",
        "CREATE",
    )
    assert entries == sorted(entries, key=lambda e: e["at"], reverse=True)


def test_history_pages_with_a_cursor(api, reg):
    for v in ["A", "B", "C"]:
        _save(api, reg, change("jira_key", [v]))
    everything = _history(api, reg, limit=200)["entries"]
    assert _history(api, reg, limit=200)["nextCursor"] is None

    assert len(everything) == 6  # CREATE, STATUS, A, STATUS, B, C
    page1 = _history(api, reg, limit=4)
    page2 = _history(api, reg, limit=4, cursor=page1["nextCursor"])
    assert page1["entries"] + page2["entries"] == everything
    assert page2["nextCursor"] is None
