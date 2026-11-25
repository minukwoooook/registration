"""/admin/queries CRUD and POST /admin/queries/test."""

import pytest

from tests.db.helpers import ADMIN, PM

BASE = "/api/v1/admin/queries"
GOOD = "SELECT BLOCK_NAME VALUE FROM DEV_BLOCK WHERE PROJECT_CODE = :project_code"


def _create(api, sql=GOOD, purpose="SUBCAT_LIST"):
    r = api.post(BASE, json={"purpose": purpose, "sqlText": sql}, headers=ADMIN)
    assert r.status_code == 201, r.json()
    return r.json()


def _reasons(r) -> list[tuple[str, str | None]]:
    return [(f["reason"], f["detail"]) for f in r.json()["fields"]]


@pytest.mark.parametrize(
    ("method", "path"),
    [("get", BASE), ("post", BASE), ("post", f"{BASE}/test"), ("delete", f"{BASE}/1")],
)
def test_pm_is_forbidden(api, method, path):
    r = api.request(method, path, json={"purpose": "OPTION", "sqlText": GOOD}, headers=PM)
    assert r.status_code == 403
    assert r.json()["code"] == "FORBIDDEN"


def test_admin_creates_and_reads_a_query(api):
    q = _create(api)
    assert q["purpose"] == "SUBCAT_LIST"
    assert q["sqlText"] == GOOD
    assert q["updatedBy"] == "adm01"
    got = api.get(f"{BASE}/{q['id']}", headers=ADMIN).json()
    assert got["sqlText"] == GOOD
    assert got["references"] == []
    assert [x["id"] for x in api.get(BASE, headers=ADMIN).json()] == [q["id"]]


def test_saving_a_dml_statement_is_rejected_and_nothing_is_stored(api):
    r = api.post(BASE, json={"purpose": "OPTION", "sqlText": "DELETE FROM T"}, headers=ADMIN)
    assert r.status_code == 422
    assert r.json()["code"] == "QUERY_REJECTED"
    assert ("NOT_SELECT", None) in _reasons(r)
    assert api.get(BASE, headers=ADMIN).json() == []


def test_saving_a_bind_outside_the_whitelist_is_rejected(api):
    r = api.post(
        BASE, json={"purpose": "OPTION", "sqlText": "SELECT :foo VALUE FROM DUAL"}, headers=ADMIN
    )
    assert r.status_code == 422
    assert ("BIND_NOT_ALLOWED", "foo") in _reasons(r)


def test_unknown_purpose_is_a_validation_error(api):
    r = api.post(BASE, json={"purpose": "NOPE", "sqlText": GOOD}, headers=ADMIN)
    assert r.status_code == 400
    assert r.json()["fields"][0]["field"] == "purpose"


def test_patch_changes_the_sql(api):
    q = _create(api)
    new_sql = "SELECT 'CPU' VALUE FROM DUAL"
    r = api.patch(f"{BASE}/{q['id']}", json={"sqlText": new_sql}, headers=ADMIN)
    assert r.status_code == 200
    assert api.get(f"{BASE}/{q['id']}", headers=ADMIN).json()["sqlText"] == new_sql


def test_patch_with_a_bad_statement_keeps_the_old_sql(api):
    q = _create(api)
    r = api.patch(f"{BASE}/{q['id']}", json={"sqlText": "DROP TABLE T"}, headers=ADMIN)
    assert r.status_code == 422
    assert api.get(f"{BASE}/{q['id']}", headers=ADMIN).json()["sqlText"] == GOOD


def test_missing_query_is_404(api):
    assert api.get(f"{BASE}/999999", headers=ADMIN).status_code == 404
    assert api.patch(f"{BASE}/999999", json={"sqlText": GOOD}, headers=ADMIN).status_code == 404
    assert api.delete(f"{BASE}/999999", headers=ADMIN).status_code == 404


def test_unreferenced_query_can_be_deleted(api):
    q = _create(api)
    assert api.delete(f"{BASE}/{q['id']}", headers=ADMIN).status_code == 204
    assert api.get(f"{BASE}/{q['id']}", headers=ADMIN).status_code == 404


