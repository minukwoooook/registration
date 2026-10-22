"""GET /projects/{id}/hub (screen-level read, ADR-0018). Systems arrive in P4/P7."""

from tests.db.helpers import (
    ADMIN,
    PM,
    add_erp_project,
    add_revision,
    create_project,
    publish_system,
    register,
    section,
    text_input,
)


def test_hub_shows_the_project_and_its_revisions_with_erp_milestones(api, admin_conn):
    add_erp_project(
        admin_conn,
        "PRJ1",
        "A-Chip",
        plm_code="PLM-1",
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
        plmProjectCode="PPC-1",
    )
    api.post(f"/api/v1/projects/{p['id']}/revisions", json={"name": "evt 1"}, headers=PM)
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
    assert card["praDate"] == "2099-12-31"
    assert hub["revisions"] == [
        {
            "id": hub["revisions"][0]["id"],
            "name": "EVT1",
            "milestones": [
                {"code": "ML1", "date": "2026-04-01"},
                {"code": "ML2", "date": "2026-05-15"},
            ],
        },
        {"id": hub["revisions"][1]["id"], "name": "PROTO", "milestones": []},
    ]  # no MTO any more (ADR-0028)
    assert (hub["commonSystems"], hub["revisionMatrix"], hub["recommendedOnly"]) == ([], [], [])


def test_hub_systems_carry_group_and_description(api, admin_conn):
    """JIRA (P, Infra) → LIB (P, no group/description), DVFS (PR, Power) → POWER (PR)."""
    common = section("common", text_input("x"))
    s = {
        c: publish_system(api, c, sc, common, group=g)
        for c, sc, g in [
            ("JIRA", "P", "Infra"),
            ("LIB", "P", "Infra"),
            ("DVFS", "PR", "Power"),
            ("POWER", "PR", "Power"),
        ]
    }
    with admin_conn.cursor() as cur:
        for code, desc in [("JIRA", "Jira 연동"), ("DVFS", "DVFS 테이블")]:
            cur.execute(
                "UPDATE R_SYS_SYSTEM SET DESCRIPTION = :d WHERE SYSTEM_ID = :s",
                d=desc,
                s=s[code]["id"],
            )
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = NULL WHERE SYSTEM_ID = :s", s=s["LIB"]["id"]
        )
    admin_conn.commit()
    for succ, pred in [("LIB", "JIRA"), ("DVFS", "JIRA"), ("POWER", "DVFS")]:
        r = api.put(
            f"/api/v1/admin/systems/{s[succ]['id']}/predecessors",
            json={"systemIds": [s[pred]["id"]]},
            headers=ADMIN,
        )
        assert r.status_code == 200, r.json()
    p = create_project(api)
    evt0 = add_revision(api, p["id"], "EVT0")
    # registered successors: JIRA and DVFS come in as missing predecessors
    register(api, s["LIB"]["id"], p["id"])
    register(api, s["POWER"]["id"], p["id"], evt0["id"])

    hub = api.get(f"/api/v1/projects/{p['id']}/hub", headers=PM).json()

    def shown(rows):
        return {r["name"]: (r["group"], r["description"]) for r in rows}

    assert shown(hub["commonSystems"]) == {
        "JIRA name": ("Infra", "Jira 연동"),
        "LIB name": (None, None),
    }
    assert shown(hub["revisionMatrix"]) == {"POWER name": ("Power", None)}
    assert shown(hub["recommendedOnly"]) == {"DVFS name": ("Power", "DVFS 테이블")}


def test_local_project_has_nothing_to_compare(api):
    p = create_project(api, "LOCAL-1", "로컬")
    card = api.get(f"/api/v1/projects/{p['id']}/hub", headers=PM).json()["project"]
    assert card["erpDiff"] == []


def test_missing_project_is_404(api):
    assert api.get("/api/v1/projects/999999/hub", headers=PM).status_code == 404
