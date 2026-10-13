"""/admin/systems: basic info, owners, delete (P2 part; registration rules arrive in P4/P6)."""

from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    add_user,
    create_project,
    create_subcat,
    create_system,
    publish_system,
    put_draft,
    register,
    section,
    text_input,
)

BASE = "/api/v1/admin/systems"


def test_pm_is_forbidden(api):
    assert api.get(BASE, headers=PM).status_code == 403
    assert api.post(BASE, json={}, headers=PM).status_code == 403


def test_create_makes_an_unpublished_system_with_a_draft(api):
    s = create_system(api, "BUSCFG", "PR")
    assert s["systemCode"] == "BUSCFG"
    assert s["scope"] == "PR"
    assert s["use"] is True
    assert s["owners"] == []
    assert s["latestVersionNo"] is None
    assert s["draftVersionId"] is not None
    assert s["updatedBy"] == "adm01"
    draft = api.get(f"{BASE}/{s['id']}/draft", headers=ADMIN).json()
    assert [x["sectionKey"] for x in draft["sections"]] == ["common"]
    assert draft["state"] == "DRAFT"


def test_duplicate_code_is_409(api):
    create_system(api, "A")
    r = _post(api, systemCode="A", systemGroup="Core")
    assert r.status_code == 409


def test_code_must_be_upper_case_letters_digits_and_underscores(api):
    for bad in ["bus_cfg", "1BUS", "_BUS", "BUS CFG", "버스", "A" * 31]:
        r = _post(api, systemCode=bad, systemGroup="Core")
        assert r.status_code == 400, bad
        assert [f["field"] for f in r.json()["fields"]] == ["systemCode"], bad
    assert create_system(api, "BUS_CFG_2")["systemCode"] == "BUS_CFG_2"


def _post(api, **body):
    return api.post(
        BASE, json={"systemCode": "G", "systemName": "x", "scope": "P", **body}, headers=ADMIN
    )


def _set_group_in_db(admin_conn, system_id: int, group: str | None) -> None:
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = :g WHERE SYSTEM_ID = :s", g=group, s=system_id
        )
    admin_conn.commit()


def test_create_stores_the_group_trimmed_with_its_case(api):
    r = _post(api, systemGroup="  infra ")
    assert r.status_code == 201, r.json()
    assert r.json()["systemGroup"] == "infra"
    assert api.get(BASE, headers=ADMIN).json()[0]["systemGroup"] == "infra"


def test_create_needs_a_usable_group(api):
    for body in [
        {},
        {"systemGroup": None},
        {"systemGroup": "   "},
        {"systemGroup": "a" * 101},
        {"systemGroup": "가" * 34},
        {"systemGroup": "__NONE__"},
    ]:
        r = _post(api, **body)
        assert r.status_code == 400, body
        assert r.json()["code"] == "VALIDATION_FAILED"
        assert [f["field"] for f in r.json()["fields"]] == ["systemGroup"], body
    assert _post(api, systemGroup="가" * 33).status_code == 201  # 99 bytes


def test_patch_changes_the_group_and_keeps_it_when_left_out(api):
    s = create_system(api, group="Infra")
    for body in [{"systemName": "새 이름"}, {"systemGroup": None}]:
        r = api.patch(f"{BASE}/{s['id']}", json=body, headers=ADMIN)
        assert r.status_code == 200, r.json()
        assert r.json()["systemGroup"] == "Infra", body
    r = api.patch(f"{BASE}/{s['id']}", json={"systemGroup": " Platform "}, headers=ADMIN)
    assert r.json()["systemGroup"] == "Platform"


def test_patch_cannot_empty_the_group(api):
    s = create_system(api, group="Infra")
    for bad in ["", "  ", "__NONE__", "a" * 101]:
        r = api.patch(f"{BASE}/{s['id']}", json={"systemGroup": bad}, headers=ADMIN)
        assert r.status_code == 400, bad
        assert [f["field"] for f in r.json()["fields"]] == ["systemGroup"], bad
    assert api.get(f"{BASE}/{s['id']}", headers=ADMIN).json()["systemGroup"] == "Infra"


