"""/api/v1/ext/*: the read API other department systems call with the shared key (ADR-0041)."""

from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from tests.db.helpers import (
    ADMIN,
    PM,
    add_erp_project,
    add_product_types,
    add_revision,
    create_project,
    create_system,
    make_settings,
    publish_system,
    put_draft,
    register,
    section,
    set_teams,
    text_input,
)

EXT = "/api/v1/ext/systems"
KEY = {"Authorization": "Bearer ext-token"}
REG = "/api/v1/registrations"


def _button(key: str) -> dict:
    return {
        "inputKey": key,
        "type": "BUTTON",
        "label": key,
        "attrs": [
            {"key": "option_source", "values": ["STATIC"]},
            {"key": "multi_yn", "values": ["Y"]},
        ],
        # Not alphabetical: saved values take this order (VALUE_SEQ), so "m2, m3" is kept m3, m2.
        "options": [{"value": o, "label": o} for o in ("m3", "m1", "m2")],
    }


def _set_status(conn, revision: str, status: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REGISTRATION SET STATUS = :st WHERE REVISION_ID ="
            " (SELECT REVISION_ID FROM R_PROJECT_REVISION WHERE REVISION_NAME = :r)",
            st=status,
            r=revision,
        )
    conn.commit()


@pytest.fixture
def system(api):
    """PR System DVFS: Project PRJ1, EVT0 with values, EVT1 without."""
    s = publish_system(
        api,
        "DVFS",
        "PR",
        section("common", text_input("jira_key", required=True), _button("mods")),
        section("blk", text_input("spec"), subcat="USER_DEFINED", name="Parts"),
    )
    p = create_project(api, "PRJ1", "One")
    evt0 = add_revision(api, p["id"], "EVT0")
    evt1 = add_revision(api, p["id"], "EVT1")
    r0 = register(api, s["id"], p["id"], evt0["id"])
    register(api, s["id"], p["id"], evt1["id"])
    r = api.patch(
        f"{REG}/{r0['id']}/values",
        json={
            "changes": [
                {"inputKey": "jira_key", "item": None, "values": ["DVFS-A"]},
                {"inputKey": "mods", "item": None, "values": ["m2", "m3"]},
                {"inputKey": "spec", "item": "CPU", "values": ["/c"]},
                {"inputKey": "spec", "item": "GPU", "values": ["/g"]},
            ],
            "itemsAdded": [
                {"sectionKey": "blk", "name": "CPU"},
                {"sectionKey": "blk", "name": "GPU"},
            ],
        },
        headers=PM,
    )
    assert r.status_code == 200, r.json()
    return s


def _list(api, code="DVFS", **params):
    return api.get(f"{EXT}/{code}/registrations", params=params, headers=KEY)


def _project_id(conn, code: str) -> int:
    with conn.cursor() as cur:
        cur.execute("SELECT PROJECT_ID FROM R_PROJECT WHERE PROJECT_CODE = :c", c=code)
        return cur.fetchone()[0]


def _revision_id(conn, revision: str, project_code: str = "PRJ1") -> int:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT rv.REVISION_ID FROM R_PROJECT_REVISION rv"
            " JOIN R_PROJECT p ON p.PROJECT_ID = rv.PROJECT_ID"
            " WHERE p.PROJECT_CODE = :c AND rv.REVISION_NAME = :r",
            c=project_code,
            r=revision,
        )
        [(rid,)] = cur.fetchall()
        return rid


def _support_start(conn, revision: str) -> str | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT SUPPORT_START FROM R_V_REG_SUMMARY WHERE REVISION_NAME = :r", r=revision
        )
        start = cur.fetchone()[0]
        return start.date().isoformat() if start else None


def _summary_updated_at(conn, revision: str) -> datetime:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT UPDATED_AT FROM R_V_REG_SUMMARY WHERE REVISION_NAME = :r", r=revision
        )
        return cur.fetchone()[0]


# --- the shared key ---------------------------------------------------------------------------


