"""Draft → publish, display edits, discard, version list (ADR-0008)."""

import oracledb
import pytest

from tests.db.helpers import (
    ADMIN,
    PM,
    create_project,
    create_query,
    create_subcat,
    create_system,
    publish_system,
    put_draft,
    register,
    section,
    text_input,
)

SYS = "/api/v1/admin/systems"


def _draft(api, sid):
    return api.get(f"{SYS}/{sid}/draft", headers=ADMIN)


def _publish(api, sid, note=None):
    return api.post(f"{SYS}/{sid}/draft/publish", json={"note": note}, headers=ADMIN)


@pytest.fixture
def full_definition(api):
    """Common + Block Section with all four Input types, regex, static options, defaults."""
    create_subcat(api, "BLOCK", need_revision=True)
    q = create_query(api, "OPTION", "SELECT 'm1' VALUE, 'm1' LABEL FROM DUAL")
    return [
        section(
            "common",
            text_input(
                "jira_key", required=True, attrs=[{"key": "regex", "values": ["^[A-Z]+-[A-Z]$"]}]
            ),
            {
                "inputKey": "power_domain",
                "type": "DROPDOWN",
                "label": "Power Domain",
                "description": "도움말",
                "required": True,
                "attrs": [
                    {"key": "option_source", "values": ["STATIC"]},
                    {"key": "default_source", "values": ["STATIC"]},
                    {"key": "default_value", "values": ["PD_MAIN"]},
                ],
                "options": [
                    {"value": "PD_MAIN", "label": "Main"},
                    {"value": "PD_AUX", "label": "Aux"},
                ],
            },
            name="Common",  # fixed (spec.md → Section)
        ),
        section(
            "blk",
            {
                "inputKey": "owner_mods",
                "type": "BUTTON",
                "label": "담당 모듈",
                "attrs": [
                    {"key": "option_source", "values": ["QUERY"]},
                    {"key": "option_query_id", "values": [str(q)]},
                    {"key": "multi_yn", "values": ["Y"]},
                ],
            },
            {"inputKey": "perm_ok", "type": "CHECKBOX", "label": "권한 확인"},
            subcat="BLOCK",
            name="Block별 설정",
        ),
    ]


def _normalized(sections):
    """What GET returns for what was PUT (defaults filled in)."""
    out = []
    for s in sections:
        inputs = [
            {
                "description": None,
                "required": False,
                "attrs": [],
                "options": [],
                "reuse": None,
                "inputGroup": None,
                **i,
            }
            for i in s["inputs"]
        ]
        out.append(
            {
                "itemLabel": None,
                "itemDescription": None,
                "itemPlaceholder": None,
                **s,
                "inputs": inputs,
            }
        )
    return out


def test_draft_round_trips_and_survives_a_reload(api, full_definition):
    s = create_system(api)
    r = put_draft(api, s["id"], *full_definition)
    assert r.status_code == 200, r.json()
    got = _draft(api, s["id"]).json()
    assert got["sections"] == _normalized(full_definition)
    assert got["versionNo"] is None
    assert {c["kind"] for c in got["changes"]} == {"SECTION_ADDED", "INPUT_ADDED"}


