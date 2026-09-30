"""GET /admin/codes, PUT /admin/codes/{group}. SYSTEM_YN='Y' groups are read-only."""

from tests.db.helpers import ADMIN, PM

BASE = "/api/v1/admin/codes"


def _groups(api) -> dict:
    return {g["group"]: g for g in api.get(BASE, headers=ADMIN).json()}


def test_pm_is_forbidden(api):
    assert api.get(BASE, headers=PM).status_code == 403
    assert api.put(f"{BASE}/ADMIN_TEAM", json={"codes": []}, headers=PM).status_code == 403


def test_lists_groups_with_their_system_flag(api):
    groups = _groups(api)
    assert groups["SCOPE"]["systemYn"] is True
    assert [c["code"] for c in groups["SCOPE"]["codes"]] == ["P", "PR"]
    assert groups["ADMIN_TEAM"]["systemYn"] is False


def test_put_replaces_an_editable_group(api):
    body = {
        "codes": [
            {"code": "DESIGN_SYS", "name": "설계시스템팀", "sortOrder": 1, "use": True},
            {"code": "NEW_TEAM", "name": "새 팀", "sortOrder": 2, "use": False},
        ]
    }
    r = api.put(f"{BASE}/ADMIN_TEAM", json=body, headers=ADMIN)
    assert r.status_code == 200
    codes = _groups(api)["ADMIN_TEAM"]["codes"]
    assert [(c["code"], c["use"]) for c in codes] == [("DESIGN_SYS", True), ("NEW_TEAM", False)]


def test_put_on_a_system_group_is_409_and_changes_nothing(api):
    r = api.put(f"{BASE}/SCOPE", json={"codes": []}, headers=ADMIN)
    assert r.status_code == 409
    assert r.json()["code"] == "RULE_VIOLATION"
    assert len(_groups(api)["SCOPE"]["codes"]) == 2


def test_put_creates_a_new_group(api):
    body = {"codes": [{"code": "A", "name": "에이", "sortOrder": 1}]}
    assert api.put(f"{BASE}/MY_GROUP", json=body, headers=ADMIN).status_code == 200
    assert _groups(api)["MY_GROUP"]["codes"][0]["use"] is True


def test_duplicate_codes_in_one_request_are_rejected(api):
    body = {"codes": [{"code": "A", "name": "a"}, {"code": "A", "name": "b"}]}
    r = api.put(f"{BASE}/MY_GROUP", json=body, headers=ADMIN)
    assert r.status_code == 400


def test_dropping_a_team_from_admin_team_revokes_admin(api):
    assert api.get("/api/v1/me", headers=ADMIN).json()["isAdmin"] is True
    api.put(f"{BASE}/ADMIN_TEAM", json={"codes": []}, headers=ADMIN)
    assert api.get("/api/v1/me", headers=ADMIN).json()["isAdmin"] is False
