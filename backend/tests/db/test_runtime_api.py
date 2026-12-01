"""POST /runtime/options · /runtime/action · /runtime/subcat-candidates (P5).

They bind (System, version, Project, Revision) and the screen's current values (formValues), so
they work before a Registration exists and before the PM saves (spec.md → ADMIN Query 바인드 변수).
"""

import pytest

from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    create_query,
    publish_system,
    section,
    text_input,
)

RT = "/api/v1/runtime"


def query_button(key: str, query_id: int, **kw) -> dict:
    attrs = [
        {"key": "option_source", "values": ["QUERY"]},
        {"key": "option_query_id", "values": [str(query_id)]},
    ]
    return {"inputKey": key, "type": "BUTTON", "label": key, "attrs": attrs, **kw}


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


@pytest.fixture
def project(api):
    p = create_project(api, "PRJ7", "Seven")
    return {"id": p["id"], "code": "PRJ7", "rev": add_revision(api, p["id"], "EVT1")["id"]}


@pytest.fixture
def system(api):
    mods = create_query(
        api,
        "OPTION",
        "SELECT :in_jira_key || '-' || :project_code || '-' || :revision VALUE,"
        " 'mod' LABEL FROM DUAL",
    )
    per_item = create_query(
        api, "OPTION", "SELECT :item_name || ':' || :in_spec VALUE, 'x' LABEL FROM DUAL"
    )
    perm = create_query(
        api,
        "ACTION",
        "SELECT CASE WHEN :in_jira_key LIKE 'OK%' THEN 'OK' ELSE 'FAIL' END STATUS,"
        " 'no ' || :in_jira_key MESSAGE FROM DUAL",
    )
    broken = create_query(api, "ACTION", "SELECT 1/0 STATUS, 'x' MESSAGE FROM DUAL")
    s = publish_system(
        api,
        "RT",
        "PR",
        section(
            "common",
            text_input("jira_key"),
            query_button("mods", mods),
            sql_checkbox("perm_ok", perm),
            sql_checkbox("broken_ok", broken),
            plugin_checkbox("plug_ok", "{{in.jira_key}}"),
        ),
        section(
            "ud", text_input("spec"), query_button("per_item", per_item), subcat="USER_DEFINED"
        ),
    )
    return {"id": s["id"], "version": s["latestVersionId"]}


def _body(system, project, **kw) -> dict:
    return {
        "systemId": system["id"],
        "versionId": system["version"],
        "projectId": project["id"],
        "revisionId": project["rev"],
        **kw,
    }


def _post(api, path, body):
    return api.post(f"{RT}/{path}", json=body, headers=PM)


# --- options ---------------------------------------------------------------------------------


def test_options_bind_the_unsaved_screen_value_and_the_target(api, system, project):
    body = _body(system, project, inputKey="mods", formValues={"common": {"jira_key": "DV-A"}})
    r = _post(api, "options", body)
    assert r.status_code == 200, r.json()
    assert r.json() == {
        "options": [{"value": "DV-A-PRJ7-EVT1", "label": "mod"}],
        "truncated": False,
    }


def test_options_need_the_referenced_input(api, system, project):
    r = _post(api, "options", _body(system, project, inputKey="mods", formValues={"common": {}}))
    assert r.status_code == 400
    assert r.json()["fields"] == [{"inputKey": "jira_key", "item": None, "reason": "INPUT_EMPTY"}]


def test_an_option_query_that_fails_is_422_with_an_english_message(api, project):
    # The PM sees this message under the field (P9zze: PM-visible server messages are English).
    broken = create_query(api, "OPTION", "SELECT 1/0 VALUE, 'x' LABEL FROM DUAL")
    s = publish_system(api, "RTX", "PR", section("common", query_button("opts", broken)))
    body = _body({"id": s["id"], "version": s["latestVersionId"]}, project, inputKey="opts")
    r = _post(api, "options", {**body, "formValues": {"common": {}}})
    assert r.status_code == 422
    assert r.json()["code"] == "QUERY_REJECTED"
    assert r.json()["message"] == "The query could not run"
    assert r.json()["fields"][0]["reason"] == "SQL_ERROR"


def test_an_item_input_binds_its_item_and_the_same_item_values(api, system, project):
    body = _body(
        system,
        project,
        inputKey="per_item",
        item="Core",
        formValues={"common": {}, "item": {"spec": "s.yaml"}},
    )
    assert _post(api, "options", body).json()["options"] == [{"value": "Core:s.yaml", "label": "x"}]


