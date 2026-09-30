"""/admin/project-attr-defs."""

from tests.db.helpers import ADMIN, PM

BASE = "/api/v1/admin/project-attr-defs"


def _create(api, key="boi_owner", label="BOI 담당", sort=1):
    return api.post(BASE, json={"attrKey": key, "label": label, "sortOrder": sort}, headers=ADMIN)


def test_pm_is_forbidden(api):
    assert api.get(BASE, headers=PM).status_code == 403


def test_create_and_list_in_sort_order(api):
    assert _create(api, "b_key", "B", 2).status_code == 201
    assert _create(api, "a_key", "A", 1).status_code == 201
    rows = api.get(BASE, headers=ADMIN).json()
    assert [r["attrKey"] for r in rows] == ["a_key", "b_key"]
    assert rows[0] == {"attrKey": "a_key", "label": "A", "sortOrder": 1, "use": True}


def test_duplicate_key_is_409(api):
    _create(api)
    assert _create(api).status_code == 409


def test_key_longer_than_30_chars_is_rejected(api):
    r = _create(api, "k" * 31)
    assert r.status_code == 400
    assert r.json()["fields"][0]["field"] == "attrKey"


def test_patch_and_delete(api):
    _create(api)
    r = api.patch(f"{BASE}/boi_owner", json={"label": "BOI 책임자", "use": False}, headers=ADMIN)
    assert r.status_code == 200
    assert r.json() == {"attrKey": "boi_owner", "label": "BOI 책임자", "sortOrder": 1, "use": False}
    assert api.delete(f"{BASE}/boi_owner", headers=ADMIN).status_code == 204
    assert api.patch(f"{BASE}/boi_owner", json={"label": "x"}, headers=ADMIN).status_code == 404


def test_attribute_with_project_values_cannot_be_deleted(api):
    from tests.db.helpers import PM, create_project

    _create(api)
    p = create_project(api)
    api.patch(f"/api/v1/projects/{p['id']}", json={"attrs": {"boi_owner": "kim"}}, headers=PM)
    r = api.delete(f"{BASE}/boi_owner", headers=ADMIN)
    assert r.status_code == 409
    assert r.json()["code"] == "RULE_VIOLATION"
    api.patch(f"/api/v1/projects/{p['id']}", json={"attrs": {"boi_owner": None}}, headers=PM)
    assert api.delete(f"{BASE}/boi_owner", headers=ADMIN).status_code == 204
