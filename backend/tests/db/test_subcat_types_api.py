"""/admin/subcat-types."""

from tests.db.helpers import ADMIN, PM

BASE = "/api/v1/admin/subcat-types"


def _query(api, purpose="SUBCAT_LIST") -> int:
    r = api.post(
        "/api/v1/admin/queries",
        json={"purpose": purpose, "sqlText": "SELECT 'CPU' VALUE, 'x' LABEL FROM DUAL"},
        headers=ADMIN,
    )
    return r.json()["id"]


def _block(api, **overrides):
    body = {
        "typeCode": "BLOCK",
        "typeName": "Block",
        "listQueryId": _query(api),
        "needRevision": True,
    } | overrides
    return api.post(BASE, json=body, headers=ADMIN)


def _user_defined(api) -> dict:
    return next(t for t in api.get(BASE, headers=ADMIN).json() if t["typeCode"] == "USER_DEFINED")


def test_pm_is_forbidden(api):
    assert api.get(BASE, headers=PM).status_code == 403


def test_user_defined_is_provided_by_the_migration(api):
    types = api.get(BASE, headers=ADMIN).json()
    assert [(t["typeCode"], t["userDefined"], t["needRevision"]) for t in types] == [
        ("USER_DEFINED", True, False)
    ]


def test_admin_creates_a_listed_type(api):
    r = _block(api)
    assert r.status_code == 201
    t = r.json()
    assert t["typeCode"] == "BLOCK"
    assert t["needRevision"] is True
    assert t["use"] is True
    assert t["userDefined"] is False
    assert t in api.get(BASE, headers=ADMIN).json()


def test_a_new_type_needs_a_list_query(api):
    r = api.post(BASE, json={"typeCode": "SERVER", "typeName": "Server"}, headers=ADMIN)
    assert r.status_code == 400
    assert r.json()["fields"] == [{"field": "listQueryId", "reason": "REQUIRED"}]


def test_duplicate_type_code_is_409(api):
    _block(api)
    r = _block(api)
    assert r.status_code == 409
    assert r.json()["code"] == "RULE_VIOLATION"


def test_duplicate_type_name_is_409_ignoring_case(api):
    _block(api)
    r = _block(api, typeCode="BLOCK2", typeName="block")
    assert r.status_code == 409
    assert r.json()["message"] == "이미 있는 타입 이름입니다"


def test_the_database_also_refuses_a_name_in_another_case(admin_conn):
    import oracledb
    import pytest

    with admin_conn.cursor() as cur, pytest.raises(oracledb.IntegrityError):
        cur.execute(
            "INSERT INTO R_SUBCAT_TYPE (TYPE_CODE, TYPE_NAME) VALUES ('UD2', 'user defined')"
        )
    admin_conn.rollback()


def test_renaming_to_a_taken_name_is_409(api):
    _block(api)
    label = _block(api, typeCode="LABEL", typeName="Label").json()
    r = api.patch(f"{BASE}/{label['id']}", json={"typeName": "BLOCK"}, headers=ADMIN)
    assert r.status_code == 409
    assert r.json()["message"] == "이미 있는 타입 이름입니다"
    ud = _user_defined(api)
    r = api.patch(f"{BASE}/{ud['id']}", json={"typeName": "Block"}, headers=ADMIN)
    assert r.status_code == 409
    # Keeping one's own name (even in another case) is not a clash.
    r = api.patch(f"{BASE}/{label['id']}", json={"typeName": "LABEL"}, headers=ADMIN)
    assert r.status_code == 200


def test_list_query_must_exist(api):
    r = _block(api, listQueryId=999999)
    assert r.status_code == 400
    assert r.json()["fields"] == [{"field": "listQueryId", "reason": "NOT_FOUND"}]


def test_list_query_must_be_a_subcat_list_query(api):
    r = _block(api, listQueryId=_query(api, "OPTION"))
    assert r.status_code == 400
    assert r.json()["fields"] == [{"field": "listQueryId", "reason": "WRONG_PURPOSE"}]


def test_patch_updates_name_flags_and_query(api):
    t = _block(api).json()
    q2 = _query(api)
    r = api.patch(
        f"{BASE}/{t['id']}",
        json={"typeName": "블록", "use": False, "needRevision": False, "listQueryId": q2},
        headers=ADMIN,
    )
    assert r.status_code == 200
    got = r.json()
    assert (got["typeName"], got["use"], got["needRevision"], got["listQueryId"]) == (
        "블록",
        False,
        False,
        q2,
    )
    assert got["typeCode"] == "BLOCK"


def test_patch_cannot_clear_the_list_query(api):
    t = _block(api).json()
    r = api.patch(f"{BASE}/{t['id']}", json={"listQueryId": None}, headers=ADMIN)
    assert r.status_code == 400
    assert r.json()["fields"] == [{"field": "listQueryId", "reason": "REQUIRED"}]


def test_patch_without_list_query_keeps_it(api):
    t = _block(api).json()
    r = api.patch(f"{BASE}/{t['id']}", json={"typeName": "B"}, headers=ADMIN)
    assert r.json()["listQueryId"] == t["listQueryId"]


def test_user_defined_can_only_be_renamed(api):
    ud = _user_defined(api)
    r = api.patch(f"{BASE}/{ud['id']}", json={"typeName": "Custom"}, headers=ADMIN)
    assert (r.status_code, r.json()["typeName"]) == (200, "Custom")
    for change in ({"listQueryId": _query(api)}, {"needRevision": True}, {"use": False}):
        r = api.patch(f"{BASE}/{ud['id']}", json=change, headers=ADMIN)
        assert r.status_code == 409, change
        assert r.json()["code"] == "RULE_VIOLATION"
    assert api.delete(f"{BASE}/{ud['id']}", headers=ADMIN).status_code == 409
    api.patch(f"{BASE}/{ud['id']}", json={"typeName": ud["typeName"]}, headers=ADMIN)


def test_delete(api):
    t = _block(api).json()
    assert api.delete(f"{BASE}/{t['id']}", headers=ADMIN).status_code == 204
    assert [x["typeCode"] for x in api.get(BASE, headers=ADMIN).json()] == ["USER_DEFINED"]
    assert api.delete(f"{BASE}/{t['id']}", headers=ADMIN).status_code == 404


def test_type_used_by_a_section_cannot_be_deleted(api):
    from tests.db.helpers import create_system, put_draft, section

    t = _block(api).json()
    s = create_system(api)
    r = put_draft(api, s["id"], section("common"), section("blk", subcat="BLOCK"))
    assert r.status_code == 200
    r = api.delete(f"{BASE}/{t['id']}", headers=ADMIN)
    assert r.status_code == 409
    assert r.json()["code"] == "RULE_VIOLATION"