def test_the_key_is_required_and_no_user_id_is_needed(api, system):
    url = f"{EXT}/DVFS/registrations"
    assert api.get(url).status_code == 401
    assert api.get(url, headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert api.get(url, headers=PM).status_code == 401  # a portal user is not a caller
    r = api.get(url, headers=KEY)  # no X-User-Id
    assert r.status_code == 200, r.json()
    assert r.json()["registrations"]


def test_a_browser_call_from_an_allowed_origin_can_read_the_answer(api, system):
    """CORS (ADR-0043): the allow header is on the 200 and the 401; the key is still checked."""
    origin = {"Origin": "http://localhost:3000"}
    r = api.get(f"{EXT}/DVFS/registrations", headers={**origin, **KEY})
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"
    r = api.get(f"{EXT}/DVFS/registrations", headers=origin)
    assert r.status_code == 401
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"
    r = api.get(f"{EXT}/DVFS/registrations", headers={"Origin": "https://evil.example.com", **KEY})
    assert "access-control-allow-origin" not in r.headers


def test_the_internal_token_and_the_ext_key_do_not_open_each_other(api, system):
    r = api.get(f"{EXT}/DVFS/registrations", headers={"Authorization": "Bearer test-token"})
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHENTICATED"
    assert api.post("/internal/jobs/recompute-status", headers=KEY).status_code == 401


def test_a_key_with_non_ascii_bytes_is_401_not_500(api, system):
    r = api.get(f"{EXT}/DVFS/registrations", headers={"Authorization": b"Bearer \xff\xfe"})
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHENTICATED"


def test_without_a_configured_key_every_call_is_refused(admin_conn):
    settings = make_settings().model_copy(update={"external_api_token": ""})
    with TestClient(create_app(settings)) as client:
        url = f"{EXT}/DVFS/registrations"
        assert client.get(url, headers={"Authorization": "Bearer "}).status_code == 401
        assert client.get(url, headers={"Authorization": "Bearer"}).status_code == 401
        assert client.get(url, headers=KEY).status_code == 401


# --- list -------------------------------------------------------------------------------------


def test_list_gives_in_progress_registrations_with_their_values(api, admin_conn, system):
    _set_status(admin_conn, "EVT1", "INCOMPLETE")
    r = _list(api)
    assert r.status_code == 200, r.json()
    body = r.json()
    assert body["system"] == {
        "systemCode": "DVFS",
        "systemName": "DVFS name",
        "scope": "PR",
        "systemGroup": "Core",
    }
    [reg] = body["registrations"]
    updated = reg.pop("updatedAt")
    assert datetime.fromisoformat(updated) == _summary_updated_at(admin_conn, "EVT0")
    assert reg == {
        "projectId": _project_id(admin_conn, "PRJ1"),
        "projectCode": "PRJ1",
        "projectName": "One",
        "plmCode": "LPLM-PRJ1",
        "projectStatus": "ONGOING",  # P9zzr: the Project Status, not the Registration's
        "revision": "EVT0",
        "projectRevisionId": _revision_id(admin_conn, "EVT0"),
        "status": "IN_PROGRESS",
        "missingCount": 0,
        "supportStart": _support_start(admin_conn, "EVT0"),
        "supportEnd": "2099-12-31",  # empty end → the Project's PRA Date
        "versionNo": 1,
        "values": {"jira_key": ["DVFS-A"], "mods": ["m3", "m2"]},  # always arrays, VALUE_SEQ order
        "items": [
            {"section": "blk", "subcatType": "USER_DEFINED", "name": "CPU",
             "values": {"spec": ["/c"]}},
            {"section": "blk", "subcatType": "USER_DEFINED", "name": "GPU",
             "values": {"spec": ["/g"]}},
        ],
        # P9zzs: the same values again, by the zones of the input form (ADR-0047)
        "groups": [
            {"name": "Common", "sectionKey": "common", "subcatType": None,
             "values": {"jira_key": ["DVFS-A"], "mods": ["m3", "m2"]}, "items": None},
            {"name": "Parts", "sectionKey": "blk", "subcatType": "USER_DEFINED", "values": None,
             "items": [{"name": "CPU", "values": {"spec": ["/c"]}},
                       {"name": "GPU", "values": {"spec": ["/g"]}}]},
        ],
    }


def test_status_filter_takes_several_and_empty_registrations_have_no_values(
    api, admin_conn, system
):
    _set_status(admin_conn, "EVT1", "INCOMPLETE")
    regs = _list(api, status=["IN_PROGRESS", "INCOMPLETE"]).json()["registrations"]
    assert [(g["revision"], g["status"]) for g in regs] == [
        ("EVT0", "IN_PROGRESS"),
        ("EVT1", "INCOMPLETE"),
    ]
    assert regs[1]["values"] == {}
    assert regs[1]["items"] == []
    assert [(g["name"], g["values"], g["items"]) for g in regs[1]["groups"]] == [
        ("Common", {}, None),
        ("Parts", None, []),
    ]  # P9zzs: the zones are there without values
    assert regs[1]["missingCount"] == 2  # the required jira_key and the one Item Parts needs
    assert [g["revision"] for g in _list(api, status="INCOMPLETE").json()["registrations"]] == [
        "EVT1"
    ]


def test_an_unknown_status_is_400_and_an_unknown_system_404(api, system):
    r = _list(api, status="ACTIVE")
    assert r.status_code == 400
    assert r.json()["code"] == "VALIDATION_FAILED"
    r = _list(api, code="NOPE")
    assert r.status_code == 404
    assert r.json()["code"] == "NOT_FOUND"


def test_a_system_out_of_use_still_lists(api, admin_conn, system):
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE R_SYS_SYSTEM SET USE_YN = 'N' WHERE SYSTEM_CODE = 'DVFS'")
    admin_conn.commit()
    assert len(_list(api, status=["IN_PROGRESS", "INCOMPLETE"]).json()["registrations"]) == 2


def test_deleted_items_and_inputs_dropped_from_the_version_are_left_out(api, admin_conn, system):
    sid = system["id"]
    api.post(f"/api/v1/admin/systems/{sid}/draft", headers=ADMIN)
    put_draft(
        api,
        sid,
        section("common", _button("mods")),  # jira_key dropped in v2
        section("blk", text_input("spec"), subcat="USER_DEFINED", name="Parts"),
    )
    v2 = api.post(f"/api/v1/admin/systems/{sid}/draft/publish", json={}, headers=ADMIN).json()
    with admin_conn.cursor() as cur:
        cur.execute("SELECT REG_ID FROM R_REGISTRATION WHERE SYSTEM_ID = :s", s=sid)
        regs = [r[0] for r in cur.fetchall()]
        cur.execute("UPDATE R_REG_ITEM SET USE_YN = 'N' WHERE ITEM_NAME = 'GPU'")
    admin_conn.commit()
    r = api.post(
        f"/api/v1/admin/versions/{v2['versionId']}/apply",
        json={"registrationIds": regs},
        headers=ADMIN,
    )
    assert r.status_code == 200, r.json()
    reg = next(g for g in _list(api).json()["registrations"] if g["revision"] == "EVT0")
    assert reg["versionNo"] == 2
    assert reg["values"] == {"mods": ["m3", "m2"]}
    assert [i["name"] for i in reg["items"]] == ["CPU"]


def test_values_of_every_source_are_given(api, admin_conn, system):
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REG_VALUE SET VALUE_SOURCE = 'LINK' WHERE INPUT_ID ="
            " (SELECT INPUT_ID FROM R_SYS_INPUT WHERE INPUT_KEY = 'jira_key')"
        )
    admin_conn.commit()
    [reg] = [g for g in _list(api).json()["registrations"] if g["revision"] == "EVT0"]
    assert reg["values"]["jira_key"] == ["DVFS-A"]


def test_updated_since_includes_the_same_moment_and_excludes_later(api, admin_conn, system):
    t = _summary_updated_at(admin_conn, "EVT0")
    all_states = ["IN_PROGRESS", "INCOMPLETE", "DONE", "DEACTIVATED"]
    at = _list(api, status=all_states, updatedSince=t.isoformat()).json()["registrations"]
    assert "EVT0" in [g["revision"] for g in at]
    later = (t + timedelta(microseconds=1)).isoformat()
    after = _list(api, status=all_states, updatedSince=later).json()["registrations"]
    assert "EVT0" not in [g["revision"] for g in after]
    assert _list(api, updatedSince="2999-01-01T00:00:00").json()["registrations"] == []


def test_a_malformed_updated_since_is_400(api, system):
    r = _list(api, updatedSince="yesterday")
    assert r.status_code == 400
    assert r.json()["code"] == "VALIDATION_FAILED"


def test_a_p_system_has_no_revision(api):
    s = publish_system(api, "PSYS", "P", section("common", text_input("note")))
    p = create_project(api, "PRJ2", "Two")
    register(api, s["id"], p["id"])
    [reg] = _list(api, code="PSYS").json()["registrations"]
    assert reg["projectCode"] == "PRJ2"
    assert reg["revision"] is None
    assert reg["projectRevisionId"] is None
    assert reg["values"] == {}


# --- one Registration -------------------------------------------------------------------------


def test_one_registration_in_any_status(api, admin_conn, system):
    _set_status(admin_conn, "EVT1", "DEACTIVATED")
    r = api.get(f"{EXT}/DVFS/registrations/PRJ1", params={"revision": "evt 1"}, headers=KEY)
    assert r.status_code == 200, r.json()
    body = r.json()
    assert body["system"]["systemCode"] == "DVFS"
    assert (body["projectCode"], body["revision"], body["status"]) == (
        "PRJ1",
        "EVT1",
        "DEACTIVATED",
    )
    one = api.get(f"{EXT}/DVFS/registrations/PRJ1", params={"revision": "EVT0"}, headers=KEY)
    listed = next(g for g in _list(api).json()["registrations"] if g["revision"] == "EVT0")
    assert {k: v for k, v in one.json().items() if k != "system"} == listed


def test_one_registration_not_there_is_404(api, system):
    url = f"{EXT}/DVFS/registrations"
    assert api.get(f"{url}/PRJ1", params={"revision": "EVT9"}, headers=KEY).status_code == 404
    assert api.get(f"{url}/NOPRJ", params={"revision": "EVT0"}, headers=KEY).status_code == 404
    r = api.get(f"{EXT}/NOPE/registrations/PRJ1", params={"revision": "EVT0"}, headers=KEY)
    assert r.status_code == 404


