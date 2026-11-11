"""Value save checks that run queries (P5): query options, Block/Label Items, Checkbox Actions.

spec.md → 저장과 동시 편집, Sub Category Section, ADMIN Query 바인드 변수 (Action 재실행).
"""

import pytest

from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    create_query,
    publish_system,
    register,
    section,
    text_input,
)

REG = "/api/v1/registrations"


def query_dropdown(key: str, query_id: int, **kw) -> dict:
    attrs = [
        {"key": "option_source", "values": ["QUERY"]},
        {"key": "option_query_id", "values": [str(query_id)]},
        *kw.pop("attrs", []),
    ]
    return {"inputKey": key, "type": "DROPDOWN", "label": key, "attrs": attrs, **kw}


def sql_checkbox(key: str, query_id: int) -> dict:
    attrs = [
        {"key": "action_type", "values": ["SQL"]},
        {"key": "action_query_id", "values": [str(query_id)]},
    ]
    return {"inputKey": key, "type": "CHECKBOX", "label": key, "attrs": attrs}


def plugin_checkbox(key: str, value: str) -> dict:
    attrs = [
        {"key": "action_type", "values": ["PLUGIN"]},
        {"key": "action_key", "values": ["dev_prefix"]},
        {"key": "action_param.value", "values": [value]},
    ]
    return {"inputKey": key, "type": "CHECKBOX", "label": key, "attrs": attrs}


def change(key, values, item=None, **kw):
    return {"inputKey": key, "item": item, "values": values, **kw}


def _save(api, reg_id, *changes, **extra):
    return api.patch(f"{REG}/{reg_id}/values", json={"changes": list(changes), **extra}, headers=PM)


def _form(api, reg_id):
    return api.get(f"{REG}/{reg_id}/form", headers=PM).json()


def _cell(form, key, item=None):
    v = next((v for v in form["values"] if v["inputKey"] == key and v["item"] == item), None)
    return v and v["values"]


def _verified_at(conn, reg_id, key):
    with conn.cursor() as cur:
        cur.execute(
            "SELECT v.VERIFIED_AT FROM R_REG_VALUE v JOIN R_SYS_INPUT i ON i.INPUT_ID = v.INPUT_ID"
            " WHERE v.REG_ID = :r AND i.INPUT_KEY = :k",
            r=reg_id,
            k=key,
        )
        row = cur.fetchone()
    return row and row[0]


@pytest.fixture
def project(api):
    p = create_project(api, "PRJ7", "Seven")
    return {"id": p["id"], "rev": add_revision(api, p["id"], "EVT1")["id"]}


# --- query options ---------------------------------------------------------------------------


@pytest.fixture
def mods_system(api):
    """`mods` lists '<jira_key>-1' and '<jira_key>-2'; `broken` has a failing option query."""
    mods = create_query(
        api,
        "OPTION",
        "SELECT :in_jira_key || '-' || LEVEL VALUE, 'm' LABEL FROM DUAL CONNECT BY LEVEL <= 2",
    )
    broken = create_query(api, "OPTION", "SELECT 1/0 VALUE, 'x' LABEL FROM DUAL")
    return publish_system(
        api,
        "MODS",
        "PR",
        section(
            "common",
            text_input("jira_key"),
            query_dropdown("mods", mods),
            query_dropdown("broken", broken),
            text_input("memo"),
        ),
    )


def test_a_query_option_value_must_be_in_the_list(api, project, mods_system):
    reg = register(api, mods_system["id"], project["id"], project["rev"])
    r = _save(api, reg["id"], change("jira_key", ["A"]), change("mods", ["B-1"]))
    assert r.status_code == 400
    assert r.json()["fields"] == [{"inputKey": "mods", "item": None, "reason": "NOT_IN_OPTIONS"}]
    assert _cell(_form(api, reg["id"]), "jira_key") is None  # nothing saved

    r = _save(api, reg["id"], change("jira_key", ["A"]), change("mods", ["A-2"]))
    assert r.status_code == 200, r.json()


def test_changing_the_referenced_input_rechecks_the_chosen_option(api, project, mods_system):
    reg = register(api, mods_system["id"], project["id"], project["rev"])
    assert (
        _save(api, reg["id"], change("jira_key", ["A"]), change("mods", ["A-1"])).status_code == 200
    )
    assert _save(api, reg["id"], change("memo", ["x"])).status_code == 200  # not rechecked

    r = _save(api, reg["id"], change("jira_key", ["B"]))
    assert r.status_code == 400
    assert r.json()["fields"] == [{"inputKey": "mods", "item": None, "reason": "NOT_IN_OPTIONS"}]


def test_a_failing_option_query_blocks_the_save(api, project, mods_system):
    reg = register(api, mods_system["id"], project["id"], project["rev"])
    r = _save(api, reg["id"], change("broken", ["1"]))
    assert r.status_code == 400
    assert r.json()["fields"][0]["reason"] == "OPTIONS_UNAVAILABLE"


