"""/erp/projects: search, auto-fill, Revision candidates (read-only ERP views)."""

import pytest

from tests.db.helpers import PM, add_erp_project, create_project


@pytest.fixture
def erp(admin_conn):
    add_erp_project(
        admin_conn,
        "PRJ1",
        "A-Chip",
        plm_code="PLM-0012",
        plm_name="A-Chip Platform",
        pra_date="2026-12-15",
        milestones=[
            ("EVT0", "ML1", "2026-02-01"),
            ("Evt 1", "ML2", "2026-05-15"),
            ("Evt 1", "ML1", "2026-04-01"),
        ],
    )
    add_erp_project(admin_conn, "PRJ2", "B-Sensor", product_type="SENSOR")


def _register_prj1(api, code="PRJ1"):
    """Ours from the PLM-0012 row of the fixture."""
    return create_project(
        api,
        code,
        "A-Chip",
        source="ERP",
        plmCode="PLM-0012",
        plmName="A-Chip Platform",
    )


def test_search_by_nickname(api, erp):
    got = api.get("/api/v1/erp/projects?q=chip", headers=PM).json()["items"]
    assert [p["code"] for p in got] == ["PRJ1"]
    assert got[0] == {
        "code": "PRJ1",
        "name": "A-Chip",
        "plmCode": "PLM-0012",
        "plmName": "A-Chip Platform",
        "productType": "SOC",
        "praDate": "2026-12-15",  # the PRA Date the new Project form starts from
        "registeredProjects": [],
    }
    got = api.get("/api/v1/erp/projects?q=b-sens", headers=PM).json()["items"]
    assert [(p["code"], p["praDate"]) for p in got] == [("PRJ2", None)]


def test_search_by_plm_name(api, erp):
    got = api.get("/api/v1/erp/projects?q=chip platform", headers=PM).json()
    assert [p["code"] for p in got["items"]] == ["PRJ1"]


def test_search_does_not_match_the_project_code(api, erp):
    # Our Project Code may differ from the company's, so it is not a search target (P9m).
    got = api.get("/api/v1/erp/projects?q=prj1", headers=PM).json()
    assert (got["items"], got["total"]) == ([], 0)


def test_empty_search_lists_the_first_projects_by_code(api, erp):
    got = api.get("/api/v1/erp/projects", headers=PM).json()
    assert [p["code"] for p in got["items"]] == ["PRJ1", "PRJ2"]
    assert got["total"] == 2


def test_search_says_how_many_match_beyond_the_first_20(api, admin_conn):
    for i in range(25):
        add_erp_project(admin_conn, f"X{i:02}", f"Chip {i}")
    add_erp_project(admin_conn, "Y00", "Other")
    got = api.get("/api/v1/erp/projects?q=chip", headers=PM).json()
    assert len(got["items"]) == 20
    assert got["items"][0]["code"] == "X00"
    assert got["total"] == 25


def test_search_works_when_an_erp_name_is_null(api, erp, admin_conn):
    # The company table has Projects without a name; one such row used to fail the whole list.
    add_erp_project(admin_conn, "PRJ9", None)
    r = api.get("/api/v1/erp/projects?q=", headers=PM)
    assert r.status_code == 200
    got = {p["code"]: p["name"] for p in r.json()["items"]}
    assert got["PRJ9"] is None


def test_search_by_plm_code(api, erp):
    got = api.get("/api/v1/erp/projects?q=plm-0012", headers=PM).json()
    assert [p["code"] for p in got["items"]] == ["PRJ1"]
    assert got["total"] == 1


def test_search_lists_each_row_of_a_repeated_code(api, erp, admin_conn):
    # The company table repeats PROJECT_CODE for variants of one Project; PLM_CODE is unique.
    add_erp_project(admin_conn, "PRJ1", "Uly", plm_code="PLM-0013")
    got = api.get("/api/v1/erp/projects?q=plm-001", headers=PM).json()
    assert [(p["code"], p["plmCode"], p["name"]) for p in got["items"]] == [
        ("PRJ1", "PLM-0012", "A-Chip"),
        ("PRJ1", "PLM-0013", "Uly"),
    ]
    assert got["total"] == 2


def test_name_search_returns_only_the_matching_row_of_a_repeated_code(api, erp, admin_conn):
    add_erp_project(admin_conn, "PRJ1", "Uly", plm_code="PLM-0013")
    got = api.get("/api/v1/erp/projects?q=uly", headers=PM).json()
    assert [p["plmCode"] for p in got["items"]] == ["PLM-0013"]
    assert got["total"] == 1


def test_search_marks_only_the_row_of_our_plm_code(api, erp, admin_conn):
    # A variant is registered as its own Project (ADR-0027).
    add_erp_project(admin_conn, "PRJ1", "Uly", plm_code="PLM-0013")
    ours = _register_prj1(api)
    got = api.get("/api/v1/erp/projects?q=plm-001", headers=PM).json()["items"]
    assert [p["registeredProjects"] for p in got] == [
        [{"id": ours["id"], "code": "PRJ1", "name": "A-Chip"}],
        [],
    ]