def test_the_revision_must_match_the_scope(api, system):
    r = api.get(f"{EXT}/DVFS/registrations/PRJ1", headers=KEY)  # PR without a Revision
    assert r.status_code == 400
    assert r.json()["code"] == "VALIDATION_FAILED"
    s = publish_system(api, "PSYS", "P", section("common", text_input("note")))
    p = create_project(api, "PRJ2", "Two")
    register(api, s["id"], p["id"])
    assert api.get(f"{EXT}/PSYS/registrations/PRJ2", headers=KEY).status_code == 200
    r = api.get(f"{EXT}/PSYS/registrations/PRJ2", params={"revision": "EVT0"}, headers=KEY)
    assert r.status_code == 400


def test_one_registration_needs_the_key(api, system):
    r = api.get(f"{EXT}/DVFS/registrations/PRJ1", params={"revision": "EVT0"}, headers=PM)
    assert r.status_code == 401


# --- Projects sharing a Project Code (ADR-0044) -----------------------------------------------

ONE = f"{EXT}/PSYS/registration"


@pytest.fixture
def twins(api):
    """P System PSYS on two products sharing Project Code TWIN, each with its own value."""
    s = publish_system(api, "PSYS", "P", section("common", text_input("note")))
    out = []
    for name, plm, note in (("Alpha", "PLM-A", "a"), ("Beta", "PLM-B", "b")):
        p = create_project(api, "TWIN", name, plmCode=plm)
        reg = register(api, s["id"], p["id"])
        r = api.patch(
            f"{REG}/{reg['id']}/values",
            json={"changes": [{"inputKey": "note", "item": None, "values": [note]}]},
            headers=PM,
        )
        assert r.status_code == 200, r.json()
        out.append(p)
    return out


def test_projects_sharing_a_code_are_listed_apart_with_their_own_values(api, twins):
    alpha, beta = twins
    regs = _list(api, code="PSYS", status=["INCOMPLETE", "IN_PROGRESS", "DONE"]).json()
    got = sorted(
        (g["projectId"], g["projectCode"], g["projectName"], g["plmCode"], g["values"])
        for g in regs["registrations"]
    )
    assert got == sorted(
        [
            (alpha["id"], "TWIN", "Alpha", "PLM-A", {"note": ["a"]}),
            (beta["id"], "TWIN", "Beta", "PLM-B", {"note": ["b"]}),
        ]
    )


@pytest.mark.parametrize(
    "key",
    [
        lambda p: {"projectId": p["id"]},
        lambda p: {"plmCode": "PLM-B"},
        lambda p: {"projectCode": "TWIN", "projectName": " beta"},
        lambda p: {"projectCode": "Twin ", "projectName": "BETA"},
    ],
)
def test_one_registration_by_any_one_project_key(api, twins, key):
    beta = twins[1]
    r = api.get(ONE, params=key(beta), headers=KEY)
    assert r.status_code == 200, r.json()
    assert (r.json()["projectId"], r.json()["values"]) == (beta["id"], {"note": ["b"]})


def test_a_shared_code_alone_is_ambiguous_on_both_routes(api, twins):
    for r in (
        api.get(ONE, params={"projectCode": "TWIN"}, headers=KEY),
        api.get(f"{EXT}/PSYS/registrations/TWIN", headers=KEY),
    ):
        assert r.status_code == 409
        assert r.json()["fields"] == [{"field": "projectCode", "reason": "AMBIGUOUS"}]


def test_a_shared_plm_code_is_ambiguous_on_the_project_routes(api, twins):
    """Projects may share a PLM code (ADR-0048): it no longer names one Project."""
    create_project(api, "OTHER", "Gamma", plmCode="PLM-B")
    for r in (api.get(ONE, params={"plmCode": "PLM-B"}, headers=KEY), _on(api, plmCode="PLM-B")):
        assert r.status_code == 409
        assert r.json()["code"] == "RULE_VIOLATION"
        assert r.json()["fields"] == [{"field": "plmCode", "reason": "AMBIGUOUS"}]
    r = api.get(ONE, params={"plmCode": "PLM-A"}, headers=KEY)  # still one Project
    assert (r.status_code, r.json()["projectId"]) == (200, twins[0]["id"])


@pytest.mark.parametrize(
    "params", [{}, {"projectId": 1, "plmCode": "PLM-A"}, {"projectName": "Alpha"}]
)
def test_one_registration_takes_exactly_one_project_key(api, twins, params):
    r = api.get(ONE, params=params, headers=KEY)
    assert r.status_code == 400
    assert r.json()["fields"] == [{"field": "project", "reason": "ONE_KEY_REQUIRED"}]


def test_one_registration_with_a_bad_project_id_or_an_empty_nickname(api, twins):
    r = api.get(ONE, params={"projectId": "abc"}, headers=KEY)
    assert (r.status_code, [f["field"] for f in r.json()["fields"]]) == (400, ["projectId"])
    r = api.get(ONE, params={"projectCode": "TWIN", "projectName": ""}, headers=KEY)
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "projectCode", "reason": "AMBIGUOUS"}]


def test_one_registration_of_an_unknown_or_unregistered_project_is_404(api, twins):
    assert api.get(ONE, params={"plmCode": "NOPE"}, headers=KEY).status_code == 404
    other = create_project(api, "TWIN", "Gamma", plmCode="PLM-G")
    assert api.get(ONE, params={"projectId": other["id"]}, headers=KEY).status_code == 404


def test_the_new_route_normalizes_the_revision_and_needs_the_key(api, system):
    params = {"projectCode": "PRJ1", "revision": "evt 0"}
    r = api.get(f"{EXT}/DVFS/registration", params=params, headers=KEY)
    assert (r.status_code, r.json()["revision"]) == (200, "EVT0")
    assert api.get(f"{EXT}/DVFS/registration", params=params, headers=PM).status_code == 401
    r = api.get(f"{EXT}/DVFS/registration", params={"projectCode": "PRJ1"}, headers=KEY)
    assert r.status_code == 400


# --- Input definition -------------------------------------------------------------------------


def test_inputs_of_the_latest_published_version(api, system):
    api.post(f"/api/v1/admin/systems/{system['id']}/draft", headers=ADMIN)  # a Draft is not shown
    put_draft(api, system["id"], section("common", text_input("draft_only")))
    r = api.get(f"{EXT}/DVFS/inputs", headers=KEY)
    assert r.status_code == 200, r.json()
    body = r.json()
    assert body["system"]["systemCode"] == "DVFS"
    assert body["versionNo"] == 1
    assert body["sections"] == [
        {
            "key": "common",
            "name": "Common",
            "subcatType": None,
            "inputs": [
                {"key": "jira_key", "label": "jira_key", "type": "TEXT", "required": True,
                 "multi": False, "inputGroupName": "Common"},
                {"key": "mods", "label": "mods", "type": "BUTTON", "required": False,
                 "multi": True, "inputGroupName": "Common"},
            ],
        },
        {
            "key": "blk",
            "name": "Parts",
            "subcatType": "USER_DEFINED",
            "inputs": [
                {"key": "spec", "label": "spec", "type": "TEXT", "required": False,
                 "multi": False, "inputGroupName": "Parts"},
            ],
        },
    ]


def test_inputs_of_a_system_never_published(api):
    create_system(api, "NEWSYS", "P")
    body = api.get(f"{EXT}/NEWSYS/inputs", headers=KEY).json()
    assert body["versionNo"] is None
    assert body["sections"] == []
    assert api.get(f"{EXT}/NOPE/inputs", headers=KEY).status_code == 404
    assert api.get(f"{EXT}/NEWSYS/inputs", headers=PM).status_code == 401