def test_forms_tell_which_version_to_run_against(api, system, project):
    r = api.get(
        f"/api/v1/systems/{system['id']}/new-form",
        params={"projectId": project["id"], "revisionId": project["rev"]},
        headers=PM,
    )
    assert r.json()["versionId"] == system["version"]


def test_a_draft_version_is_not_found(api, system, project):
    r = api.post(f"/api/v1/admin/systems/{system['id']}/draft", headers=ADMIN)
    assert r.status_code == 201, r.json()
    draft = api.get(f"/api/v1/admin/systems/{system['id']}/draft", headers=ADMIN).json()
    body = _body(system, project, inputKey="mods", formValues={"common": {"jira_key": "A"}})
    body["versionId"] = draft["versionId"]
    assert _post(api, "options", body).status_code == 404


def test_the_revision_must_belong_to_the_project(api, system, project):
    other = create_project(api, "PRJ8", "Eight")
    rev = add_revision(api, other["id"], "EVT0")
    body = _body(system, project, inputKey="mods", formValues={"common": {"jira_key": "A"}})
    body["revisionId"] = rev["id"]
    assert _post(api, "options", body).status_code == 400


def test_an_unknown_input_is_not_found(api, system, project):
    body = _body(system, project, inputKey="nope", formValues={"common": {}})
    assert _post(api, "options", body).status_code == 404


# --- action ----------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("key", "jira", "expected"),
    [
        ("perm_ok", "OK-1", ("OK", "no OK-1")),
        ("perm_ok", "NO-1", ("FAIL", "no NO-1")),
        ("plug_ok", "OK-1", ("OK", "Verified")),
        ("plug_ok", "NO-1", ("FAIL", "Doesn't start with OK")),
    ],
)
def test_action_results(api, system, project, key, jira, expected):
    body = _body(system, project, inputKey=key, formValues={"common": {"jira_key": jira}})
    r = _post(api, "action", body)
    assert r.status_code == 200, r.json()
    assert (r.json()["status"], r.json()["message"]) == expected


@pytest.mark.parametrize(("key", "jira"), [("broken_ok", "x"), ("plug_ok", "ERROR")])
def test_execution_errors_come_back_as_error(api, system, project, key, jira):
    body = _body(system, project, inputKey=key, formValues={"common": {"jira_key": jira}})
    r = _post(api, "action", body)
    assert r.status_code == 200
    assert r.json()["status"] == "ERROR"
    assert r.json()["message"]


def test_a_plugin_template_needs_its_input(api, system, project):
    r = _post(api, "action", _body(system, project, inputKey="plug_ok", formValues={"common": {}}))
    assert r.status_code == 400
    assert r.json()["fields"][0]["reason"] == "INPUT_EMPTY"


# --- subcat candidates -----------------------------------------------------------------------


def test_candidates_come_from_the_type_list_query_for_the_project_and_revision(
    api, admin_conn, project
):
    q = create_query(
        api,
        "SUBCAT_LIST",
        "SELECT BLOCK_NAME VALUE, BLOCK_DESC LABEL FROM DEV_BLOCK"
        " WHERE PROJECT_CODE = :project_code AND REVISION = :revision ORDER BY BLOCK_NAME",
    )
    r = api.post(
        "/api/v1/admin/subcat-types",
        json={"typeCode": "BLK", "typeName": "Blk", "needRevision": True, "listQueryId": q},
        headers=ADMIN,
    )
    assert r.status_code == 201, r.json()
    with admin_conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO DEV_BLOCK (PROJECT_CODE, REVISION, BLOCK_NAME, BLOCK_DESC)"
            " VALUES (:1, :2, :3, :4)",
            [
                ("PRJ7", "EVT1", "NPU", None),
                ("PRJ7", "EVT1", "CPU", "CPU cluster"),
                ("PRJ7", "EVT0", "GPU", None),
            ],
        )
    admin_conn.commit()
    s = publish_system(
        api, "BLKSYS", "PR", section("common"), section("blk", text_input("x"), subcat="BLK")
    )
    body = {
        "systemId": s["id"],
        "versionId": s["latestVersionId"],
        "projectId": project["id"],
        "revisionId": project["rev"],
        "sectionKey": "blk",
        "formValues": {"common": {}},
    }
    r = _post(api, "subcat-candidates", body)
    assert r.status_code == 200, r.json()
    assert r.json() == {
        "candidates": [{"value": "CPU", "label": "CPU cluster"}, {"value": "NPU", "label": "NPU"}],
        "truncated": False,
    }


def test_candidates_for_a_user_defined_section_are_not_found(api, system, project):
    body = _body(system, project, sectionKey="ud", formValues={"common": {}})
    assert _post(api, "subcat-candidates", body).status_code == 404