def test_query_used_by_a_subcat_type_cannot_be_deleted(api):
    q = _create(api)
    r = api.post(
        "/api/v1/admin/subcat-types",
        json={
            "typeCode": "BLOCK",
            "typeName": "Block",
            "listQueryId": q["id"],
            "needRevision": True,
        },
        headers=ADMIN,
    )
    assert r.status_code == 201
    got = api.get(f"{BASE}/{q['id']}", headers=ADMIN).json()
    assert got["references"] == [{"kind": "SUBCAT_TYPE", "id": r.json()["id"], "name": "Block"}]
    r = api.delete(f"{BASE}/{q['id']}", headers=ADMIN)
    assert r.status_code == 409
    assert r.json()["code"] == "RULE_VIOLATION"


# --- test run --------------------------------------------------------------------------------


def _test(api, sql, purpose="SUBCAT_LIST"):
    return api.post(f"{BASE}/test", json={"purpose": purpose, "sqlText": sql}, headers=ADMIN)


def test_test_run_returns_rows_from_the_stub(api, admin_conn):
    with admin_conn.cursor() as cur:
        cur.execute(
            "INSERT INTO DEV_BLOCK (PROJECT_CODE, REVISION, BLOCK_NAME)"
            " VALUES ('PRJ1', 'EVT0', 'CPU')"
        )
    admin_conn.commit()
    r = _test(api, "SELECT BLOCK_NAME VALUE, BLOCK_DESC LABEL FROM DEV_BLOCK")
    assert r.status_code == 200
    assert r.json() == {
        "columns": ["VALUE", "LABEL"],
        "rows": [["CPU", None]],
        "truncated": False,
        "health": None,  # only a HEALTH query is judged
    }


def test_test_run_binds_the_requester_as_user_id_and_leaves_the_rest_null(api):
    r = _test(api, "SELECT :user_id VALUE, NVL(:project_code, 'null') LABEL FROM DUAL", "OPTION")
    assert r.json()["rows"] == [["adm01", "null"]]


def test_test_run_binds_a_sample_project_and_revision(api):
    from tests.db.helpers import create_project

    p = create_project(api, "PRJ7", "Seven")
    rev = api.post(
        f"/api/v1/projects/{p['id']}/revisions", json={"name": "EVT1"}, headers=ADMIN
    ).json()
    r = api.post(
        f"{BASE}/test",
        headers=ADMIN,
        json={
            "purpose": "OPTION",
            "sqlText": "SELECT :project_code VALUE, :revision LABEL FROM DUAL",
            "sampleProjectId": p["id"],
            "sampleRevisionId": rev["id"],
        },
    )
    assert r.json()["rows"] == [["PRJ7", "EVT1"]]


def test_test_run_binds_a_revision_name_the_project_does_not_have_yet(api):
    """S8 미리보기: EVT0/EVT1 or a typed name before it is added (normalized like an add)."""
    from tests.db.helpers import create_project

    p = create_project(api, "PRJ7", "Seven")
    r = api.post(
        f"{BASE}/test",
        headers=ADMIN,
        json={
            "purpose": "OPTION",
            "sqlText": "SELECT :project_code VALUE, :revision LABEL FROM DUAL",
            "sampleProjectId": p["id"],
            "sampleRevisionName": "evt 2",
        },
    )
    assert r.status_code == 200, r.json()
    assert r.json()["rows"] == [["PRJ7", "EVT2"]]


def test_test_run_takes_the_sample_revision_over_a_revision_name(api):
    from tests.db.helpers import create_project

    p = create_project(api, "PRJ7", "Seven")
    rev = api.post(
        f"/api/v1/projects/{p['id']}/revisions", json={"name": "EVT1"}, headers=ADMIN
    ).json()
    r = api.post(
        f"{BASE}/test",
        headers=ADMIN,
        json={
            "purpose": "OPTION",
            "sqlText": "SELECT :revision VALUE, 1 LABEL FROM DUAL",
            "sampleProjectId": p["id"],
            "sampleRevisionId": rev["id"],
            "sampleRevisionName": "EVT9",
        },
    )
    assert r.json()["rows"] == [["EVT1", 1]]


def test_test_run_leaves_a_blank_revision_name_null(api):
    r = _test(api, "SELECT NVL(:revision, 'null') VALUE, 1 LABEL FROM DUAL", "OPTION")
    assert r.json()["rows"] == [["null", 1]]
    r = api.post(
        f"{BASE}/test",
        headers=ADMIN,
        json={
            "purpose": "OPTION",
            "sqlText": "SELECT NVL(:revision, 'null') VALUE, 1 LABEL FROM DUAL",
            "sampleRevisionName": "  ",
        },
    )
    assert r.json()["rows"] == [["null", 1]]


