"""Revisions: add (normalized), rename (history), MTO, delete."""

from tests.db.helpers import PM, create_project


def _add(api, pid, name, mto=None):
    return api.post(
        f"/api/v1/projects/{pid}/revisions", json={"name": name, "mto": mto}, headers=PM
    )


def _revisions(api, pid):
    return api.get(f"/api/v1/projects/{pid}/hub", headers=PM).json()["revisions"]


def test_added_names_are_normalized_and_kept_in_order(api):
    p = create_project(api)
    r = _add(api, p["id"], "evt 1", "2026-07-22")
    assert r.status_code == 201
    assert r.json()["name"] == "EVT1"
    _add(api, p["id"], "evt0")
    assert [(x["name"], x["mto"]) for x in _revisions(api, p["id"])] == [
        ("EVT1", "2026-07-22"),
        ("EVT0", None),
    ]


def test_same_name_after_normalizing_is_409(api):
    p = create_project(api)
    _add(api, p["id"], "EVT1")
    r = _add(api, p["id"], "evt 1")
    assert r.status_code == 409
    assert r.json()["code"] == "RULE_VIOLATION"


def test_blank_name_is_400(api):
    p = create_project(api)
    assert _add(api, p["id"], "  ").status_code == 400


def test_rename_is_normalized_and_recorded(api, admin_conn):
    p = create_project(api)
    rid = _add(api, p["id"], "EVT0").json()["id"]
    r = api.patch(f"/api/v1/revisions/{rid}", json={"name": "proto 1"}, headers=PM)
    assert r.status_code == 200
    assert r.json()["name"] == "PROTO1"
    with admin_conn.cursor() as cur:
        cur.execute("SELECT OLD_NAME, NEW_NAME, CHANGED_BY FROM R_REVISION_NAME_HIST")
        assert cur.fetchall() == [("EVT0", "PROTO1", "pm01")]


def test_rename_to_a_taken_name_is_409(api):
    p = create_project(api)
    _add(api, p["id"], "EVT0")
    rid = _add(api, p["id"], "EVT1").json()["id"]
    assert (
        api.patch(f"/api/v1/revisions/{rid}", json={"name": "evt0"}, headers=PM).status_code == 409
    )


def test_mto_can_be_set_and_cleared(api):
    p = create_project(api)
    rid = _add(api, p["id"], "EVT0").json()["id"]
    api.patch(f"/api/v1/revisions/{rid}", json={"mto": "2026-12-01"}, headers=PM)
    assert _revisions(api, p["id"])[0]["mto"] == "2026-12-01"
    api.patch(f"/api/v1/revisions/{rid}", json={"name": "EVT0"}, headers=PM)
    assert _revisions(api, p["id"])[0]["mto"] == "2026-12-01"
    api.patch(f"/api/v1/revisions/{rid}", json={"mto": None}, headers=PM)
    assert _revisions(api, p["id"])[0]["mto"] is None


def test_delete(api):
    p = create_project(api)
    rid = _add(api, p["id"], "EVT0").json()["id"]
    api.patch(f"/api/v1/revisions/{rid}", json={"name": "EVT9"}, headers=PM)
    assert api.delete(f"/api/v1/revisions/{rid}", headers=PM).status_code == 204
    assert _revisions(api, p["id"]) == []
    assert api.delete(f"/api/v1/revisions/{rid}", headers=PM).status_code == 404