def test_an_unclassified_system_saves_other_info_and_can_get_a_group(api, admin_conn):
    s = create_system(api)
    _set_group_in_db(admin_conn, s["id"], None)  # made before groups existed
    assert api.get(f"{BASE}/{s['id']}", headers=ADMIN).json()["systemGroup"] is None
    r = api.patch(f"{BASE}/{s['id']}", json={"description": "설명"}, headers=ADMIN)
    assert (r.json()["description"], r.json()["systemGroup"]) == ("설명", None)
    r = api.patch(f"{BASE}/{s['id']}", json={"systemGroup": "Infra"}, headers=ADMIN)
    assert r.json()["systemGroup"] == "Infra"


def test_list_is_ordered_by_code(api):
    create_system(api, "B")
    create_system(api, "A")
    assert [s["systemCode"] for s in api.get(BASE, headers=ADMIN).json()] == ["A", "B"]


def test_missing_system_is_404(api):
    assert api.get(f"{BASE}/999999", headers=ADMIN).status_code == 404


def test_patch_basic_info(api):
    s = create_system(api)
    r = api.patch(
        f"{BASE}/{s['id']}",
        json={"systemName": "새 이름", "description": "설명", "use": False},
        headers=ADMIN,
    )
    assert r.status_code == 200
    got = r.json()
    assert (got["systemName"], got["description"], got["use"]) == ("새 이름", "설명", False)
    assert got["systemCode"] == s["systemCode"]


def test_scope_change_is_blocked_when_the_draft_breaks_the_new_scope(api):
    create_subcat(api, "BLOCK", need_revision=True)
    s = create_system(api, scope="PR")
    r = put_draft(api, s["id"], section("common"), section("blk", text_input("a"), subcat="BLOCK"))
    assert r.status_code == 200
    r = api.patch(f"{BASE}/{s['id']}", json={"scope": "P"}, headers=ADMIN)
    assert r.status_code == 409
    assert r.json()["fields"][0]["reason"] == "SUBCAT_NOT_ALLOWED"
    assert api.get(f"{BASE}/{s['id']}", headers=ADMIN).json()["scope"] == "PR"


def test_scope_change_is_blocked_by_revision_binds_in_the_published_version(api):
    s = create_system(api, scope="PR")
    q = api.post(
        "/api/v1/admin/queries",
        headers=ADMIN,
        json={"purpose": "OPTION", "sqlText": "SELECT :revision VALUE, 1 LABEL FROM DUAL"},
    ).json()["id"]
    dd = {
        "inputKey": "dd",
        "type": "DROPDOWN",
        "label": "dd",
        "attrs": [
            {"key": "option_source", "values": ["QUERY"]},
            {"key": "option_query_id", "values": [str(q)]},
        ],
    }
    put_draft(api, s["id"], section("common", dd))
    assert api.post(f"{BASE}/{s['id']}/draft/publish", json={}, headers=ADMIN).status_code == 200
    r = api.patch(f"{BASE}/{s['id']}", json={"scope": "P"}, headers=ADMIN)
    assert r.status_code == 409
    field = r.json()["fields"][0]
    assert (field["inputKey"], field["detail"]) == ("dd", "revision")


def test_scope_change_is_allowed_otherwise(api):
    s = create_system(api, scope="PR")
    put_draft(api, s["id"], section("common", text_input("a")))
    r = api.patch(f"{BASE}/{s['id']}", json={"scope": "P"}, headers=ADMIN)
    assert r.status_code == 200
    assert r.json()["scope"] == "P"


