"""Revisions: add (normalized), rename (history), delete."""

from tests.db.helpers import PM, create_project


def _add(api, pid, name):
    return api.post(f"/api/v1/projects/{pid}/revisions", json={"name": name}, headers=PM)


def _revisions(api, pid):
    return api.get(f"/api/v1/projects/{pid}/hub", headers=PM).json()["revisions"]


def test_added_names_are_normalized_and_kept_in_order(api):
    p = create_project(api)
    r = _add(api, p["id"], "evt 1")
    assert r.status_code == 201
    assert r.json() == {"id": r.json()["id"], "name": "EVT1", "milestones": []}
    _add(api, p["id"], "evt0")
    assert [x["name"] for x in _revisions(api, p["id"])] == ["EVT1", "EVT0"]


def test_same_name_after_normalizing_is_409(api):
    p = create_project(api)
    _add(api, p["id"], "EVT1")
    r = _add(api, p["id"], "evt 1")
    assert r.status_code == 409
    assert r.json()["code"] == "RULE_VIOLATION"


def test_blank_name_is_400(api):
    p = create_project(api)
    assert _add(api, p["id"], "  ").status_code == 400


def test_a_name_over_50_bytes_after_normalizing_is_400_and_not_added(api):
    p = create_project(api)
    r = _add(api, p["id"], "가" * 17)  # 51 bytes
    assert r.status_code == 400, r.json()
    assert r.json()["code"] == "VALIDATION_FAILED"
    assert r.json()["fields"] == [{"field": "name", "reason": "TOO_LONG"}]
    assert _revisions(api, p["id"]) == []


def test_a_name_of_50_bytes_after_normalizing_is_added(api):
    p = create_project(api)
    r = _add(api, p["id"], "a" * 10 + " " + "가" * 13 + " b")  # 10 + 39 + 1 bytes
    assert r.status_code == 201, r.json()
    assert r.json()["name"] == "A" * 10 + "가" * 13 + "B"


def test_rename_to_a_name_over_50_bytes_is_400_and_keeps_the_name(api, admin_conn):
    p = create_project(api)
    rid = _add(api, p["id"], "EVT0").json()["id"]
    r = api.patch(f"/api/v1/revisions/{rid}", json={"name": "E" * 51}, headers=PM)
    assert r.status_code == 400, r.json()
    assert r.json()["fields"] == [{"field": "name", "reason": "TOO_LONG"}]
    assert [x["name"] for x in _revisions(api, p["id"])] == ["EVT0"]
    with admin_conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_REVISION_NAME_HIST")
        assert cur.fetchone() == (0,)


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


def test_delete(api):
    p = create_project(api)
    rid = _add(api, p["id"], "EVT0").json()["id"]
    api.patch(f"/api/v1/revisions/{rid}", json={"name": "EVT9"}, headers=PM)
    assert api.delete(f"/api/v1/revisions/{rid}", headers=PM).status_code == 204
    assert _revisions(api, p["id"]) == []
    assert api.delete(f"/api/v1/revisions/{rid}", headers=PM).status_code == 404