# --- review follow-up: other statuses, zones, Systems sharing a Project, updatedAt ---------------


def _fill_evt1(api, admin_conn) -> None:
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT r.REG_ID FROM R_REGISTRATION r JOIN R_PROJECT_REVISION v"
            " ON v.REVISION_ID = r.REVISION_ID WHERE v.REVISION_NAME = 'EVT1'"
        )
        reg_id = cur.fetchone()[0]
    r = api.patch(
        f"{REG}/{reg_id}/values",
        json={"changes": [{"inputKey": "jira_key", "item": None, "values": ["DVFS-B"]}]},
        headers=PM,
    )
    assert r.status_code == 200, r.json()


def test_registrations_in_other_statuses_carry_their_values(api, admin_conn, system):
    _fill_evt1(api, admin_conn)
    _set_status(admin_conn, "EVT1", "DONE")
    listed = _list(api, status=["DONE"]).json()["registrations"]
    assert [(g["revision"], g["values"]) for g in listed] == [("EVT1", {"jira_key": ["DVFS-B"]})]
    one = api.get(f"{EXT}/DVFS/registrations/PRJ1", params={"revision": "EVT1"}, headers=KEY)
    assert one.json()["values"] == {"jira_key": ["DVFS-B"]}
    assert "EVT1" not in [g["revision"] for g in _list(api).json()["registrations"]]


@pytest.mark.parametrize("zone", ["+09:00", "Z"])
def test_a_zoned_updated_since_is_400(api, admin_conn, system, zone):
    """Stored times carry no zone (the DB server's); a zone cannot be compared with them."""
    t = _summary_updated_at(admin_conn, "EVT0")
    r = _list(api, updatedSince=t.isoformat() + zone)
    assert r.status_code == 400
    assert r.json()["code"] == "VALIDATION_FAILED"
    assert r.json()["fields"] == [{"field": "updatedSince", "reason": "HAS_TIME_ZONE"}]


def _id(conn, sql: str, **binds) -> int:
    with conn.cursor() as cur:
        cur.execute(sql, **binds)
        return cur.fetchone()[0]


def test_systems_on_the_same_project_keep_their_own_values(api, admin_conn, system):
    other = publish_system(api, "OTHER", "PR", section("common", text_input("jira_key")))
    evt0 = _id(
        admin_conn, "SELECT REVISION_ID FROM R_PROJECT_REVISION WHERE REVISION_NAME = 'EVT0'"
    )
    pid = _id(admin_conn, "SELECT PROJECT_ID FROM R_PROJECT WHERE PROJECT_CODE = 'PRJ1'")
    reg = register(api, other["id"], pid, evt0)
    r = api.patch(
        f"{REG}/{reg['id']}/values",
        json={"changes": [{"inputKey": "jira_key", "item": None, "values": ["OTHER-X"]}]},
        headers=PM,
    )
    assert r.status_code == 200, r.json()
    [mine] = [g for g in _list(api).json()["registrations"] if g["revision"] == "EVT0"]
    assert mine["values"]["jira_key"] == ["DVFS-A"]
    [theirs] = _list(api, code="OTHER").json()["registrations"]
    assert theirs["values"] == {"jira_key": ["OTHER-X"]}
    assert theirs["items"] == []


def test_a_saved_value_brings_the_registration_into_updated_since(api, admin_conn, system):
    before = _summary_updated_at(admin_conn, "EVT0")
    later = (before + timedelta(microseconds=1)).isoformat()
    assert _list(api, updatedSince=later).json()["registrations"] == []
    reg_id = _id(
        admin_conn,
        "SELECT r.REG_ID FROM R_REGISTRATION r JOIN R_PROJECT_REVISION v"
        " ON v.REVISION_ID = r.REVISION_ID WHERE v.REVISION_NAME = 'EVT0'",
    )
    r = api.patch(
        f"{REG}/{reg_id}/values",
        json={"changes": [{"inputKey": "jira_key", "item": None, "values": ["DVFS-C"]}]},
        headers=PM,
    )
    assert r.status_code == 200, r.json()
    [reg] = _list(api, updatedSince=later).json()["registrations"]
    assert reg["values"]["jira_key"] == ["DVFS-C"]
    assert datetime.fromisoformat(reg["updatedAt"]) > before


@pytest.mark.parametrize("call", ["list", "one"])
def test_list_and_values_are_read_in_one_read_only_snapshot(admin_conn, system, call):
    """Both queries see the same moment: a status saved between them cannot drop the values."""
    import oracledb

    from app.services import ext as service
    from app.services.project_ref import ProjectRef
    from tests.db.conftest import TEST_DB

    with oracledb.connect(**TEST_DB) as conn:
        if call == "list":
            service.registrations(conn, "DVFS", None, None)
        else:
            service.registration(conn, "DVFS", ProjectRef(project_code="PRJ1"), "EVT0")
        with conn.cursor() as cur, pytest.raises(oracledb.DatabaseError, match="ORA-01456"):
            cur.execute("UPDATE R_REGISTRATION SET MISSING_CNT = MISSING_CNT WHERE 1 = 0")
        conn.rollback()


# --- Project list (P9zzk) ---------------------------------------------------------------------

PROJECTS = "/api/v1/ext/projects"


def _project_row(conn, code: str) -> tuple:
    with conn.cursor() as cur:
        cur.execute("SELECT CREATED_AT, UPDATED_AT FROM R_PROJECT WHERE PROJECT_CODE = :c", c=code)
        return cur.fetchone()


@pytest.fixture
def projects(api, admin_conn):
    """ERP PRJB (SOC, two Revisions), LOCAL PRJA (no PLM values, LSI not in PRODUCT_TYPE,
    no PRA Date, CLOSED, no Revision)."""
    add_product_types(admin_conn, "SOC")
    add_erp_project(admin_conn, "PRJB", "B-Chip", plm_code="PLM-B", plm_name="B Platform")
    b = create_project(
        api, "PRJB", "Bee", source="ERP", plmCode="PLM-B", plmName="B Platform",
        praDate="2027-03-01",
    )
    add_revision(api, b["id"], "EVT0")
    add_revision(api, b["id"], "EVT1")
    create_project(api, "PRJA", "Ay", productType="LSI", plmCode=None, plmName=None)
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_PROJECT SET PRA_DATE = NULL, STATUS = 'CLOSED' WHERE PROJECT_CODE = 'PRJA'"
        )
    admin_conn.commit()


