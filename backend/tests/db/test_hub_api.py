"""GET /projects/{id}/hub (screen-level read, ADR-0018). Systems arrive in P4/P7."""

from tests.db.helpers import PM, add_erp_project, create_project


def test_hub_shows_the_project_and_its_revisions_with_erp_milestones(api, admin_conn):
    add_erp_project(
        admin_conn,
        "PRJ1",
        "A-Chip",
        plm_name="A-Chip Platform",
        milestones=[
            ("Evt 1", "ML2", "2026-05-15"),
            ("Evt 1", "ML1", "2026-04-01"),
            ("EVT0", "ML1", "2026-02-01"),
        ],
    )
    p = create_project(
        api,
        "PRJ1",
        "A-Chip",
        source="ERP",
        productType="SOC",
        plmCode="PLM-1",
        plmName="A-Chip Platform",
        boiCode="B-1",
    )
    api.post(
        f"/api/v1/projects/{p['id']}/revisions",
        json={"name": "evt 1", "mto": "2026-07-22"},
        headers=PM,
    )
    api.post(f"/api/v1/projects/{p['id']}/revisions", json={"name": "PROTO"}, headers=PM)

    hub = api.get(f"/api/v1/projects/{p['id']}/hub", headers=PM).json()
    card = hub["project"]
    assert (card["id"], card["code"], card["displayName"], card["productType"], card["source"]) == (
        p["id"],
        "PRJ1",
        "A-Chip",
        "SOC",
        "ERP",
    )
    assert [(r["name"], r["mto"], r["milestones"]) for r in hub["revisions"]] == [
        (
            "EVT1",
            "2026-07-22",
            [{"code": "ML1", "date": "2026-04-01"}, {"code": "ML2", "date": "2026-05-15"}],
        ),
        ("PROTO", None, []),
    ]
    assert (hub["commonSystems"], hub["revisionMatrix"], hub["recommendedOnly"]) == ([], [], [])


def test_local_project_has_nothing_to_compare(api):
    p = create_project(api, "LOCAL-1", "로컬")
    card = api.get(f"/api/v1/projects/{p['id']}/hub", headers=PM).json()["project"]
    assert card["erpDiff"] == []


def test_missing_project_is_404(api):
    assert api.get("/api/v1/projects/999999/hub", headers=PM).status_code == 404
