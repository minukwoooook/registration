"""GET /lookups: reference data for any signed-in user."""

from tests.db.helpers import ADMIN, PM, create_query


def test_needs_a_user(api):
    assert api.get("/api/v1/lookups").status_code == 401


def test_returns_reference_data_to_a_pm(api, admin_conn):
    with admin_conn.cursor() as cur:
        cur.execute("INSERT INTO PRODUCT_TYPE (PRODUCT_TYPE_CODE, NAME) VALUES ('SOC', 'SoC')")
        cur.execute(
            "INSERT INTO R_CODE (CODE_GROUP, CODE, CODE_NAME, USE_YN)"
            " VALUES ('MY', 'OFF', 'x', 'N')"
        )
    admin_conn.commit()
    old_list = create_query(api, "SUBCAT_LIST", "SELECT 'x' VALUE FROM DUAL")
    api.post(
        "/api/v1/admin/subcat-types",
        json={"typeCode": "OLD", "typeName": "Old", "listQueryId": old_list, "use": False},
        headers=ADMIN,
    )
    api.post(
        "/api/v1/admin/project-attr-defs",
        json={"attrKey": "k1", "label": "K1", "sortOrder": 1},
        headers=ADMIN,
    )
    api.post(
        "/api/v1/admin/project-attr-defs",
        json={"attrKey": "k2", "label": "K2", "sortOrder": 2, "use": False},
        headers=ADMIN,
    )

    r = api.get("/api/v1/lookups", headers=PM)
    assert r.status_code == 200
    body = r.json()
    assert body["productTypes"] == [{"code": "SOC", "name": "SoC"}]
    assert [c["code"] for c in body["codes"]["REG_STATUS"]] == [
        "INCOMPLETE",
        "IN_PROGRESS",
        "DONE",
        "DEACTIVATED",
    ]
    assert body["codes"]["REG_STATUS"][1] == {"code": "IN_PROGRESS", "name": "등록 완료"}
    assert body["codes"]["REG_STATUS"][2] == {"code": "DONE", "name": "지원 종료"}
    assert "MY" not in body["codes"]  # its only code is not in use
    assert [t["typeCode"] for t in body["subcatTypes"]] == ["USER_DEFINED"]
    assert body["subcatTypes"][0]["userDefined"] is True
    assert [d["attrKey"] for d in body["projectAttrDefs"]] == ["k1"]
    regex = next(
        d for d in body["inputTypeAttrDefs"] if (d["inputType"], d["attrKey"]) == ("TEXT", "regex")
    )
    assert regex == {
        "inputType": "TEXT",
        "attrKey": "regex",
        "label": "입력 검증 · 정규식",
        "valueKind": "TEXT",
        "required": False,
        "multi": False,
        "sortOrder": 1,
    }


def test_default_source_is_labelled_as_a_source(api):
    defs = api.get("/api/v1/lookups", headers=PM).json()["inputTypeAttrDefs"]
    labels = {d["label"] for d in defs if d["attrKey"] == "default_source"}
    assert labels == {"기본값 출처"}


def test_form_builder_labels_follow_the_s8_wording(api):
    """P9zw: the S8 settings panel shows these DB labels with the form-builder wording."""
    body = api.get("/api/v1/lookups", headers=PM).json()
    labels = {(d["inputType"], d["attrKey"]): d["label"] for d in body["inputTypeAttrDefs"]}
    assert labels[("DROPDOWN", "option_query_id")] == "조회 쿼리"
    assert labels[("BUTTON", "option_query_id")] == "조회 쿼리"
    assert labels[("BUTTON", "multi_yn")] == "여러 개 선택 허용"
    assert {c["code"]: c["name"] for c in body["codes"]["OPTION_SOURCE"]} == {
        "STATIC": "직접 목록 작성",
        "QUERY": "쿼리로 가져오기",
        "API": "API로 가져오기",  # P9zzh (V027)
    }
    # P9zzh: the option API sits where the option query would, ahead of the multi switch.
    assert labels[("DROPDOWN", "option_api_key")] == "옵션 API"
    order = {(d["inputType"], d["attrKey"]): d["sortOrder"] for d in body["inputTypeAttrDefs"]}
    assert order[("BUTTON", "option_api_key")] < order[("BUTTON", "multi_yn")]


def test_systems_are_the_published_ones(api):
    from tests.db.helpers import create_system, publish_system, section, text_input

    s = publish_system(api, "JIRA", "P", section("common", text_input("x")), group="Tools")
    create_system(api, "DRAFTONLY", "PR")
    systems = api.get("/api/v1/lookups", headers=PM).json()["systems"]
    assert systems == [{"systemId": s["id"], "name": "JIRA name", "scope": "P", "group": "Tools"}]


def test_system_groups_are_every_used_name_once(api, admin_conn):
    from tests.db.helpers import create_system, publish_system, section

    publish_system(api, "A", "P", section("common"), group="infra")
    publish_system(api, "B", "P", section("common"), group="Infra")
    publish_system(api, "C", "P", section("common"), group="Infra")
    create_system(api, "D", group="Zeta")  # Draft only: its group still counts
    loose = publish_system(api, "E", "P", section("common"))
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = NULL WHERE SYSTEM_ID = :s", s=loose["id"]
        )
    admin_conn.commit()

    body = api.get("/api/v1/lookups", headers=PM).json()
    # Case-insensitive name order; names that differ only in case are separate groups.
    assert body["systemGroups"] == ["Infra", "infra", "Zeta"]
    assert {s["name"]: s["group"] for s in body["systems"]}["E name"] is None


def test_teams_come_from_hr_once_each(api):
    teams = api.get("/api/v1/lookups", headers=PM).json()["teams"]
    assert teams == [
        {"code": "DESIGN_SYS", "name": "team-DESIGN_SYS"},
        {"code": "SOC_DEV", "name": "team-SOC_DEV"},
    ]