def test_an_option_with_its_reference_empty_is_not_in_the_options(api, project, mods_system):
    reg = register(api, mods_system["id"], project["id"], project["rev"])
    r = _save(api, reg["id"], change("mods", ["A-1"]))
    assert r.json()["fields"][0]["reason"] == "NOT_IN_OPTIONS"


def test_a_default_outside_the_option_query_is_dropped_with_a_warning(api, project):
    opts = create_query(api, "OPTION", "SELECT 'PD_MAIN' VALUE, 'Main' LABEL FROM DUAL")
    old = create_query(api, "DEFAULT", "SELECT 'PD_OLD' VALUE FROM DUAL")
    # Query options take a query default only (spec.md → 값의 출처와 기본값, P9zu).
    default = [
        {"key": "default_source", "values": ["QUERY"]},
        {"key": "default_query_id", "values": [str(old)]},
    ]
    s = publish_system(
        api, "PD", "PR", section("common", query_dropdown("pd", opts, attrs=default))
    )
    r = register(api, s["id"], project["id"], project["rev"])
    assert r["warnings"] == [{"inputKey": "pd", "item": None, "reason": "DEFAULT_NOT_IN_OPTIONS"}]
    assert _cell(_form(api, r["id"]), "pd") is None


# --- Block / Label Items ---------------------------------------------------------------------


@pytest.fixture
def block_system(api, admin_conn):
    q = create_query(
        api,
        "SUBCAT_LIST",
        "SELECT BLOCK_NAME VALUE FROM DEV_BLOCK"
        " WHERE PROJECT_CODE = :project_code AND REVISION = :revision",
    )
    r = api.post(
        "/api/v1/admin/subcat-types",
        json={"typeCode": "BLK", "typeName": "Blk", "needRevision": True, "listQueryId": q},
        headers=ADMIN,
    )
    assert r.status_code == 201, r.json()
    _set_blocks(admin_conn, ["CPU", "NPU"])
    s = publish_system(
        api, "BLKSYS", "PR", section("common"), section("blk", text_input("spec"), subcat="BLK")
    )
    return {**s, "query": q}


def _set_blocks(conn, names):
    with conn.cursor() as cur:
        cur.execute("DELETE FROM DEV_BLOCK")
        cur.executemany(
            "INSERT INTO DEV_BLOCK (PROJECT_CODE, REVISION, BLOCK_NAME)"
            " VALUES ('PRJ7', 'EVT1', :1)",
            [(n,) for n in names],
        )
    conn.commit()


def _items(*names, section_key="blk"):
    return [{"sectionKey": section_key, "name": n} for n in names]


def test_a_new_block_item_must_be_in_the_list(api, project, block_system):
    reg = register(api, block_system["id"], project["id"], project["rev"])
    r = _save(api, reg["id"], itemsAdded=_items("CPU", "GPU"))
    assert r.status_code == 400
    assert r.json()["fields"] == [{"sectionKey": "blk", "item": "GPU", "reason": "NOT_IN_LIST"}]
    assert _save(api, reg["id"], itemsAdded=_items("CPU", "NPU")).status_code == 200


def test_an_item_that_left_the_list_is_kept_and_flagged_but_cannot_come_back(
    api, admin_conn, project, block_system
):
    reg = register(api, block_system["id"], project["id"], project["rev"])
    _save(api, reg["id"], change("spec", ["n.yaml"], "NPU"), itemsAdded=_items("CPU", "NPU"))
    _set_blocks(admin_conn, ["CPU"])

    form = _form(api, reg["id"])
    assert [(i["name"], i["inSourceList"]) for i in form["items"]] == [
        ("CPU", True),
        ("NPU", False),
    ]
    assert _save(api, reg["id"], change("spec", ["n2.yaml"], "NPU")).status_code == 200
    assert _save(api, reg["id"], itemsRemoved=_items("NPU")).status_code == 200
    r = _save(api, reg["id"], itemsAdded=_items("NPU"))
    assert r.json()["fields"] == [{"sectionKey": "blk", "item": "NPU", "reason": "NOT_IN_LIST"}]


def test_a_failing_list_query_blocks_new_items_but_not_the_form(api, project, block_system):
    reg = register(api, block_system["id"], project["id"], project["rev"])
    _save(api, reg["id"], itemsAdded=_items("CPU"))
    r = api.patch(
        f"/api/v1/admin/queries/{block_system['query']}",
        json={"sqlText": "SELECT TO_CHAR(1/0) VALUE FROM DUAL"},
        headers=ADMIN,
    )
    assert r.status_code == 200, r.json()

    assert [i["inSourceList"] for i in _form(api, reg["id"])["items"]] == [True]
    r = _save(api, reg["id"], itemsAdded=_items("NPU"))
    assert r.json()["fields"] == [
        {"sectionKey": "blk", "item": "NPU", "reason": "LIST_UNAVAILABLE"}
    ]


# --- Checkbox Actions ------------------------------------------------------------------------