def test_owners_are_replaced_and_shown_with_names(api, admin_conn):
    add_user(admin_conn, "own1", "T1")
    s = create_system(api)
    r = api.put(f"{BASE}/{s['id']}/owners", json={"userIds": ["own1", "adm01"]}, headers=ADMIN)
    assert r.status_code == 200
    assert r.json()["owners"] == [
        {"userId": "adm01", "name": "name-adm01"},
        {"userId": "own1", "name": "name-own1"},
    ]
    r = api.put(f"{BASE}/{s['id']}/owners", json={"userIds": ["own1"]}, headers=ADMIN)
    assert [o["userId"] for o in r.json()["owners"]] == ["own1"]


def test_owner_knox_id_not_in_hr_is_saved_as_typed(api):
    """ADR-0024: no HR check; an ID HR does not know shows as the ID itself."""
    s = create_system(api)
    r = api.put(f"{BASE}/{s['id']}/owners", json={"userIds": ["ghost"]}, headers=ADMIN)
    assert r.status_code == 200
    assert r.json()["owners"] == [{"userId": "ghost", "name": "ghost"}]


def test_owner_ids_are_trimmed_and_blanks_and_duplicates_dropped(api):
    s = create_system(api)
    body = {"userIds": [" adm01 ", "", "  ", "adm01", "ghost"]}
    r = api.put(f"{BASE}/{s['id']}/owners", json=body, headers=ADMIN)
    assert r.status_code == 200
    assert [o["userId"] for o in r.json()["owners"]] == ["adm01", "ghost"]


def test_owner_id_longer_than_50_is_400(api):
    s = create_system(api)
    r = api.put(f"{BASE}/{s['id']}/owners", json={"userIds": ["a" * 51]}, headers=ADMIN)
    assert r.status_code == 400


def test_create_saves_description_and_owners_at_once(api):
    r = _post(
        api,
        systemCode="NEWSYS",
        systemGroup="Core",
        description="설명",
        ownerIds=[" adm01", "ghost", "ghost", ""],
    )
    assert r.status_code == 201
    s = r.json()
    assert s["description"] == "설명"
    assert s["owners"] == [
        {"userId": "adm01", "name": "name-adm01"},
        {"userId": "ghost", "name": "ghost"},
    ]


def test_create_without_owners_has_none(api):
    r = _post(api, systemCode="NOOWN", systemGroup="Core")
    assert r.status_code == 201
    assert r.json()["owners"] == []


def test_system_counts_ongoing_and_all_registrations(api):
    """S7 등록 수(진행/전체): 진행 = INCOMPLETE + IN_PROGRESS."""
    s = publish_system(api, "S", "PR", section("common", text_input("a", required=True)))
    assert s["registrations"] == {"ongoing": 0, "total": 0}
    p = create_project(api, "PRJ1", "One")
    revs = [add_revision(api, p["id"], n, "2027-12-31") for n in ("EVT0", "EVT1", "EVT2")]
    regs = [register(api, s["id"], p["id"], r["id"]) for r in revs]
    api.post(f"/api/v1/registrations/{regs[0]['id']}/deactivate", headers=PM)
    listed = next(x for x in api.get(BASE, headers=ADMIN).json() if x["id"] == s["id"])
    assert listed["registrations"] == {"ongoing": 2, "total": 3}


def test_delete_removes_the_system_and_its_definitions(api, admin_conn):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a")))
    api.post(f"{BASE}/{s['id']}/draft/publish", json={}, headers=ADMIN)
    api.post(f"{BASE}/{s['id']}/draft", headers=ADMIN)
    api.put(f"{BASE}/{s['id']}/owners", json={"userIds": ["adm01"]}, headers=ADMIN)
    assert api.delete(f"{BASE}/{s['id']}", headers=ADMIN).status_code == 204
    assert api.get(f"{BASE}/{s['id']}", headers=ADMIN).status_code == 404
    with admin_conn.cursor() as cur:
        tables = ("R_SYS_INPUT", "R_SYS_SECTION", "R_SYS_VERSION", "R_SYS_OWNER", "R_SYS_INPUT_VER")
        for table in tables:
            cur.execute(f"SELECT COUNT(*) FROM {table}")
            assert cur.fetchone()[0] == 0, table
