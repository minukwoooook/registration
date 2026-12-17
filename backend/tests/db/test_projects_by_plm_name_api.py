"""/projects/by-plm-name: which Projects and ERP rows a PLM Project Name points at (P9zh)."""

import pytest

from tests.db.helpers import PM, add_erp_project, create_project

URL = "/api/v1/projects/by-plm-name"


@pytest.fixture
def erp(admin_conn):
    add_erp_project(admin_conn, "PRJ1", "A-Chip", plm_code="PLM-1", plm_name="A-Chip Platform")


def _get(api, name):
    return api.get(URL, params={"name": name}, headers=PM)


def test_a_registered_project_by_its_plm_name(api, erp):
    p = create_project(
        api, "PRJ1", "A-Chip", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform"
    )
    got = _get(api, "A-Chip Platform")
    assert got.status_code == 200
    assert got.json()["projectIds"] == [p["id"]]
    assert [r["plmCode"] for r in got.json()["erpRows"]] == ["PLM-1"]
    assert [r["id"] for r in got.json()["erpRows"][0]["registeredProjects"]] == [p["id"]]


def test_two_projects_of_one_row_come_once_each(api, admin_conn, erp):
    """Projects may share a PLM code (ADR-0048); the row stays one row."""
    a = create_project(api, "PRJ1", "A", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform")
    b = create_project(api, "PRJ1B", "B", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform")
    with admin_conn.cursor() as cur:  # the company renamed the row: ours are found through it
        cur.execute("UPDATE DEV_ERP_PROJECT SET PLM_NAME = 'A-Chip Next' WHERE PLM_CODE = 'PLM-1'")
    admin_conn.commit()
    got = _get(api, "A-Chip Next").json()
    assert got["projectIds"] == sorted([a["id"], b["id"]])
    assert [r["plmCode"] for r in got["erpRows"]] == ["PLM-1"]
    assert [r["id"] for r in got["erpRows"][0]["registeredProjects"]] == sorted([a["id"], b["id"]])


def test_every_project_with_the_name_local_and_closed_too(api, admin_conn, erp):
    add_erp_project(admin_conn, "PRJ1", "A-Chip", plm_code="PLM-2", plm_name="A-Chip Platform")
    a = create_project(api, "PRJ1", "A", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform")
    b = create_project(api, "PRJ1B", "B", source="ERP", plmCode="PLM-2", plmName="A-Chip Platform")
    c = create_project(api, "LOC1", "C", plmName="A-Chip Platform")
    api.patch(f"/api/v1/projects/{c['id']}", json={"status": "CLOSED"}, headers=PM)
    got = _get(api, "A-Chip Platform").json()
    assert got["projectIds"] == sorted([a["id"], b["id"], c["id"]])
    assert [r["plmCode"] for r in got["erpRows"]] == ["PLM-1", "PLM-2"]


def test_case_and_outer_spaces_do_not_matter_but_the_whole_name_does(api, erp):
    p = create_project(api, "LOC1", "C", plmName="A-Chip Platform")
    assert _get(api, "  a-chip PLATFORM ").json()["projectIds"] == [p["id"]]
    assert _get(api, "A-Chip").json() == {"projectIds": [], "erpRows": []}


def test_a_project_found_through_its_renamed_erp_row(api, admin_conn, erp):
    """The company renamed the row; ours keeps the old name until resync."""
    p = create_project(api, "PRJ1", "A", source="ERP", plmCode="PLM-1", plmName="A-Chip Platform")
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE DEV_ERP_PROJECT SET PLM_NAME = 'A-Chip Next' WHERE PLM_CODE = 'PLM-1'")
    admin_conn.commit()
    assert _get(api, "A-Chip Next").json()["projectIds"] == [p["id"]]
    assert _get(api, "A-Chip Platform").json()["projectIds"] == [p["id"]]  # ours, once


def test_only_unregistered_erp_rows(api, admin_conn, erp):
    add_erp_project(admin_conn, "PRJ1", "A-Chip", plm_code="PLM-2", plm_name="A-Chip Platform")
    got = _get(api, "A-Chip Platform").json()
    assert got["projectIds"] == []
    assert [(r["plmCode"], r["registeredProjects"]) for r in got["erpRows"]] == [
        ("PLM-1", []),
        ("PLM-2", []),
    ]


@pytest.mark.parametrize("name", ["", "   "])
def test_an_empty_name_is_refused(api, name):
    got = _get(api, name)
    assert got.status_code == 400
    assert got.json()["code"] == "VALIDATION_FAILED"


def test_only_signed_in_users(api, erp):
    got = api.get(URL, params={"name": "A-Chip Platform"})
    assert got.status_code == 401