def test_the_project_list_needs_the_key(api, projects):
    assert api.get(PROJECTS).status_code == 401
    assert api.get(PROJECTS, headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert api.get(PROJECTS, headers=PM).status_code == 401
    r = api.get(PROJECTS, headers={"Authorization": "Bearer test-token"})  # the internal token
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHENTICATED"


def test_without_a_configured_key_the_project_list_is_refused(admin_conn):
    settings = make_settings().model_copy(update={"external_api_token": ""})
    with TestClient(create_app(settings)) as client:
        assert client.get(PROJECTS, headers={"Authorization": "Bearer "}).status_code == 401


def test_every_project_is_listed_by_code_with_its_stored_fields(api, admin_conn, projects):
    r = api.get(PROJECTS, headers=KEY)  # no X-User-Id
    assert r.status_code == 200, r.json()
    a, b = r.json()["projects"]
    a_created, a_updated = _project_row(admin_conn, "PRJA")
    b_created, b_updated = _project_row(admin_conn, "PRJB")
    assert a == {
        "projectId": _project_id(admin_conn, "PRJA"),
        "projectCode": "PRJA",
        "projectName": "Ay",
        "productTypeCode": "LSI",
        "productTypeName": None,  # not in PRODUCT_TYPE, still listed
        "plmCode": None,
        "plmName": None,
        "praDate": None,
        "source": "LOCAL",
        "plmLinked": False,
        "status": "CLOSED",
        "createdAt": a_created.isoformat(),
        "updatedAt": a_updated.isoformat(),
        "revisions": [],
        "projectRevisions": [],
    }
    assert b == {
        "projectId": _project_id(admin_conn, "PRJB"),
        "projectCode": "PRJB",
        "projectName": "Bee",
        "productTypeCode": "SOC",
        "productTypeName": "Soc",
        "plmCode": "PLM-B",
        "plmName": "B Platform",
        "praDate": "2027-03-01",
        "source": "ERP",
        "plmLinked": True,
        "status": "ONGOING",
        "createdAt": b_created.isoformat(),
        "updatedAt": b_updated.isoformat(),
        "revisions": ["EVT0", "EVT1"],
        "projectRevisions": [
            {"projectRevisionId": _revision_id(admin_conn, "EVT0", "PRJB"), "revisionName": "EVT0"},
            {"projectRevisionId": _revision_id(admin_conn, "EVT1", "PRJB"), "revisionName": "EVT1"},
        ],
    }


def test_revisions_follow_the_hub_order(api, admin_conn, projects):
    with admin_conn.cursor() as cur:  # EVT1 moved first, as a reorder in the hub would
        cur.execute(
            "UPDATE R_PROJECT_REVISION SET SORT_ORDER = -1 WHERE REVISION_NAME = 'EVT1'"
        )
        admin_conn.commit()
        cur.execute("SELECT PROJECT_ID FROM R_PROJECT WHERE PROJECT_CODE = 'PRJB'")
        [pid] = cur.fetchone()
    hub = api.get(f"/api/v1/projects/{pid}/hub", headers=PM).json()["revisions"]
    hub = [r["name"] for r in hub]
    [_, b] = api.get(PROJECTS, headers=KEY).json()["projects"]
    assert b["revisions"] == hub == ["EVT1", "EVT0"]
    assert [r["revisionName"] for r in b["projectRevisions"]] == hub


def test_only_an_edit_of_the_project_moves_updated_at(api, admin_conn, projects):
    """Revisions, Related Teams and Aliases leave it; an edit of the Project moves it."""
    with admin_conn.cursor() as cur:
        cur.execute("SELECT PROJECT_ID FROM R_PROJECT WHERE PROJECT_CODE = 'PRJA'")
        [pid] = cur.fetchone()
    [a, _] = api.get(PROJECTS, headers=KEY).json()["projects"]
    add_revision(api, pid, "EVT0")
    set_teams(api, pid, "SOC_DEV")
    r = api.put(
        f"/api/v1/projects/{pid}/aliases",
        json={"aliases": [{"teamCode": "SOC_DEV", "alias": "a"}]},
        headers=ADMIN,
    )
    assert r.status_code == 200, r.json()
    [after_others, _] = api.get(PROJECTS, headers=KEY).json()["projects"]
    assert after_others["revisions"] == ["EVT0"]
    assert after_others["updatedAt"] == a["updatedAt"]

    r = api.patch(f"/api/v1/projects/{pid}", json={"name": "Ay2"}, headers=PM)
    assert r.status_code == 200, r.json()
    [edited, _] = api.get(PROJECTS, headers=KEY).json()["projects"]
    assert edited["projectName"] == "Ay2"
    assert datetime.fromisoformat(edited["updatedAt"]) > datetime.fromisoformat(a["updatedAt"])


def test_revisions_with_the_same_sort_order_follow_their_creation(api, admin_conn, projects):
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE R_PROJECT_REVISION SET SORT_ORDER = 0")
    admin_conn.commit()
    [_, b] = api.get(PROJECTS, headers=KEY).json()["projects"]
    assert b["revisions"] == ["EVT0", "EVT1"]  # EVT0 was added first (lower REVISION_ID)


def test_no_projects_is_an_empty_list(api):
    r = api.get(PROJECTS, headers=KEY)
    assert r.status_code == 200
    assert r.json() == {"projects": []}


def test_projects_and_revisions_are_read_in_one_read_only_snapshot(admin_conn, projects):
    import oracledb

    from app.services import ext as service
    from tests.db.conftest import TEST_DB

    with oracledb.connect(**TEST_DB) as conn:
        service.projects(conn)
        with conn.cursor() as cur, pytest.raises(oracledb.DatabaseError, match="ORA-01456"):
            cur.execute("UPDATE R_PROJECT SET STATUS = STATUS WHERE 1 = 0")
        conn.rollback()


# --- System list (P9zzl) ----------------------------------------------------------------------

SYSTEMS = "/api/v1/ext/systems"


@pytest.fixture
def systems(api, admin_conn):
    """ZETA (P, published, group Core), BETA (PR, never published, in use, group Infra),
    ALPHA (PR, never published, no group, out of use)."""
    publish_system(api, "ZETA", "P", section("common", text_input("k")))
    create_system(api, "BETA", "PR", group="Infra")
    create_system(api, "ALPHA", "PR")
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET USE_YN = 'N', SYSTEM_GROUP = NULL WHERE SYSTEM_CODE = 'ALPHA'"
        )
    admin_conn.commit()


