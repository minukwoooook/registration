"""Sync Query bind table and test run (api.md → /admin/systems/{id}/sync-query/binds, /test;
spec.md → Sync Query → 바인드, 테스트 실행). The test run rolls back."""

import pytest

from tests.db.helpers import ADMIN, create_project
from tests.db.test_sync_query_api import DELETE_ITEMS, INSERT_ITEM
from tests.db.test_sync_request_db import cell, in_progress, make_project, make_system, save
from tests.db.test_sync_runner_db import FAILING, Target

V1 = "/api/v1/admin"
# a row only when the Item's spec_path is bound
INSERT_IF_PATH = (
    "INSERT INTO REG_SYNC_T.SYNC_ITEM (PROJECT_CODE, ITEM_NAME, SPEC_PATH)"
    " SELECT :project_code, :item_name, :in_spec_path FROM DUAL WHERE :in_spec_path IS NOT NULL"
)
INSERT_IF_Z = (
    "INSERT INTO REG_SYNC_T.SYNC_REG (PROJECT_CODE, SPEC)"
    " SELECT :project_code, :in_spec FROM DUAL WHERE :in_spec = 'Z'"
)


@pytest.fixture
def system(api) -> dict:
    return make_system(api)


@pytest.fixture
def project(api) -> dict:
    return make_project(api)


@pytest.fixture
def target(admin_conn):
    t = Target(admin_conn)
    t.clear()
    yield t
    admin_conn.rollback()
    t.clear()


@pytest.fixture
def reg(api, system, project) -> int:
    """spec A, Items B1 (spec_path /1) and B2 (empty)."""
    reg_id = in_progress(api, system, project)
    blocks = [{"sectionKey": "block", "name": n} for n in ("B1", "B2")]
    save(api, reg_id, itemsAdded=blocks)
    save(api, reg_id, cell("spec_path", "/1", item="B1"))
    return reg_id


def binds(api, system_id: int, **params):
    return api.get(f"{V1}/systems/{system_id}/sync-query/binds", params=params, headers=ADMIN)


def run_test(api, system_id: int, statements, **body):
    payload = {"statements": [{"sqlText": s, "sectionKey": k} for s, k in statements], **body}
    return api.post(f"{V1}/systems/{system_id}/sync-query/test", json=payload, headers=ADMIN)


# --- bind table ------------------------------------------------------------------------------


def test_the_bind_table_has_the_sample_values_and_each_items_values(api, system, project, reg):
    r = binds(api, system["id"], projectId=project["id"])
    assert r.status_code == 200, r.json()
    got = r.json()
    assert got["registrationId"] == reg
    assert [(b["name"], b["value"], b["sectionKey"], b["editable"]) for b in got["binds"]] == [
        ("project_code", "PRJS", None, False),
        ("item_name", None, None, True),
        ("in_spec", "A", "common", True),
        ("in_memo", None, "common", True),
        ("in_spec_path", None, "block", True),
    ]
    assert got["items"] == {
        "block": [
            {"itemName": "B1", "values": {"in_spec_path": "/1"}},
            {"itemName": "B2", "values": {"in_spec_path": None}},
        ]
    }


def test_the_bind_table_without_a_sample_has_no_values(api, system):
    got = binds(api, system["id"]).json()
    assert got["registrationId"] is None and got["items"] == {}
    assert all(b["value"] is None for b in got["binds"])


# --- test run --------------------------------------------------------------------------------


def test_a_test_run_runs_per_item_with_the_item_binds_and_rolls_back(
    api, target, system, project, reg
):
    r = run_test(
        api,
        system["id"],
        [(DELETE_ITEMS, None), (INSERT_IF_PATH, "block"), (INSERT_IF_Z, None)],
        sampleProjectId=project["id"],
        binds={"in_spec": "Z"},
        itemBinds={"block": {"B2": {"in_spec_path": "/x"}}},
    )
    assert r.status_code == 200, r.json()
    assert r.json() == {
        "ok": True,
        "results": [
            {"seq": 1, "itemName": None, "rowCount": 0},
            {"seq": 2, "itemName": "B1", "rowCount": 1},  # saved /1
            {"seq": 2, "itemName": "B2", "rowCount": 1},  # /x from itemBinds
            {"seq": 3, "itemName": None, "rowCount": 1},  # Z from binds
        ],
        "error": None,
    }
    assert target.regs() == [] and target.items() == []  # rolled back


def test_without_items_a_per_item_statement_runs_once_with_the_given_item_name(api, target, system):
    other = create_project(api, "PRJT", "Other")  # no Registration on it
    r = run_test(
        api,
        system["id"],
        [(INSERT_ITEM, "block")],
        sampleProjectId=other["id"],
        binds={"item_name": "M1", "in_spec_path": "/m"},
    )
    assert r.status_code == 200, r.json()
    assert r.json()["results"] == [{"seq": 1, "itemName": "M1", "rowCount": 1}]
    assert target.items() == []


def test_an_ora_error_is_200_not_ok_with_the_failing_statement(api, target, system, project, reg):
    r = run_test(
        api, system["id"], [(DELETE_ITEMS, None), (FAILING, None)], sampleProjectId=project["id"]
    )
    assert r.status_code == 200, r.json()
    got = r.json()
    assert got["ok"] is False
    assert got["results"] == [{"seq": 1, "itemName": None, "rowCount": 0}]
    assert (got["error"]["seq"], got["error"]["itemName"]) == (2, None)
    assert "ORA-01400" in got["error"]["message"]


def test_a_rejected_statement_is_422_with_its_seq(api, system, project):
    sql = "DELETE FROM REG_SYNC_T.SYNC_REG WHERE PROJECT_CODE = :item_name"
    r = run_test(
        api, system["id"], [(DELETE_ITEMS, None), (sql, None)], sampleProjectId=project["id"]
    )
    assert r.status_code == 422
    assert [(f["seq"], f["reason"]) for f in r.json()["fields"]] == [(2, "SYNC_UNIT_MISMATCH")]


def test_a_sample_is_required_and_items_must_be_the_samples(api, system, project, reg):
    r = run_test(api, system["id"], [(DELETE_ITEMS, None)])
    assert r.status_code == 400 and r.json()["fields"][0]["field"] == "sampleProjectId"
    r = run_test(
        api,
        system["id"],
        [(INSERT_IF_PATH, "block")],
        sampleProjectId=project["id"],
        itemBinds={"block": {"B9": {"in_spec_path": "/x"}}},
    )
    assert r.status_code == 400 and r.json()["code"] == "VALIDATION_FAILED"