def test_search_marks_projects_already_registered_whatever_our_code(api, erp):
    ours = _register_prj1(api, "MY-PRJ1")
    got = api.get("/api/v1/erp/projects?q=chip", headers=PM).json()["items"]
    assert [r["id"] for r in got[0]["registeredProjects"]] == [ours["id"]]


def _register_twice(api):
    """Two Projects of the PLM-0012 row (ADR-0048)."""
    first = _register_prj1(api, "PRJ1")
    second = create_project(
        api, "PRJ1-B", "A-Chip B", source="ERP", plmCode="PLM-0012", plmName="A-Chip Platform"
    )
    return [
        {"id": first["id"], "code": "PRJ1", "name": "A-Chip"},
        {"id": second["id"], "code": "PRJ1-B", "name": "A-Chip B"},
    ]


def test_a_row_used_by_two_projects_is_listed_once_with_both(api, erp):
    both = _register_twice(api)
    got = api.get("/api/v1/erp/projects?q=", headers=PM).json()
    assert [p["plmCode"] for p in got["items"]] == ["PLM-0012", "PLM-PRJ2"]
    assert got["total"] == 2
    assert got["items"][0]["registeredProjects"] == both
    assert got["items"][1]["registeredProjects"] == []


def test_the_row_limit_counts_erp_rows_not_projects(api, admin_conn, erp):
    for i in range(25):
        add_erp_project(admin_conn, f"Z{i:02}", f"Zed {i}", plm_code=f"PLM-Z{i:02}")
    _register_twice(api)
    got = api.get("/api/v1/erp/projects?q=", headers=PM).json()
    codes = [p["plmCode"] for p in got["items"]]
    assert (len(codes), len(set(codes)), got["total"]) == (20, 20, 27)


def test_no_single_row_lookup_by_code(api, erp):
    # A code can have several ERP rows, so there is no "the" row for a code (ADR-0025).
    assert api.get("/api/v1/erp/projects/PRJ2", headers=PM).status_code == 404


def test_revision_candidates_are_normalized_with_their_milestones(api, erp):
    got = api.get("/api/v1/erp/projects/PRJ1/revisions", headers=PM).json()
    assert got == [
        {
            "name": "EVT0",
            "erpName": "EVT0",
            "added": False,
            "milestones": [{"code": "ML1", "date": "2026-02-01"}],
        },
        {
            "name": "EVT1",
            "erpName": "Evt 1",
            "added": False,
            "milestones": [
                {"code": "ML1", "date": "2026-04-01"},
                {"code": "ML2", "date": "2026-05-15"},
            ],
        },
    ]


def _candidates(api, project_id: int | None) -> list[tuple]:
    params = {} if project_id is None else {"projectId": project_id}
    got = api.get("/api/v1/erp/projects/PRJ1/revisions", params=params, headers=PM).json()
    return [(c["name"], c["added"]) for c in got]


def test_revision_candidates_say_which_are_already_added(api, erp):
    p = _register_prj1(api)
    api.post(f"/api/v1/projects/{p['id']}/revisions", json={"name": "evt 1"}, headers=PM)
    assert _candidates(api, p["id"]) == [("EVT0", False), ("EVT1", True)]
    assert _candidates(api, None) == [("EVT0", False), ("EVT1", False)]


def test_added_is_judged_on_the_given_project_not_others_sharing_the_code(api, erp):
    """Products may share a Project Code (ADR-0044); each has its own Revisions."""
    alpha = create_project(api, "PRJ1", "Alpha", plmCode="LPLM-A")
    beta = create_project(api, "PRJ1", "Beta", plmCode="LPLM-B")
    api.post(f"/api/v1/projects/{alpha['id']}/revisions", json={"name": "EVT1"}, headers=PM)
    assert _candidates(api, alpha["id"]) == [("EVT0", False), ("EVT1", True)]
    assert _candidates(api, beta["id"]) == [("EVT0", False), ("EVT1", False)]


def test_get_one_row_by_plm_code(api, erp):
    got = api.get("/api/v1/erp/projects/by-plm-code/PLM-0012", headers=PM)
    assert got.status_code == 200
    assert got.json()["code"] == "PRJ1"
    assert got.json()["plmName"] == "A-Chip Platform"
    assert got.json()["registeredProjects"] == []


def test_get_by_plm_code_marks_a_registered_row(api, erp):
    pid = _register_prj1(api)["id"]
    got = api.get("/api/v1/erp/projects/by-plm-code/PLM-0012", headers=PM).json()
    assert [r["id"] for r in got["registeredProjects"]] == [pid]


def test_get_by_plm_code_lists_every_project_of_the_row(api, erp):
    both = _register_twice(api)
    got = api.get("/api/v1/erp/projects/by-plm-code/PLM-0012", headers=PM).json()
    assert (got["plmCode"], got["registeredProjects"]) == ("PLM-0012", both)


def test_get_by_unknown_plm_code_is_404(api, erp):
    got = api.get("/api/v1/erp/projects/by-plm-code/NOPE", headers=PM)
    assert got.status_code == 404
    assert got.json()["code"] == "NOT_FOUND"