def test_the_system_list_needs_the_key(api, systems):
    assert api.get(SYSTEMS).status_code == 401
    assert api.get(SYSTEMS, headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert api.get(SYSTEMS, headers=PM).status_code == 401
    r = api.get(SYSTEMS, headers={"Authorization": "Bearer test-token"})  # the internal token
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHENTICATED"


def test_without_a_configured_key_the_system_list_is_refused(admin_conn):
    settings = make_settings().model_copy(update={"external_api_token": ""})
    with TestClient(create_app(settings)) as client:
        assert client.get(SYSTEMS, headers={"Authorization": "Bearer "}).status_code == 401


def test_every_system_is_listed_by_code_out_of_use_included(api, systems):
    r = api.get(SYSTEMS, headers=KEY)  # no X-User-Id
    assert r.status_code == 200, r.json()
    assert r.json() == {
        "systems": [
            {
                "systemCode": "ALPHA",
                "systemName": "ALPHA name",
                "scope": "PR",
                "systemGroup": None,
                "inUse": False,
            },
            {
                "systemCode": "BETA",
                "systemName": "BETA name",
                "scope": "PR",
                "systemGroup": "Infra",
                "inUse": True,
            },
            {
                "systemCode": "ZETA",
                "systemName": "ZETA name",
                "scope": "P",
                "systemGroup": "Core",
                "inUse": True,
            },
        ]
    }


def test_no_systems_is_an_empty_list(api):
    r = api.get(SYSTEMS, headers=KEY)
    assert r.status_code == 200
    assert r.json() == {"systems": []}


def test_a_listed_code_opens_the_system_routes(api, systems):
    for s in api.get(SYSTEMS, headers=KEY).json()["systems"]:
        r = api.get(f"{SYSTEMS}/{s['systemCode']}/registrations", headers=KEY)
        assert r.status_code == 200, r.json()
        keys = ("systemCode", "systemName", "scope", "systemGroup")
        assert r.json()["system"] == {k: s[k] for k in keys}


# --- Systems a Project is registered on (P9zzo) -----------------------------------------------

PROJECT_SYSTEMS = "/api/v1/ext/projects/systems"
ALL = ["INCOMPLETE", "IN_PROGRESS", "DONE", "DEACTIVATED"]


@pytest.fixture
def on_project(api, admin_conn, system):
    """PRJ1 is on DVFS (PR: EVT0 IN_PROGRESS, EVT1 DEACTIVATED) and APSYS (P, group Infra, no
    required Input so IN_PROGRESS).
    PRJ2 is on APSYS only and must not show up under PRJ1."""
    _set_status(admin_conn, "EVT1", "DEACTIVATED")
    s = publish_system(api, "APSYS", "P", section("common", text_input("note")), group="Infra")
    register(api, s["id"], _project_id(admin_conn, "PRJ1"))
    other = create_project(api, "PRJ2", "Two")
    register(api, s["id"], other["id"])


def _on(api, **params):
    return api.get(PROJECT_SYSTEMS, params=params, headers=KEY)


def test_project_systems_need_the_key(api, on_project):
    params = {"projectCode": "PRJ1"}
    assert api.get(PROJECT_SYSTEMS, params=params).status_code == 401
    wrong = {"Authorization": "Bearer wrong"}
    assert api.get(PROJECT_SYSTEMS, params=params, headers=wrong).status_code == 401
    assert api.get(PROJECT_SYSTEMS, params=params, headers=PM).status_code == 401
    internal = {"Authorization": "Bearer test-token"}
    r = api.get(PROJECT_SYSTEMS, params=params, headers=internal)
    assert (r.status_code, r.json()["code"]) == (401, "UNAUTHENTICATED")


def test_without_a_configured_key_project_systems_are_refused(admin_conn):
    settings = make_settings().model_copy(update={"external_api_token": ""})
    with TestClient(create_app(settings)) as client:
        r = client.get(PROJECT_SYSTEMS, params={"projectCode": "PRJ1"},
                       headers={"Authorization": "Bearer "})
        assert r.status_code == 401


def test_every_registration_of_the_project_grouped_by_system(api, admin_conn, on_project):
    r = _on(api, projectCode="PRJ1")  # no X-User-Id, no status: every status
    assert r.status_code == 200, r.json()
    body = r.json()
    assert body["project"] == {
        "projectId": _project_id(admin_conn, "PRJ1"),
        "projectCode": "PRJ1",
        "projectName": "One",
        "plmCode": "LPLM-PRJ1",
        "status": "ONGOING",  # P9zzr: the Project Status
    }
    got = [
        (s["systemCode"], s["systemName"], s["scope"], s["systemGroup"],
         [(g["revision"], g["status"]) for g in s["registrations"]])
        for s in body["systems"]
    ]
    assert got == [
        ("APSYS", "APSYS name", "P", "Infra", [(None, "IN_PROGRESS")]),
        ("DVFS", "DVFS name", "PR", "Core", [("EVT0", "IN_PROGRESS"), ("EVT1", "DEACTIVATED")]),
    ]
    # Each field means what it means in the System's own list; values are left out.
    keep = ("revision", "projectRevisionId", "status", "missingCount", "supportStart",
            "supportEnd", "versionNo", "updatedAt")
    for s in body["systems"]:
        listed = _list(api, code=s["systemCode"], status=ALL).json()["registrations"]
        mine = [{k: g[k] for k in keep} for g in listed if g["projectCode"] == "PRJ1"]
        assert s["registrations"] == mine
        assert all(set(g) == set(keep) for g in s["registrations"])


def test_the_status_filter_takes_several_and_may_leave_no_system(api, on_project):
    body = _on(api, projectCode="PRJ1", status=["DEACTIVATED", "INCOMPLETE"]).json()
    got = [(s["systemCode"], [g["revision"] for g in s["registrations"]]) for s in body["systems"]]
    assert got == [("DVFS", ["EVT1"])]  # APSYS and EVT0 are IN_PROGRESS
    body = _on(api, projectCode="PRJ1", status="IN_PROGRESS").json()
    got = [(s["systemCode"], [g["revision"] for g in s["registrations"]]) for s in body["systems"]]
    assert got == [("APSYS", [None]), ("DVFS", ["EVT0"])]
    r = _on(api, projectCode="PRJ1", status="DONE")
    assert r.status_code == 200
    assert r.json()["systems"] == []
    assert r.json()["project"]["projectCode"] == "PRJ1"
    r = _on(api, projectCode="PRJ1", status="ACTIVE")
    assert (r.status_code, r.json()["code"]) == (400, "VALIDATION_FAILED")


def test_no_status_gives_all_four_with_stored_support_dates(api, admin_conn, on_project):
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REGISTRATION SET STATUS = 'DONE', SUPPORT_START = DATE '2026-01-05',"
            " SUPPORT_END = DATE '2026-06-30' WHERE REVISION_ID IS NULL AND PROJECT_ID = :p",
            p=_project_id(admin_conn, "PRJ1"),
        )
    admin_conn.commit()
    _set_status(admin_conn, "EVT0", "INCOMPLETE")
    body = _on(api, projectCode="PRJ1").json()
    got = [(s["systemCode"], g["revision"], g["status"], g["supportStart"], g["supportEnd"])
           for s in body["systems"] for g in s["registrations"]]
    assert got == [
        ("APSYS", None, "DONE", "2026-01-05", "2026-06-30"),
        ("DVFS", "EVT0", "INCOMPLETE", _support_start(admin_conn, "EVT0"), "2099-12-31"),
        ("DVFS", "EVT1", "DEACTIVATED", _support_start(admin_conn, "EVT1"), "2099-12-31"),
    ]


def test_the_key_is_checked_before_the_status(api, on_project):
    r = api.get(PROJECT_SYSTEMS, params={"projectCode": "PRJ1", "status": "ACTIVE"})
    assert (r.status_code, r.json()["code"]) == (401, "UNAUTHENTICATED")


def test_a_project_on_no_system_is_an_empty_list(api, on_project):
    create_project(api, "PRJ3", "Three")
    r = _on(api, projectCode="PRJ3")
    assert r.status_code == 200, r.json()
    assert r.json()["systems"] == []


@pytest.mark.parametrize(
    "key",
    [
        lambda p: {"projectId": p["id"]},
        lambda p: {"plmCode": "PLM-B"},
        lambda p: {"projectCode": "twin", "projectName": " Beta "},
    ],
)
def test_project_systems_by_any_one_project_key(api, twins, key):
    alpha, beta = twins
    r = _on(api, **key(beta))
    assert r.status_code == 200, r.json()
    body = r.json()
    assert body["project"]["projectId"] == beta["id"]
    [psys] = body["systems"]
    assert psys["systemCode"] == "PSYS"
    assert len(psys["registrations"]) == 1  # Alpha's Registration on the same code stays out


def test_project_systems_judge_the_project_like_one_registration(api, twins):
    r = _on(api, projectCode="TWIN")
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "projectCode", "reason": "AMBIGUOUS"}]
    for params in ({}, {"projectId": twins[0]["id"], "plmCode": "PLM-A"}, {"projectName": "Alpha"}):
        r = _on(api, **params)
        assert r.status_code == 400
        assert r.json()["fields"] == [{"field": "project", "reason": "ONE_KEY_REQUIRED"}]
    for params, field in (
        ({"plmCode": "NOPE"}, "plmCode"),
        ({"projectId": 999999}, "projectId"),
        ({"projectCode": "NOPE"}, "projectCode"),
    ):
        r = _on(api, **params)
        assert r.status_code == 404
        assert r.json()["fields"] == [{"field": field, "reason": "NOT_FOUND"}]