def test_test_run_binds_preview_values_for_item_name_and_inputs(api):
    r = api.post(
        f"{BASE}/test",
        headers=ADMIN,
        json={
            "purpose": "OPTION",
            "sqlText": "SELECT :item_name VALUE, :in_jira_key LABEL FROM DUAL",
            "binds": {"item_name": "CPU", "in_jira_key": "DV-A"},
        },
    )
    assert r.status_code == 200, r.json()
    assert r.json()["rows"] == [["CPU", "DV-A"]]


@pytest.mark.parametrize("name", ["user_id", "project_code", "revision", "in_", "x"])
def test_test_run_binds_take_only_item_name_and_inputs(api, name):
    r = api.post(
        f"{BASE}/test",
        headers=ADMIN,
        json={"purpose": "OPTION", "sqlText": "SELECT 1 VALUE, 1 LABEL FROM DUAL",
              "binds": {name: "v"}},
    )  # fmt: skip
    assert r.status_code == 400


def test_sample_revision_must_belong_to_the_sample_project(api):
    from tests.db.helpers import create_project

    p = create_project(api, "PRJ7", "Seven")
    q = create_project(api, "PRJ8", "Eight")
    rev = api.post(
        f"/api/v1/projects/{q['id']}/revisions", json={"name": "EVT1"}, headers=ADMIN
    ).json()
    r = api.post(
        f"{BASE}/test",
        headers=ADMIN,
        json={
            "purpose": "OPTION",
            "sqlText": "SELECT 1 VALUE, 1 LABEL FROM DUAL",
            "sampleProjectId": p["id"],
            "sampleRevisionId": rev["id"],
        },
    )
    assert r.status_code == 400


def test_test_run_rejects_bad_statements(api):
    r = _test(api, "DELETE FROM DEV_BLOCK")
    assert r.status_code == 422
    assert ("NOT_SELECT", None) in _reasons(r)


def test_test_run_rejects_missing_result_columns(api):
    r = _test(api, "SELECT 1 X FROM DUAL", "OPTION")
    assert r.status_code == 422
    assert ("MISSING_COLUMN", "VALUE") in _reasons(r)


def test_test_run_reports_oracle_errors(api):
    r = _test(api, "SELECT X VALUE FROM NO_SUCH_TABLE")
    assert r.status_code == 422
    assert r.json()["fields"][0]["reason"] == "SQL_ERROR"


# --- references from Inputs (P2) ---------------------------------------------------------------


def _dropdown_using(query_id: int) -> dict:
    return {
        "inputKey": "dd",
        "type": "DROPDOWN",
        "label": "dd",
        "attrs": [
            {"key": "option_source", "values": ["QUERY"]},
            {"key": "option_query_id", "values": [str(query_id)]},
        ],
    }


def test_query_used_by_an_input_lists_the_system_and_version(api):
    from tests.db.helpers import create_system, put_draft, section

    q = _create(api, "SELECT 'a' VALUE, 'a' LABEL FROM DUAL", "OPTION")
    s = create_system(api, "BUSCFG")
    put_draft(api, s["id"], section("common", _dropdown_using(q["id"])))
    refs = api.get(f"{BASE}/{q['id']}", headers=ADMIN).json()["references"]
    assert refs == [{"kind": "INPUT", "id": s["draftVersionId"], "name": "BUSCFG Draft · dd"}]
    assert api.delete(f"{BASE}/{q['id']}", headers=ADMIN).status_code == 409


def test_editing_a_shared_query_is_checked_against_every_version_using_it(api):
    from tests.db.helpers import create_system, put_draft, section

    q = _create(api, "SELECT 'a' VALUE, 'a' LABEL FROM DUAL", "OPTION")
    s = create_system(api, "PSYS", scope="P")
    put_draft(api, s["id"], section("common", _dropdown_using(q["id"])))
    r = api.patch(
        f"{BASE}/{q['id']}",
        headers=ADMIN,
        json={"sqlText": "SELECT :revision VALUE, 'a' LABEL FROM DUAL"},
    )
    assert r.status_code == 422
    assert r.json()["fields"] == [
        {
            "sectionKey": "common",
            "inputKey": "dd",
            "reason": "BIND_NOT_ALLOWED",
            "detail": "revision",
        }
    ]