@pytest.fixture
def perm_system(api):
    perm = create_query(
        api,
        "ACTION",
        "SELECT CASE WHEN :in_jira_key LIKE 'OK%' THEN 'OK' ELSE 'FAIL' END STATUS,"
        " 'no ' || :in_jira_key MESSAGE FROM DUAL",
    )
    per_item = create_query(
        api,
        "ACTION",
        "SELECT CASE WHEN :in_spec LIKE 'OK%' THEN 'OK' ELSE 'FAIL' END STATUS, 'm' MESSAGE"
        " FROM DUAL",
    )
    return publish_system(
        api,
        "PERM",
        "PR",
        section(
            "common",
            text_input("jira_key"),
            text_input("memo"),
            sql_checkbox("perm_ok", perm),
            plugin_checkbox("plug_ok", "{{in.jira_key}}"),
        ),
        section("ud", text_input("spec"), sql_checkbox("spec_ok", per_item), subcat="USER_DEFINED"),
    )


def test_a_passing_check_is_saved_with_its_time(api, admin_conn, project, perm_system):
    reg = register(api, perm_system["id"], project["id"], project["rev"])
    r = _save(api, reg["id"], change("jira_key", ["OK-1"]), change("perm_ok", ["Y"]))
    assert r.status_code == 200, r.json()
    assert r.json()["invalidated"] == []
    assert _cell(_form(api, reg["id"]), "perm_ok") == ["Y"]
    assert _verified_at(admin_conn, reg["id"], "perm_ok") is not None


def test_a_failing_check_is_cleared_and_the_rest_is_saved(api, project, perm_system):
    reg = register(api, perm_system["id"], project["id"], project["rev"])
    r = _save(api, reg["id"], change("jira_key", ["NO-1"]), change("perm_ok", ["Y"]))
    assert r.status_code == 200, r.json()
    assert r.json()["invalidated"] == [
        {"inputKey": "perm_ok", "item": None, "reason": "ACTION_FAIL", "message": "no NO-1"}
    ]
    form = _form(api, reg["id"])
    assert (_cell(form, "jira_key"), _cell(form, "perm_ok")) == (["NO-1"], None)


def test_changing_the_referenced_input_reruns_a_kept_check(api, admin_conn, project, perm_system):
    reg = register(api, perm_system["id"], project["id"], project["rev"])
    _save(
        api,
        reg["id"],
        change("jira_key", ["OK-1"]),
        change("perm_ok", ["Y"]),
        change("plug_ok", ["Y"]),
    )
    first = _verified_at(admin_conn, reg["id"], "perm_ok")

    r = _save(api, reg["id"], change("memo", ["x"]))  # not referenced: no rerun
    assert r.json()["invalidated"] == []
    assert _verified_at(admin_conn, reg["id"], "perm_ok") == first

    r = _save(api, reg["id"], change("jira_key", ["NO-2"]))
    assert sorted((i["inputKey"], i["reason"]) for i in r.json()["invalidated"]) == [
        ("perm_ok", "ACTION_FAIL"),
        ("plug_ok", "ACTION_FAIL"),
    ]
    form = _form(api, reg["id"])
    assert (_cell(form, "perm_ok"), _cell(form, "plug_ok")) == (None, None)


def test_an_execution_error_clears_the_check(api, project, perm_system):
    reg = register(api, perm_system["id"], project["id"], project["rev"])
    r = _save(api, reg["id"], change("jira_key", ["ERROR"]), change("plug_ok", ["Y"]))
    assert [(i["inputKey"], i["reason"]) for i in r.json()["invalidated"]] == [
        ("plug_ok", "ACTION_ERROR")
    ]


def test_a_check_with_its_reference_empty_is_cleared(api, project, perm_system):
    reg = register(api, perm_system["id"], project["id"], project["rev"])
    r = _save(api, reg["id"], change("perm_ok", ["Y"]))
    assert [(i["inputKey"], i["reason"]) for i in r.json()["invalidated"]] == [
        ("perm_ok", "ACTION_ERROR")
    ]


def test_an_item_check_uses_the_same_item_value(api, project, perm_system):
    reg = register(api, perm_system["id"], project["id"], project["rev"])
    r = _save(
        api,
        reg["id"],
        change("spec", ["OK-a"], "A"),
        change("spec_ok", ["Y"], "A"),
        change("spec", ["NO-b"], "B"),
        change("spec_ok", ["Y"], "B"),
        itemsAdded=_items("A", "B", section_key="ud"),
    )
    assert [(i["inputKey"], i["item"]) for i in r.json()["invalidated"]] == [("spec_ok", "B")]


def test_checks_on_create_are_run_too(api, project, perm_system):
    r = register(
        api,
        perm_system["id"],
        project["id"],
        project["rev"],
        changes=[change("jira_key", ["NO-1"]), change("perm_ok", ["Y"])],
    )
    assert [i["inputKey"] for i in r["invalidated"]] == ["perm_ok"]


def test_a_copied_check_counts_as_newly_checked(api, project, perm_system):
    reg = register(api, perm_system["id"], project["id"], project["rev"])
    r = _save(
        api,
        reg["id"],
        change("jira_key", ["NO-1"], source="COPY"),
        change("perm_ok", ["Y"], source="COPY"),
    )
    assert [i["inputKey"] for i in r.json()["invalidated"]] == ["perm_ok"]