def test_project_systems_are_read_in_one_read_only_snapshot(admin_conn, on_project):
    import oracledb

    from app.services import ext as service
    from app.services.project_ref import ProjectRef
    from tests.db.conftest import TEST_DB

    with oracledb.connect(**TEST_DB) as conn:
        service.project_systems(conn, ProjectRef(project_code="PRJ1"), None)
        with conn.cursor() as cur, pytest.raises(oracledb.DatabaseError, match="ORA-01456"):
            cur.execute("UPDATE R_REGISTRATION SET MISSING_CNT = MISSING_CNT WHERE 1 = 0")
        conn.rollback()


# --- projectRevisionId (P9zzp, ADR-0046) ------------------------------------------------------


def test_project_revision_id_stays_when_the_revision_is_renamed(api, admin_conn, system):
    """The single lookup carries it too, and it names the Revision in /ext/projects."""
    evt1 = _revision_id(admin_conn, "EVT1")
    r = api.patch(f"/api/v1/revisions/{evt1}", json={"name": "PROTO"}, headers=PM)
    assert r.status_code == 200, r.json()
    listed = _list(api, status=["IN_PROGRESS", "INCOMPLETE"]).json()["registrations"]
    assert {g["revision"]: g["projectRevisionId"] for g in listed} == {
        "EVT0": _revision_id(admin_conn, "EVT0"),
        "PROTO": evt1,
    }
    one = api.get(
        f"{EXT}/DVFS/registration",
        params={"projectCode": "PRJ1", "revision": "PROTO"},
        headers=KEY,
    ).json()
    assert one["projectRevisionId"] == evt1
    [p] = api.get(PROJECTS, headers=KEY).json()["projects"]
    assert {"projectRevisionId": evt1, "revisionName": "PROTO"} in p["projectRevisions"]


def test_project_systems_carry_the_stored_project_revision_id(api, admin_conn, on_project):
    body = _on(api, projectCode="PRJ1").json()
    got = {
        (s["systemCode"], g["revision"]): g["projectRevisionId"]
        for s in body["systems"]
        for g in s["registrations"]
    }
    assert got == {
        ("APSYS", None): None,  # a P System
        ("DVFS", "EVT0"): _revision_id(admin_conn, "EVT0"),
        ("DVFS", "EVT1"): _revision_id(admin_conn, "EVT1"),
    }


# --- status=ALL (P9zzq) -----------------------------------------------------------------------


def test_status_all_lists_what_the_four_statuses_list(api, admin_conn, system):
    """One Registration in each of the four statuses: EVT2 starts INCOMPLETE (jira_key empty)."""
    p = _project_id(admin_conn, "PRJ1")
    for name in ("EVT2", "EVT3"):
        register(api, system["id"], p, add_revision(api, p, name)["id"])
    _set_status(admin_conn, "EVT1", "DEACTIVATED")
    _set_status(admin_conn, "EVT3", "DONE")
    r = _list(api, status="ALL")
    assert r.status_code == 200, r.json()
    assert r.json() == _list(api, status=ALL).json()
    regs = r.json()["registrations"]
    assert [(g["revision"], g["status"]) for g in regs] == [
        ("EVT0", "IN_PROGRESS"),
        ("EVT1", "DEACTIVATED"),
        ("EVT2", "INCOMPLETE"),
        ("EVT3", "DONE"),
    ]
    since = _list(api, status="ALL", updatedSince="2000-01-01T00:00:00")
    assert since.status_code == 200, since.json()
    assert since.json() == r.json()


def test_project_systems_status_all_is_the_same_as_no_status(api, on_project):
    r = _on(api, projectCode="PRJ1", status="ALL")
    assert r.status_code == 200, r.json()
    assert r.json() == _on(api, projectCode="PRJ1").json()


ALL_URLS = [
    (f"{EXT}/DVFS/registrations", {}),
    (PROJECT_SYSTEMS, {"projectCode": "PRJ1"}),
]


@pytest.mark.parametrize("url,params", ALL_URLS)
def test_all_with_another_status_is_400(api, on_project, url, params):
    r = api.get(url, params={**params, "status": ["ALL", "DONE"]}, headers=KEY)
    assert r.status_code == 400
    assert r.json()["code"] == "VALIDATION_FAILED"
    assert r.json()["fields"] == [{"field": "status", "reason": "ALL_WITH_OTHERS"}]
    r = api.get(url, params={**params, "status": ["ALL", "ALL"]}, headers=KEY)
    assert r.status_code == 200, r.json()
    assert r.json() == api.get(url, params={**params, "status": "ALL"}, headers=KEY).json()


@pytest.mark.parametrize("url,params", ALL_URLS)
def test_status_all_still_needs_the_key(api, on_project, url, params):
    r = api.get(url, params={**params, "status": "ALL"})
    assert (r.status_code, r.json()["code"]) == (401, "UNAUTHENTICATED")


# --- Project Status beside the Project (P9zzr) ------------------------------------------------


def test_a_closed_project_shows_in_every_project_field(api, admin_conn, on_project):
    pid = _project_id(admin_conn, "PRJ1")
    r = api.patch(f"/api/v1/projects/{pid}", json={"status": "CLOSED"}, headers=PM)
    assert r.status_code == 200, r.json()
    listed = _list(api, status="ALL").json()["registrations"]
    assert [(g["revision"], g["projectStatus"], g["status"]) for g in listed] == [
        ("EVT0", "CLOSED", "IN_PROGRESS"),  # the Registration Status stays its own
        ("EVT1", "CLOSED", "DEACTIVATED"),
    ]
    one = api.get(f"{EXT}/DVFS/registration", params={"projectId": pid, "revision": "EVT0"},
                  headers=KEY)
    assert one.json()["projectStatus"] == "CLOSED"
    old = api.get(f"{EXT}/DVFS/registrations/PRJ1", params={"revision": "EVT0"}, headers=KEY)
    assert old.json()["projectStatus"] == "CLOSED"
    body = _on(api, projectId=pid).json()
    assert body["project"]["status"] == "CLOSED"
    other = _list(api, code="APSYS").json()["registrations"]
    assert {(g["projectCode"], g["projectStatus"]) for g in other} == {
        ("PRJ1", "CLOSED"),
        ("PRJ2", "ONGOING"),
    }


def test_closing_a_project_brings_only_its_registrations_into_updated_since(
    api, admin_conn, on_project
):
    with admin_conn.cursor() as cur:
        cur.execute("SELECT MAX(UPDATED_AT) FROM R_V_REG_SUMMARY")
        latest = cur.fetchone()[0]
    later = (latest + timedelta(microseconds=1)).isoformat()
    for code in ("DVFS", "APSYS"):
        assert _list(api, code=code, status="ALL", updatedSince=later).json()["registrations"] == []
    pid = _project_id(admin_conn, "PRJ1")
    r = api.patch(f"/api/v1/projects/{pid}", json={"status": "CLOSED"}, headers=PM)
    assert r.status_code == 200, r.json()
    dvfs = _list(api, status="ALL", updatedSince=later).json()["registrations"]
    assert [(g["revision"], g["projectStatus"]) for g in dvfs] == [
        ("EVT0", "CLOSED"),
        ("EVT1", "CLOSED"),
    ]
    assert all(datetime.fromisoformat(g["updatedAt"]) > latest for g in dvfs)
    apsys = _list(api, code="APSYS", status="ALL", updatedSince=later).json()["registrations"]
    assert [g["projectCode"] for g in apsys] == ["PRJ1"]  # PRJ2 was not edited
    on = _on(api, projectId=pid).json()["systems"]
    assert all(datetime.fromisoformat(g["updatedAt"]) > latest
               for s in on for g in s["registrations"])