def test_invalid_draft_is_rejected_and_the_saved_draft_is_kept(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a")))
    r = put_draft(api, s["id"], section("common", text_input("Bad-Key")))
    assert r.status_code == 400
    assert r.json()["fields"][0]["reason"] == "KEY_FORMAT"
    assert _draft(api, s["id"]).json()["sections"][0]["inputs"][0]["inputKey"] == "a"


def test_a_new_system_starts_with_a_common_section(api):
    s = create_system(api)
    assert _draft(api, s["id"]).json()["sections"] == [
        {
            "sectionKey": "common",
            "name": "Common",
            "subcatType": None,
            "minItems": 0,
            **NO_GUIDE,
            "inputs": [],
        }
    ]


def test_the_common_section_cannot_be_dropped(api):
    s = create_system(api)
    r = put_draft(api, s["id"], section("ud", text_input("a"), subcat="USER_DEFINED"))
    assert r.status_code == 409
    assert r.json()["fields"][0]["reason"] == "SECTION_COUNT"


def test_one_section_per_listed_sub_category(api):
    create_subcat(api, "BLOCK", need_revision=True)
    s = create_system(api)
    r = put_draft(
        api,
        s["id"],
        section("common"),
        section("b1", subcat="BLOCK"),
        section("b2", subcat="BLOCK"),
    )
    assert r.status_code == 409
    assert r.json()["fields"] == [
        {"sectionKey": "b2", "inputKey": None, "reason": "SECTION_COUNT", "detail": "BLOCK"}
    ]
    r = put_draft(
        api,
        s["id"],
        section("common"),
        section("u1", subcat="USER_DEFINED"),
        section("u2", subcat="USER_DEFINED"),
    )
    assert r.status_code == 200


def test_p_system_cannot_have_a_block_section(api):
    create_subcat(api, "BLOCK", need_revision=True)
    s = create_system(api, scope="P")
    r = put_draft(api, s["id"], section("common"), section("blk", subcat="BLOCK"))
    assert r.status_code == 409
    assert r.json()["fields"][0]["reason"] == "SUBCAT_NOT_ALLOWED"


def test_p_system_query_cannot_use_revision(api):
    s = create_system(api, scope="P")
    q = create_query(api, "OPTION", "SELECT :revision VALUE, 1 LABEL FROM DUAL")
    dd = {
        "inputKey": "dd",
        "type": "DROPDOWN",
        "label": "dd",
        "attrs": [
            {"key": "option_source", "values": ["QUERY"]},
            {"key": "option_query_id", "values": [str(q)]},
        ],
    }
    r = put_draft(api, s["id"], section("common", dd))
    assert r.status_code == 422
    assert r.json()["fields"] == [
        {
            "sectionKey": "common",
            "inputKey": "dd",
            "reason": "BIND_NOT_ALLOWED",
            "detail": "revision",
        }
    ]


def test_publish_makes_v1_and_ends_the_draft(api, full_definition):
    s = create_system(api)
    put_draft(api, s["id"], *full_definition)
    r = _publish(api, s["id"], "첫 발행")
    assert r.status_code == 200
    body = r.json()
    assert body["versionNo"] == 1
    assert ("INPUT_ADDED", "jira_key") in [(c["kind"], c["inputKey"]) for c in body["changes"]]
    assert _draft(api, s["id"]).status_code == 404
    sys_ = api.get(f"{SYS}/{s['id']}", headers=ADMIN).json()
    assert (sys_["latestVersionNo"], sys_["draftVersionId"]) == (1, None)
    v1 = api.get(f"/api/v1/admin/versions/{body['versionId']}", headers=ADMIN).json()
    assert v1["state"] == "PUBLISHED"
    assert v1["sections"] == _normalized(full_definition)


def test_draft_without_inputs_can_be_published(api):
    s = create_system(api)
    r = _publish(api, s["id"])
    assert r.status_code == 200, r.json()
    assert r.json()["versionNo"] == 1


def test_an_example_left_in_an_input_query_saves_but_does_not_publish(api):
    q = create_query(
        api,
        "OPTION",
        "SELECT <CODE_COLUMN> AS VALUE, <NAME_COLUMN> AS LABEL FROM <YOUR_TABLE>"
        " WHERE PROJECT = :project_code",
    )
    s = create_system(api)
    dropdown = {
        "inputKey": "mod",
        "type": "DROPDOWN",
        "label": "모듈",
        "attrs": [
            {"key": "option_source", "values": ["QUERY"]},
            {"key": "option_query_id", "values": [str(q)]},
        ],
    }
    put_draft(api, s["id"], section("common", dropdown))
    r = _publish(api, s["id"])
    assert r.status_code == 422, r.json()
    assert r.json()["code"] == "QUERY_REJECTED"
    assert [(f["reason"], f["detail"]) for f in r.json()["fields"]] == [
        ("TEMPLATE_PLACEHOLDER", "<CODE_COLUMN>"),
        ("TEMPLATE_PLACEHOLDER", "<NAME_COLUMN>"),
        ("TEMPLATE_PLACEHOLDER", "<YOUR_TABLE>"),
    ]
    assert {(f["sectionKey"], f["inputKey"]) for f in r.json()["fields"]} == {("common", "mod")}
    assert _draft(api, s["id"]).status_code == 200


def test_new_draft_copies_the_latest_published_version(api, full_definition):
    s = create_system(api)
    put_draft(api, s["id"], *full_definition)
    _publish(api, s["id"])
    r = api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    assert r.status_code == 201
    got = _draft(api, s["id"]).json()
    assert got["sections"] == _normalized(full_definition)
    assert got["changes"] == []
    assert api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN).status_code == 409


