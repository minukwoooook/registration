"""/admin/aliases: Related Teams and Team Aliases of many Projects at once (S11)."""

from tests.db.helpers import ADMIN, PM, add_user, create_project, set_teams

BASE = "/api/v1/admin/aliases"


def test_pm_is_forbidden(api):
    assert api.get(BASE, headers=PM).status_code == 403


def test_lists_every_project_with_teams_and_aliases(api):
    a = create_project(api, "A1", "Alpha")
    b = create_project(api, "B1", "Beta")
    set_teams(api, a["id"], "SOC_DEV")
    api.put(
        f"/api/v1/projects/{a['id']}/aliases",
        json={"aliases": [{"teamCode": "SOC_DEV", "alias": "알파"}]},
        headers=ADMIN,
    )
    got = api.get(BASE, headers=ADMIN).json()
    assert got == [
        {
            "projectId": a["id"],
            "code": "A1",
            "name": "Alpha",
            "teams": ["SOC_DEV"],
            "aliases": [{"teamCode": "SOC_DEV", "alias": "알파"}],
        },
        {"projectId": b["id"], "code": "B1", "name": "Beta", "teams": [], "aliases": []},
    ]


def test_bulk_update_replaces_what_is_sent(api, admin_conn):
    add_user(admin_conn, "b01", "TEAM_B")
    a = create_project(api, "A1", "Alpha")
    b = create_project(api, "B1", "Beta")
    set_teams(api, b["id"], "SOC_DEV")
    r = api.put(
        BASE,
        headers=ADMIN,
        json={
            "projects": [
                {
                    "projectId": a["id"],
                    "teams": ["TEAM_B"],
                    "aliases": [{"teamCode": "TEAM_B", "alias": "에이"}],
                },
                {"projectId": b["id"], "aliases": [{"teamCode": "SOC_DEV", "alias": "비"}]},
            ]
        },
    )
    assert r.status_code == 200
    got = {x["code"]: x for x in api.get(BASE, headers=ADMIN).json()}
    assert got["A1"]["teams"] == ["TEAM_B"]
    assert got["A1"]["aliases"] == [{"teamCode": "TEAM_B", "alias": "에이"}]
    assert got["B1"]["teams"] == ["SOC_DEV"]  # teams not sent: unchanged
    assert got["B1"]["aliases"] == [{"teamCode": "SOC_DEV", "alias": "비"}]


def test_bulk_update_checks_teams(api):
    a = create_project(api, "A1", "Alpha")
    r = api.put(BASE, headers=ADMIN, json={"projects": [{"projectId": a["id"], "teams": ["NOPE"]}]})
    assert r.status_code == 400