# --- groups: the values by the zones of the input form (P9zzs, ADR-0047) ----------------------


@pytest.fixture
def zoned(api):
    """PR System ZONED, v1: Input Groups Regression and Environment (no ungrouped common Input),
    Item Sections Suites (no Item yet) before Parts (the Section order, not the key order), and
    Empty without Inputs. PRJ1 EVT0 has values."""
    s = publish_system(
        api,
        "ZONED",
        "PR",
        section(
            "common",
            text_input("r1", inputGroup="Regression"),
            text_input("r2", inputGroup="Regression"),
            text_input("e1", inputGroup="Environment"),
        ),
        section("sui", text_input("path"), subcat="USER_DEFINED", name="Suites"),
        section("blk", text_input("spec"), subcat="USER_DEFINED", name="Parts"),
        section("emp", subcat="USER_DEFINED", name="Empty"),
    )
    p = create_project(api, "PRJ1", "One")
    evt0 = add_revision(api, p["id"], "EVT0")
    r0 = register(api, s["id"], p["id"], evt0["id"])
    r = api.patch(
        f"{REG}/{r0['id']}/values",
        json={
            "changes": [
                {"inputKey": "r2", "item": None, "values": ["b"]},
                {"inputKey": "r1", "item": None, "values": ["a"]},
                {"inputKey": "spec", "item": "NPU", "values": ["/n"]},
                {"inputKey": "spec", "item": "CPU", "values": ["/c"]},
            ],
            "itemsAdded": [
                {"sectionKey": "blk", "name": "NPU"},
                {"sectionKey": "blk", "name": "CPU"},
            ],
        },
        headers=PM,
    )
    assert r.status_code == 200, r.json()
    return {"system": s, "reg": r0}


def _one(api, code: str, revision: str) -> dict:
    r = api.get(f"{EXT}/{code}/registrations/PRJ1", params={"revision": revision}, headers=KEY)
    assert r.status_code == 200, r.json()
    return r.json()


def test_groups_follow_the_zones_of_the_input_form(api, zoned):
    reg = _one(api, "ZONED", "EVT0")
    assert reg["groups"] == [
        # no Common: every common Input is in an Input Group
        {"name": "Regression", "sectionKey": "common", "subcatType": None,
         "values": {"r1": ["a"], "r2": ["b"]}, "items": None},
        {"name": "Environment", "sectionKey": "common", "subcatType": None,
         "values": {}, "items": None},  # a zone without values is there
        {"name": "Suites", "sectionKey": "sui", "subcatType": "USER_DEFINED",
         "values": None, "items": []},
        {"name": "Parts", "sectionKey": "blk", "subcatType": "USER_DEFINED", "values": None,
         "items": [{"name": "CPU", "values": {"spec": ["/c"]}},
                   {"name": "NPU", "values": {"spec": ["/n"]}}]},
        # Empty has no Inputs: not a zone
    ]
    # the flat fields are as before
    assert reg["values"] == {"r1": ["a"], "r2": ["b"]}
    assert [(i["section"], i["name"]) for i in reg["items"]] == [("blk", "CPU"), ("blk", "NPU")]
    listed = _list(api, code="ZONED", status="ALL").json()["registrations"]
    assert listed[0]["groups"] == reg["groups"]


def test_each_registration_gets_the_zones_of_its_own_version(api, admin_conn, zoned):
    sid = zoned["system"]["id"]
    p = _project_id(admin_conn, "PRJ1")
    evt1 = add_revision(api, p, "EVT1")
    register(api, sid, p, evt1["id"])  # follows v1 as well
    api.post(f"/api/v1/admin/systems/{sid}/draft", headers=ADMIN)
    put_draft(
        api,
        sid,
        section(
            "common",
            text_input("r1"),
            text_input("r2", inputGroup="Nightly"),
            text_input("e1", inputGroup="Environment"),
        ),
        section("sui", text_input("path"), subcat="USER_DEFINED", name="Suites"),
        section("blk", text_input("spec"), subcat="USER_DEFINED", name="Parts"),
    )
    v2 = api.post(f"/api/v1/admin/systems/{sid}/draft/publish", json={}, headers=ADMIN).json()
    r = api.post(
        f"/api/v1/admin/versions/{v2['versionId']}/apply",
        json={"registrationIds": [zoned["reg"]["id"]]},
        headers=ADMIN,
    )
    assert r.status_code == 200, r.json()

    def zones(revision):
        return [(g["name"], g["values"]) for g in _one(api, "ZONED", revision)["groups"]][:3]

    assert zones("EVT0") == [
        ("Common", {"r1": ["a"]}),
        ("Nightly", {"r2": ["b"]}),
        ("Environment", {}),
    ]
    assert zones("EVT1") == [("Regression", {}), ("Environment", {}), ("Suites", None)]
    # one list answer with both versions: each Registration keeps its own zones
    listed = {g["revision"]: g for g in _list(api, code="ZONED", status="ALL").json()[
        "registrations"]}
    assert (listed["EVT0"]["versionNo"], listed["EVT1"]["versionNo"]) == (2, 1)
    assert [g["name"] for g in listed["EVT0"]["groups"]] == [
        "Common", "Nightly", "Environment", "Suites", "Parts"
    ]
    assert [g["name"] for g in listed["EVT1"]["groups"]] == [
        "Regression", "Environment", "Suites", "Parts"
    ]
    assert listed["EVT0"]["groups"] == _one(api, "ZONED", "EVT0")["groups"]


def test_inputs_give_the_zone_of_each_input(api, zoned):
    body = api.get(f"{EXT}/ZONED/inputs", headers=KEY).json()
    assert [
        (s["key"], i["key"], i["inputGroupName"]) for s in body["sections"] for i in s["inputs"]
    ] == [
        ("common", "r1", "Regression"),
        ("common", "r2", "Regression"),
        ("common", "e1", "Environment"),
        ("sui", "path", "Suites"),
        ("blk", "spec", "Parts"),
    ]


def test_groups_name_each_value_as_the_owner_view_does(api, admin_conn, zoned):
    """The API (Python) and the view (SQL) compute the zone apart: they must agree."""
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT INPUT_KEY, ITEM_NAME, INPUT_GROUP_NAME FROM R_V_REG_VALUE"
            " WHERE SYSTEM_CODE = 'ZONED' AND INPUT_KEY IS NOT NULL"
        )
        from_view = set(cur.fetchall())
    from_api = set()
    for g in _one(api, "ZONED", "EVT0")["groups"]:
        items = g["items"] if g["items"] is not None else [{"name": None, "values": g["values"]}]
        for item in items:
            from_api |= {(key, item["name"], g["name"]) for key in item["values"]}
    assert from_api == from_view
    assert len(from_view) == 4
