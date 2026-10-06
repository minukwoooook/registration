"""Default Systems: configuration, auto-registration and "apply to ongoing Projects".

spec.md → Default System, Registration 생성 경로; api.md → /admin/…/default-ptypes, defaults,
apply-existing.
"""

import pytest

from tests.db.helpers import (
    ADMIN,
    PM,
    add_erp_project,
    add_product_types,
    add_revision,
    create_project,
    create_system,
    events,
    publish_system,
    section,
    text_input,
)

SYS = "/api/v1/admin/systems"
PT = "/api/v1/admin/product-types"


def common(*inputs):
    return section("common", *(inputs or (text_input("x"),)))


def set_ptypes(api, system_id: int, *codes: str):
    r = api.put(
        f"{SYS}/{system_id}/default-ptypes", json={"productTypes": list(codes)}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()
    return r.json()


def set_defaults(api, code: str, *system_ids: int):
    r = api.put(f"{PT}/{code}/defaults", json={"systemIds": list(system_ids)}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    return r.json()


def regs(conn, project_id: int) -> list[tuple]:
    """(system code, revision name, origin, created by) of a Project."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT s.SYSTEM_CODE, r.REVISION_NAME, g.ORIGIN, g.CREATED_BY FROM R_REGISTRATION g"
            " JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = g.SYSTEM_ID"
            " LEFT JOIN R_PROJECT_REVISION r ON r.REVISION_ID = g.REVISION_ID"
            " WHERE g.PROJECT_ID = :p ORDER BY 1, 2",
            p=project_id,
        )
        return cur.fetchall()


@pytest.fixture(autouse=True)
def product_types(admin_conn):
    add_product_types(admin_conn, "SOC", "SENSOR", "LSI")


@pytest.fixture
def soc(api):
    jira = publish_system(api, "JIRA", "P", common())
    dvfs = publish_system(api, "DVFS", "PR", common())
    set_ptypes(api, jira["id"], "SOC")
    set_ptypes(api, dvfs["id"], "SOC", "SENSOR")
    return {"jira": jira, "dvfs": dvfs}


# --- configuration ---------------------------------------------------------------------------


def test_default_ptypes_of_a_system(api, soc):
    r = api.get(f"{SYS}/{soc['dvfs']['id']}/default-ptypes", headers=ADMIN)
    assert r.status_code == 200
    assert r.json()["productTypes"] == ["SENSOR", "SOC"]


def test_every_systems_default_ptypes(api, soc):
    r = api.get("/api/v1/admin/default-ptypes", headers=ADMIN)
    got = {x["systemId"]: x["productTypes"] for x in r.json()}
    assert got == {soc["jira"]["id"]: ["SOC"], soc["dvfs"]["id"]: ["SENSOR", "SOC"]}


def test_unknown_product_type_is_rejected(api, soc):
    r = api.put(
        f"{SYS}/{soc['jira']['id']}/default-ptypes", json={"productTypes": ["NOPE"]}, headers=ADMIN
    )
    assert r.status_code == 400
    assert r.json()["fields"] == [
        {"field": "productTypes", "reason": "UNKNOWN_PRODUCT_TYPE", "detail": "NOPE"}
    ]


def test_missing_predecessor_is_warned_per_product_type(api, soc):
    r = api.put(
        f"{SYS}/{soc['dvfs']['id']}/predecessors",
        json={"systemIds": [soc["jira"]["id"]]},
        headers=ADMIN,
    )
    assert r.status_code == 200
    out = api.get(f"{SYS}/{soc['dvfs']['id']}/default-ptypes", headers=ADMIN).json()
    # JIRA is a SoC default but not a Sensor one
    assert out["missingPredecessors"] == [
        {"productType": "SENSOR", "systemId": soc["jira"]["id"], "systemName": "JIRA name"}
    ]


def test_product_type_defaults_list(api, soc):
    sec = common(
        text_input("a", required=True),
        text_input(
            "b",
            required=True,
            attrs=[
                {"key": "default_source", "values": ["STATIC"]},
                {"key": "default_value", "values": ["v"]},
            ],
        ),
    )
    perf = publish_system(api, "PERF", "PR", sec)
    api.put(
        f"{SYS}/{perf['id']}/predecessors",
        json={"systemIds": [soc["dvfs"]["id"], soc["jira"]["id"]]},
        headers=ADMIN,
    )
    set_defaults(api, "SENSOR", soc["dvfs"]["id"], perf["id"])
    rows = api.get(f"{PT}/SENSOR/defaults", headers=ADMIN).json()
    got = {x["systemName"]: x for x in rows}
    assert set(got) == {"DVFS name", "PERF name"}
    perf_row = got["PERF name"]
    assert perf_row["scope"] == "PR"
    assert perf_row["requiredWithoutDefault"] == 1  # a has none; b has a static default
    assert [(p["systemName"], p["inDefaults"]) for p in perf_row["predecessors"]] == [
        ("DVFS name", True),
        ("JIRA name", False),
    ]


def test_put_product_type_defaults_replaces_the_list(api, soc):
    set_defaults(api, "SOC", soc["dvfs"]["id"])
    out = api.get(f"{SYS}/{soc['jira']['id']}/default-ptypes", headers=ADMIN).json()
    assert out["productTypes"] == []


def test_unknown_product_type_route_is_404(api):
    assert api.get(f"{PT}/NOPE/defaults", headers=ADMIN).status_code == 404


def test_defaults_need_admin(api, soc):
    assert api.get(f"{PT}/SOC/defaults", headers=PM).status_code == 403


# --- auto-registration -----------------------------------------------------------------------


def test_new_project_registers_its_p_defaults(api, admin_conn, soc):
    p = create_project(api, "PRJ9", "Nine", productType="SOC")
    assert regs(admin_conn, p["id"]) == [("JIRA", None, "DEFAULT_SYS", "pm01")]
    reg_id = (
        admin_conn.cursor()
        .execute("SELECT REG_ID FROM R_REGISTRATION WHERE PROJECT_ID = :p", p=p["id"])
        .fetchone()[0]
    )
    assert events(admin_conn, reg_id)[0] == ("CREATE", None, "DEFAULT_SYS", "CREATE")


def test_new_revision_registers_its_pr_defaults(api, admin_conn, soc):
    p = create_project(api, "PRJ9", "Nine", productType="SOC")
    add_revision(api, p["id"], "EVT0")
    assert regs(admin_conn, p["id"]) == [
        ("DVFS", "EVT0", "DEFAULT_SYS", "pm01"),
        ("JIRA", None, "DEFAULT_SYS", "pm01"),
    ]


def test_other_product_type_gets_nothing(api, admin_conn, soc):
    p = create_project(api, "PRJ9", "Nine", productType="LSI")
    add_revision(api, p["id"], "EVT0")
    assert regs(admin_conn, p["id"]) == []


def test_unpublished_and_unused_defaults_are_skipped(api, admin_conn, soc):
    draft_only = create_system(api, "NEWP", "P")
    set_ptypes(api, draft_only["id"], "SOC")
    r = api.patch(f"{SYS}/{soc['jira']['id']}", json={"use": False}, headers=ADMIN)
    assert r.status_code == 200
    p = create_project(api, "PRJ9", "Nine", productType="SOC")
    assert regs(admin_conn, p["id"]) == []


def test_auto_registration_fills_defaults_and_status(api, admin_conn, soc):
    sec = common(
        text_input(
            "k",
            required=True,
            attrs=[
                {"key": "default_source", "values": ["STATIC"]},
                {"key": "default_value", "values": ["v1"]},
            ],
        )
    )
    lib = publish_system(api, "LIB", "P", sec)
    set_ptypes(api, lib["id"], "SOC")
    p = create_project(api, "PRJ9", "Nine", productType="SOC")
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT g.STATUS FROM R_REGISTRATION g WHERE g.PROJECT_ID = :p AND g.SYSTEM_ID = :s",
            p=p["id"],
            s=lib["id"],
        )
        assert cur.fetchone()[0] == "IN_PROGRESS"


# --- apply to ongoing Projects ---------------------------------------------------------------


@pytest.fixture
def existing(api, soc):
    """Two SoC Projects made before LIB (P) and TRACE (PR) became SoC defaults."""
    a = create_project(api, "PRA", "Alpha", productType="SOC")
    add_revision(api, a["id"], "EVT0")
    b = create_project(api, "PRB", "Beta", productType="SOC")
    closed = create_project(api, "PRC", "Closed", productType="SOC")
    api.patch(f"/api/v1/projects/{closed['id']}", json={"status": "CLOSED"}, headers=PM)
    lib = publish_system(api, "LIB", "P", common())
    trace = publish_system(api, "TRACE", "PR", common())
    set_ptypes(api, lib["id"], "SOC")
    set_ptypes(api, trace["id"], "SOC")
    return {"a": a, "b": b, "closed": closed, "lib": lib, "trace": trace}


def preview(api, code="SOC", **body):
    r = api.post(f"{PT}/{code}/apply-existing/preview", json=body, headers=ADMIN)
    assert r.status_code == 200, r.json()
    return [
        (i["projectDisplayName"], i["revisionName"], i["systemName"]) for i in r.json()["items"]
    ]


def test_new_default_is_not_applied_to_existing_projects(api, admin_conn, existing):
    assert ("LIB", None, "DEFAULT_SYS", "pm01") not in regs(admin_conn, existing["a"]["id"])


def test_apply_existing_preview_lists_missing_defaults_of_ongoing_projects(api, existing):
    assert preview(api) == [
        ("Alpha", None, "LIB name"),
        ("Alpha", "EVT0", "TRACE name"),
        ("Beta", None, "LIB name"),
    ]


def test_apply_existing_preview_filters_systems(api, existing):
    assert preview(api, systemIds=[existing["trace"]["id"]]) == [("Alpha", "EVT0", "TRACE name")]


def test_apply_existing_registers_them(api, admin_conn, existing):
    r = api.post(f"{PT}/SOC/apply-existing", json={}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    assert r.json() == {"created": 3}
    assert ("LIB", None, "DEFAULT_SYS", "adm01") in regs(admin_conn, existing["a"]["id"])
    assert preview(api) == []
    assert regs(admin_conn, existing["closed"]["id"]) == [("JIRA", None, "DEFAULT_SYS", "pm01")]


# --- Milestone codes ---------------------------------------------------------------------------


def test_milestone_codes_of_a_product_type(api, admin_conn):
    add_erp_project(
        admin_conn,
        "E1",
        "E1",
        product_type="SENSOR",
        milestones=[("ES 1", "DR", "2026-09-01"), ("ES 1", "ES", "2026-11-01")],
    )
    add_erp_project(
        admin_conn, "E2", "E2", product_type="SENSOR", milestones=[("CS", "CS", "2027-02-01")]
    )
    r = api.get(f"{PT}/SENSOR/milestones", headers=ADMIN)
    assert r.json() == ["CS", "DR", "ES"]


# --- System delete ---------------------------------------------------------------------------


def test_deleting_a_system_drops_its_defaults(api, admin_conn, soc):
    assert api.delete(f"{SYS}/{soc['jira']['id']}", headers=ADMIN).status_code == 204
    out = api.get(f"{PT}/SOC/defaults", headers=ADMIN).json()
    assert [x["systemName"] for x in out] == ["DVFS name"]