def test_changes_are_against_the_latest_published_version(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a"), text_input("b")))
    _publish(api, s["id"])
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    put_draft(api, s["id"], section("common", text_input("a", required=True), text_input("c")))
    got = [(c["kind"], c["inputKey"]) for c in _draft(api, s["id"]).json()["changes"]]
    assert got == [("INPUT_ADDED", "c"), ("INPUT_REMOVED", "b"), ("REQUIRED_CHANGED", "a")]


def test_a_published_version_shows_its_changes_against_the_one_before(api):
    """S8 버전 · 일괄 적용: "v1 → v2 변경 요약" (P9)."""
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a"), text_input("b")))
    v1 = _publish(api, s["id"]).json()["versionId"]
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    put_draft(api, s["id"], section("common", text_input("a"), text_input("c")))
    v2 = _publish(api, s["id"]).json()["versionId"]
    got = api.get(f"/api/v1/admin/versions/{v2}", headers=ADMIN).json()
    assert [(c["kind"], c["inputKey"]) for c in got["changes"]] == [
        ("INPUT_ADDED", "c"),
        ("INPUT_REMOVED", "b"),
    ]
    first = api.get(f"/api/v1/admin/versions/{v1}", headers=ADMIN).json()
    assert {c["kind"] for c in first["changes"]} == {"SECTION_ADDED", "INPUT_ADDED"}  # vs nothing


def test_version_list_counts_the_registrations_that_follow_each_version(api):
    s = publish_system(api, "S", "P", section("common", text_input("a")))
    p = create_project(api, "PRJ1", "One")
    register(api, s["id"], p["id"])
    got = api.get(f"{SYS}/{s['id']}/versions", headers=ADMIN).json()
    assert [(v["versionNo"], v["registrationCount"]) for v in got] == [(1, 1)]


def test_published_input_type_cannot_change(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a")))
    _publish(api, s["id"])
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    cb = {"inputKey": "a", "type": "CHECKBOX", "label": "a"}
    r = put_draft(api, s["id"], section("common", cb))
    assert r.status_code == 409
    assert r.json()["fields"][0]["reason"] == "TYPE_CHANGED"


def test_draft_only_input_can_change_type_between_saves(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a")))
    cb = {"inputKey": "a", "type": "CHECKBOX", "label": "a"}
    assert put_draft(api, s["id"], section("common", cb)).status_code == 200
    assert _draft(api, s["id"]).json()["sections"][0]["inputs"][0]["type"] == "CHECKBOX"


def test_discarding_a_draft_frees_its_new_keys(api, admin_conn):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a")))
    _publish(api, s["id"])
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    put_draft(api, s["id"], section("common", text_input("a"), text_input("new_x")))
    assert api.delete(f"{SYS}/{s['id']}/draft", headers=ADMIN).status_code == 204
    assert _draft(api, s["id"]).status_code == 404
    with admin_conn.cursor() as cur:
        cur.execute("SELECT INPUT_KEY FROM R_SYS_INPUT ORDER BY 1")
        assert [r[0] for r in cur.fetchall()] == ["a"]
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    cb = {"inputKey": "new_x", "type": "CHECKBOX", "label": "x"}
    assert put_draft(api, s["id"], section("common", text_input("a"), cb)).status_code == 200


def test_display_edit_on_the_latest_version_also_updates_the_draft(api):
    s = create_system(api)
    put_draft(
        api,
        s["id"],
        section("common", text_input("a"), text_input("b")),
        section("ud", text_input("c"), subcat="USER_DEFINED"),
    )
    v1 = _publish(api, s["id"]).json()["versionId"]
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    r = api.patch(
        f"/api/v1/admin/versions/{v1}/display",
        json={
            "inputs": [{"inputKey": "a", "label": "새 라벨", "description": "도움말"}],
            "sections": [{"sectionKey": "ud", "name": "보드 정보"}],
        },
        headers=ADMIN,
    )
    assert r.status_code == 200
    for got in (
        api.get(f"/api/v1/admin/versions/{v1}", headers=ADMIN).json(),
        _draft(api, s["id"]).json(),
    ):
        common, ud = got["sections"]
        assert ud["name"] == "보드 정보"
        a = common["inputs"][0]
        assert (a["label"], a["description"]) == ("새 라벨", "도움말")


def test_display_edit_keeps_the_common_section_named_common(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a")))
    v1 = _publish(api, s["id"]).json()["versionId"]
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    r = api.patch(
        f"/api/v1/admin/versions/{v1}/display",
        json={"sections": [{"sectionKey": "common", "name": "공통 정보"}]},
        headers=ADMIN,
    )
    assert r.status_code == 200
    for got in (
        api.get(f"/api/v1/admin/versions/{v1}", headers=ADMIN).json(),
        _draft(api, s["id"]).json(),
    ):
        assert got["sections"][0]["name"] == "Common"


def test_display_edit_can_reorder(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a"), text_input("b")))
    v1 = _publish(api, s["id"]).json()["versionId"]
    api.patch(
        f"/api/v1/admin/versions/{v1}/display",
        headers=ADMIN,
        json={"inputs": [{"inputKey": "a", "sortOrder": 2}, {"inputKey": "b", "sortOrder": 1}]},
    )
    got = api.get(f"/api/v1/admin/versions/{v1}", headers=ADMIN).json()
    assert [i["inputKey"] for i in got["sections"][0]["inputs"]] == ["b", "a"]


def test_display_edit_only_on_the_latest_published_version(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a")))
    v1 = _publish(api, s["id"]).json()["versionId"]
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    put_draft(api, s["id"], section("common", text_input("a"), text_input("b")))
    _publish(api, s["id"])
    r = api.patch(
        f"/api/v1/admin/versions/{v1}/display",
        headers=ADMIN,
        json={"inputs": [{"inputKey": "a", "label": "x"}]},
    )
    assert r.status_code == 409


def test_display_edit_with_an_unknown_key_is_400(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a")))
    v1 = _publish(api, s["id"]).json()["versionId"]
    r = api.patch(
        f"/api/v1/admin/versions/{v1}/display",
        headers=ADMIN,
        json={"inputs": [{"inputKey": "zzz", "label": "x"}]},
    )
    assert r.status_code == 400
    assert r.json()["fields"] == [{"field": "inputs", "reason": "UNKNOWN_KEY", "detail": "zzz"}]


def test_version_list_puts_the_draft_first(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a")))
    _publish(api, s["id"], "v1")
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    put_draft(api, s["id"], section("common", text_input("a"), text_input("b")))
    _publish(api, s["id"], "v2")
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    got = api.get(f"{SYS}/{s['id']}/versions", headers=ADMIN).json()
    assert [(v["versionNo"], v["state"], v["note"]) for v in got] == [
        (None, "DRAFT", None),
        (2, "PUBLISHED", "v2"),
        (1, "RETIRED", "v1"),  # nobody follows v1 (P9)
    ]
    assert got[1]["publishedBy"] == "adm01"


def test_saving_without_a_draft_is_404(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a")))
    _publish(api, s["id"])
    assert put_draft(api, s["id"], section("common", text_input("a"))).status_code == 404


# --- Input Group (P9zg) ----------------------------------------------------------------------


def _set_input_group(conn, system_id: int, group: str | None) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_INPUT_VER SET INPUT_GROUP = :g WHERE INPUT_ID IN"
            " (SELECT INPUT_ID FROM R_SYS_INPUT WHERE SYSTEM_ID = :s)",
            g=group,
            s=system_id,
        )


@pytest.mark.parametrize("group", ["Regression", None])
def test_the_db_takes_an_input_group_name_or_none(api, admin_conn, group):
    s = publish_system(api, "PRSYS", "PR", section("common", text_input("a")))
    _set_input_group(admin_conn, s["id"], group)
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT INPUT_GROUP FROM R_SYS_INPUT_VER WHERE INPUT_ID IN"
            " (SELECT INPUT_ID FROM R_SYS_INPUT WHERE SYSTEM_ID = :s)",
            s=s["id"],
        )
        assert cur.fetchall() == [(group,)]
    admin_conn.rollback()


def _groups(defn: dict) -> list[tuple[str, str | None]]:
    return [(i["inputKey"], i["inputGroup"]) for s in defn["sections"] for i in s["inputs"]]


def test_input_groups_go_through_draft_publish_and_the_next_draft(api):
    s = create_system(api)
    common = section(
        "common",
        text_input("a"),
        text_input("b", inputGroup="Regression"),
        text_input("c", inputGroup="Regression"),
    )
    assert put_draft(api, s["id"], common).status_code == 200
    expected = [("a", None), ("b", "Regression"), ("c", "Regression")]
    assert _groups(_draft(api, s["id"]).json()) == expected
    v1 = _publish(api, s["id"]).json()["versionId"]
    assert _groups(api.get(f"/api/v1/admin/versions/{v1}", headers=ADMIN).json()) == expected
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)  # copied from v1
    assert _groups(_draft(api, s["id"]).json()) == expected


def test_the_registration_form_carries_input_groups(api):
    s = publish_system(
        api, "S", "P", section("common", text_input("a"), text_input("b", inputGroup="Env"))
    )
    p = create_project(api, "PRJ1", "One")
    reg = register(api, s["id"], p["id"])
    form = api.get(f"/api/v1/registrations/{reg['id']}/form", headers=PM).json()
    assert _groups(form) == [("a", None), ("b", "Env")]


def _grouped_system(api):
    """v1 has a, Env[b, c], Item Section ud; its Draft adds Regression[d]."""
    s = create_system(api)
    common = section(
        "common",
        text_input("a"),
        text_input("b", inputGroup="Env"),
        text_input("c", inputGroup="Env"),
    )
    ud = section("ud", text_input("x"), subcat="USER_DEFINED", name="보드")
    put_draft(api, s["id"], common, ud)
    v1 = _publish(api, s["id"]).json()["versionId"]
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    common["inputs"].append(text_input("d", inputGroup="Regression"))
    assert put_draft(api, s["id"], common, ud).status_code == 200
    return s, v1


def _display(api, v1, **body):
    return api.patch(f"/api/v1/admin/versions/{v1}/display", json=body, headers=ADMIN)


def _keys(defn: dict) -> list[str]:
    return [i["inputKey"] for i in defn["sections"][0]["inputs"]]


@pytest.mark.parametrize("name", ["COMMON", "env", "Regression"])  # Regression: Draft only
def test_display_edit_cannot_rename_an_item_section_to_another_zone_name(api, name):
    s, v1 = _grouped_system(api)
    r = _display(api, v1, sections=[{"sectionKey": "ud", "name": name}])
    assert r.status_code == 400
    assert [(f["sectionKey"], f["reason"], f["detail"]) for f in r.json()["fields"]] == [
        ("ud", "DUPLICATE_GROUP_NAME", name)
    ]
    assert _draft(api, s["id"]).json()["sections"][1]["name"] == "보드"


def test_display_edit_cannot_split_an_input_group(api):
    s, v1 = _grouped_system(api)
    r = _display(
        api, v1, inputs=[{"inputKey": "a", "sortOrder": 3}, {"inputKey": "c", "sortOrder": 1}]
    )
    assert r.status_code == 409
    assert r.json()["fields"][0]["reason"] == "INPUT_GROUP_ORDER"
    published = api.get(f"/api/v1/admin/versions/{v1}", headers=ADMIN).json()
    assert _keys(published) == ["a", "b", "c"]
    assert _keys(_draft(api, s["id"]).json()) == ["a", "b", "c", "d"]


def test_display_edit_can_reorder_inside_an_input_group(api):
    s, v1 = _grouped_system(api)
    r = _display(
        api, v1, inputs=[{"inputKey": "b", "sortOrder": 3}, {"inputKey": "c", "sortOrder": 2}]
    )
    assert r.status_code == 200
    published = api.get(f"/api/v1/admin/versions/{v1}", headers=ADMIN).json()
    assert _keys(published) == ["a", "c", "b"]
    assert _keys(_draft(api, s["id"]).json()) == ["a", "c", "b", "d"]


def test_the_common_section_is_saved_as_common_whatever_name_is_sent(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a"), name="공통 정보"))
    assert _draft(api, s["id"]).json()["sections"][0]["name"] == "Common"


@pytest.mark.parametrize("group", [" Regression", "Regression ", " "])
def test_an_input_group_with_surrounding_spaces_is_refused_by_the_db(api, admin_conn, group):
    s = publish_system(api, "PRSYS", "PR", section("common", text_input("a")))
    with pytest.raises(oracledb.IntegrityError, match="R_CK_SYS_INPUT_VER_GROUP"):
        _set_input_group(admin_conn, s["id"], group)
    admin_conn.rollback()


# --- Item 입력 안내 (P9zq) ----------------------------------------------------------------------

GUIDE = {
    "itemLabel": "Dashboard",
    "itemDescription": "같은 Jira Project라도\nJQL별로 Dashboard를 추가하세요.",
    "itemPlaceholder": "예: ABC 버그 현황",
}
NO_GUIDE = dict.fromkeys(GUIDE)


def _guide(defn: dict, key: str = "ud") -> dict:
    s = next(s for s in defn["sections"] if s["sectionKey"] == key)
    return {k: s[k] for k in GUIDE}


def _guided(**guide) -> dict:
    return {**section("ud", text_input("jql"), subcat="USER_DEFINED", name="Dashboards"), **guide}


def test_item_guidance_goes_through_draft_publish_and_the_next_draft(api):
    s = create_system(api)
    assert put_draft(api, s["id"], section("common"), _guided(**GUIDE)).status_code == 200
    assert _guide(_draft(api, s["id"]).json()) == GUIDE
    v1 = _publish(api, s["id"]).json()["versionId"]
    assert _guide(api.get(f"/api/v1/admin/versions/{v1}", headers=ADMIN).json()) == GUIDE
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)  # copied from v1
    assert _guide(_draft(api, s["id"]).json()) == GUIDE


def test_sections_without_item_guidance_return_null(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a")), _guided())
    got = _draft(api, s["id"]).json()
    assert _guide(got, "common") == NO_GUIDE
    assert _guide(got) == NO_GUIDE


def test_the_registration_form_carries_item_guidance(api):
    s = publish_system(api, "S", "P", section("common"), _guided(**GUIDE))
    p = create_project(api, "PRJ1", "One")
    reg = register(api, s["id"], p["id"])
    form = api.get(f"/api/v1/registrations/{reg['id']}/form", headers=PM).json()
    assert _guide(form) == GUIDE


def test_draft_with_too_long_item_guidance_is_400_and_keeps_the_saved_draft(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common"), _guided(**GUIDE))
    r = put_draft(api, s["id"], section("common"), _guided(itemLabel="가" * 34))
    assert r.status_code == 400
    assert [(f["sectionKey"], f["reason"], f["detail"]) for f in r.json()["fields"]] == [
        ("ud", "ITEM_GUIDE_TOO_LONG", "itemLabel")
    ]
    assert _guide(_draft(api, s["id"]).json()) == GUIDE


def test_a_listed_section_cannot_take_item_guidance(api):
    create_subcat(api, "BLOCK", need_revision=False)
    s = create_system(api)
    blk = {**section("block", text_input("x"), subcat="BLOCK"), "itemLabel": "Block"}
    r = put_draft(api, s["id"], section("common"), blk)
    assert r.status_code == 400
    assert r.json()["fields"][0]["reason"] == "ITEM_GUIDE_NOT_ALLOWED"


def test_the_db_holds_item_guidance_at_its_byte_limits(api):
    s = create_system(api)
    full = {
        "itemLabel": "가" * 33 + "a",
        "itemDescription": "가" * 333 + "a",
        "itemPlaceholder": "가" * 66 + "ab",
    }
    assert put_draft(api, s["id"], section("common"), _guided(**full)).status_code == 200
    assert _guide(_draft(api, s["id"]).json()) == full


def _guided_v2(api):
    """v1 and v2 both have ud with GUIDE; v2 is the latest published and a Draft follows it."""
    s = create_system(api)
    put_draft(api, s["id"], section("common"), _guided(**GUIDE))
    v1 = _publish(api, s["id"]).json()["versionId"]
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    put_draft(api, s["id"], section("common", text_input("a")), _guided(**GUIDE))
    v2 = _publish(api, s["id"]).json()["versionId"]
    api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN)
    return s, v1, v2


def _version(api, vid):
    return api.get(f"/api/v1/admin/versions/{vid}", headers=ADMIN).json()


def test_display_edit_sets_item_guidance_on_the_latest_version_and_the_draft_only(api):
    s, v1, v2 = _guided_v2(api)
    r = _display(api, v2, sections=[{"sectionKey": "ud", "itemDescription": " 새 안내 "}])
    assert r.status_code == 200, r.json()
    changed = {**GUIDE, "itemDescription": "새 안내"}  # the others are kept
    assert _guide(_version(api, v2)) == changed
    assert _guide(_draft(api, s["id"]).json()) == changed
    assert _guide(_version(api, v1)) == GUIDE  # an old version is not edited


@pytest.mark.parametrize("cleared", [None, "  "])
def test_display_edit_clears_item_guidance_with_null_or_blank(api, cleared):
    s, _, v2 = _guided_v2(api)
    r = _display(api, v2, sections=[{"sectionKey": "ud", "itemPlaceholder": cleared}])
    assert r.status_code == 200, r.json()
    assert _guide(_version(api, v2)) == {**GUIDE, "itemPlaceholder": None}
    assert _guide(_draft(api, s["id"]).json()) == {**GUIDE, "itemPlaceholder": None}


def test_display_edit_of_the_name_keeps_item_guidance(api):
    _, _, v2 = _guided_v2(api)
    assert _display(api, v2, sections=[{"sectionKey": "ud", "name": "보드"}]).status_code == 200
    assert _guide(_version(api, v2)) == GUIDE


def test_display_edit_skips_a_draft_without_the_section(api):
    s, _, v2 = _guided_v2(api)
    put_draft(api, s["id"], section("common", text_input("a")))  # the Draft dropped ud
    r = _display(api, v2, sections=[{"sectionKey": "ud", "itemLabel": "보드"}])
    assert r.status_code == 200, r.json()
    assert _guide(_version(api, v2))["itemLabel"] == "보드"
    assert [x["sectionKey"] for x in _draft(api, s["id"]).json()["sections"]] == ["common"]


def test_display_edit_with_too_long_item_guidance_changes_nothing(api):
    s, _, v2 = _guided_v2(api)
    r = _display(api, v2, sections=[{"sectionKey": "ud", "itemPlaceholder": "가" * 67}])
    assert r.status_code == 400
    assert [(f["sectionKey"], f["reason"], f["detail"]) for f in r.json()["fields"]] == [
        ("ud", "ITEM_GUIDE_TOO_LONG", "itemPlaceholder")
    ]
    assert _guide(_version(api, v2)) == GUIDE
    assert _guide(_draft(api, s["id"]).json()) == GUIDE


def test_display_edit_cannot_give_the_common_section_item_guidance(api):
    _, _, v2 = _guided_v2(api)
    r = _display(api, v2, sections=[{"sectionKey": "common", "itemLabel": "x"}])
    assert r.status_code == 400
    assert r.json()["fields"][0]["reason"] == "ITEM_GUIDE_NOT_ALLOWED"


# --- Input label byte limit (R_SYS_INPUT_VER.LABEL VARCHAR2(200) bytes) ---------------------


def _labels(defn: dict) -> list[str]:
    return [i["label"] for s in defn["sections"] for i in s["inputs"]]


def test_draft_with_an_input_label_over_200_bytes_is_400_and_keeps_the_saved_draft(api):
    s = create_system(api)
    put_draft(api, s["id"], section("common", text_input("a", label="이름")))
    r = put_draft(api, s["id"], section("common", text_input("a", label="가" * 67)))  # 201 bytes
    assert r.status_code == 400, r.json()
    assert [(f["sectionKey"], f["inputKey"], f["reason"]) for f in r.json()["fields"]] == [
        ("common", "a", "LABEL_TOO_LONG")
    ]
    assert _labels(_draft(api, s["id"]).json()) == ["이름"]


def test_the_db_holds_an_input_label_of_200_bytes(api):
    s = create_system(api)
    label = "가" * 66 + "ab"
    assert (
        put_draft(api, s["id"], section("common", text_input("a", label=label))).status_code == 200
    )
    assert _labels(_draft(api, s["id"]).json()) == [label]


def test_display_edit_with_an_input_label_over_200_bytes_changes_nothing(api):
    s = publish_system(api, "LBL", "P", section("common", text_input("a", label="이름")))
    vid = s["latestVersionId"]
    r = _display(api, vid, inputs=[{"inputKey": "a", "label": "가" * 67}])
    assert r.status_code == 400, r.json()
    assert r.json()["code"] == "VALIDATION_FAILED"
    assert [(f["inputKey"], f["reason"]) for f in r.json()["fields"]] == [("a", "LABEL_TOO_LONG")]
    assert _labels(api.get(f"/api/v1/admin/versions/{vid}", headers=ADMIN).json()) == ["이름"]
