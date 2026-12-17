"""System page popup entry (S5-E, P9zz, ADR-0037).

GET /embed/registration finds the Registration from codes and writes nothing.
POST /embed/registrations adds a missing Revision at save, in one transaction with its PR Default
Systems and the target (spec.md → 4. System 추가·입력 페이지 → System 페이지 팝업 진입).
"""

import pytest

from app import mail
from tests.db.helpers import (
    ADMIN,
    PM,
    add_product_types,
    add_revision,
    create_project,
    create_query,
    create_system,
    publish_system,
    register,
    section,
    text_input,
)
from tests.db.test_defaults_api import set_ptypes
from tests.db.test_ready_mail_api import outbox
from tests.db.test_runtime_api import query_button
from tests.db.test_sync_query_api import MERGE, put_sync
from tests.db.test_sync_request_db import seq, state
from tests.db.test_version_apply_api import static_default

V1 = "/api/v1"
LOOKUP = f"{V1}/embed/registration"
EMBED = f"{V1}/embed/registrations"


@pytest.fixture(autouse=True)
def _setup(api, admin_conn):
    add_product_types(admin_conn, "SOC")
    mail.configure("http://portal/common/v3/reg")
    yield
    mail.configure("")


def needs_k() -> dict:
    return section("common", text_input("k", required=True), text_input("memo"))


def change(key: str, *values: str) -> dict:
    return {"inputKey": key, "item": None, "values": list(values)}


def lookup(api, headers=PM, **params):
    return api.get(LOOKUP, params=params, headers=headers)


def ok_lookup(api, **params) -> dict:
    r = lookup(api, **params)
    assert r.status_code == 200, r.json()
    return r.json()


def embed(api, system_id: int, project_id: int, revision_name: str | None, *changes, **body):
    payload = {"systemId": system_id, "projectId": project_id, "changes": list(changes), **body}
    if revision_name is not None:
        payload["revisionName"] = revision_name
    return api.post(EMBED, json=payload, headers=PM)


def revisions_of(conn, project_id: int) -> list[str]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT REVISION_NAME FROM R_PROJECT_REVISION WHERE PROJECT_ID = :p ORDER BY 1",
            p=project_id,
        )
        return [r[0] for r in cur.fetchall()]


def regs_of(conn, project_id: int) -> list[tuple]:
    """(system code, revision name, origin, status) of a Project's Registrations."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT s.SYSTEM_CODE, r.REVISION_NAME, g.ORIGIN, g.STATUS FROM R_REGISTRATION g"
            " JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = g.SYSTEM_ID"
            " LEFT JOIN R_PROJECT_REVISION r ON r.REVISION_ID = g.REVISION_ID"
            " WHERE g.PROJECT_ID = :p ORDER BY 1, 2",
            p=project_id,
        )
        return cur.fetchall()


def cell(api, reg_id: int, key: str) -> list[str] | None:
    form = api.get(f"{V1}/registrations/{reg_id}/form", headers=PM).json()
    v = next((v for v in form["values"] if v["inputKey"] == key and v["item"] is None), None)
    return v and v["values"]


# --- GET /embed/registration -----------------------------------------------------------------


def test_a_registered_p_system_is_found_by_codes(api):
    s = publish_system(api, "JIRA", "P", needs_k())
    p = create_project(api, "PRJ1", "One")
    reg = register(api, s["id"], p["id"])

    assert ok_lookup(api, projectCode="PRJ1", systemCode="JIRA") == {
        "projectId": p["id"],
        "systemId": s["id"],
        "scope": "P",
        "revisionId": None,
        "revisionName": None,
        "registrationId": reg["id"],
        "available": True,
        "unavailableReason": None,
    }


def test_a_p_system_ignores_a_revision_name(api):
    s = publish_system(api, "JIRA", "P", needs_k())
    p = create_project(api, "PRJ1", "One")
    reg = register(api, s["id"], p["id"])
    body = ok_lookup(api, projectCode="PRJ1", systemCode="JIRA", revisionName="EVT1")
    assert (body["revisionId"], body["revisionName"], body["registrationId"]) == (
        None,
        None,
        reg["id"],
    )


def test_a_pr_system_finds_the_revision_by_its_normalized_name(api):
    s = publish_system(api, "DVFS", "PR", needs_k())
    p = create_project(api, "PRJ1", "One")
    rev = add_revision(api, p["id"], "EVT1")
    reg = register(api, s["id"], p["id"], rev["id"])

    body = ok_lookup(api, projectCode="PRJ1", systemCode="DVFS", revisionName=" evt 1 ")
    assert (body["revisionId"], body["revisionName"], body["registrationId"]) == (
        rev["id"],
        "EVT1",
        reg["id"],
    )


def test_a_deactivated_registration_is_still_found(api):
    s = publish_system(api, "JIRA", "P", needs_k())
    p = create_project(api, "PRJ1", "One")
    reg = register(api, s["id"], p["id"])
    r = api.post(f"{V1}/registrations/{reg['id']}/deactivate", headers=PM)
    assert r.status_code == 200, r.json()
    assert ok_lookup(api, projectCode="PRJ1", systemCode="JIRA")["registrationId"] == reg["id"]


def test_not_added_yet_is_available_with_no_registration(api):
    s = publish_system(api, "JIRA", "P", needs_k())
    p = create_project(api, "PRJ1", "One")
    body = ok_lookup(api, projectCode="PRJ1", systemCode="JIRA")
    assert (body["projectId"], body["systemId"], body["registrationId"], body["available"]) == (
        p["id"],
        s["id"],
        None,
        True,
    )


def test_an_unpublished_or_stopped_system_is_not_available(api, admin_conn):
    create_system(api, "DRAFTY", "P")
    publish_system(api, "OLD", "P", needs_k())
    create_project(api, "PRJ1", "One")
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE R_SYS_SYSTEM SET USE_YN = 'N' WHERE SYSTEM_CODE = 'OLD'")
    admin_conn.commit()

    drafty = ok_lookup(api, projectCode="PRJ1", systemCode="DRAFTY")
    old = ok_lookup(api, projectCode="PRJ1", systemCode="OLD")
    assert (drafty["available"], drafty["unavailableReason"]) == (False, "NOT_PUBLISHED")
    assert (old["available"], old["unavailableReason"]) == (False, "NOT_IN_USE")


def test_a_registered_system_is_found_even_when_it_stopped(api, admin_conn):
    s = publish_system(api, "OLD", "P", needs_k())
    p = create_project(api, "PRJ1", "One")
    reg = register(api, s["id"], p["id"])
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE R_SYS_SYSTEM SET USE_YN = 'N' WHERE SYSTEM_CODE = 'OLD'")
    admin_conn.commit()
    assert ok_lookup(api, projectCode="PRJ1", systemCode="OLD")["registrationId"] == reg["id"]


def test_a_missing_revision_is_reported_and_nothing_is_written(api, admin_conn):
    publish_system(api, "DVFS", "PR", needs_k())
    p = create_project(api, "PRJ1", "One")
    body = ok_lookup(api, projectCode="PRJ1", systemCode="DVFS", revisionName="evt9")
    assert (body["revisionId"], body["revisionName"], body["registrationId"]) == (
        None,
        "EVT9",
        None,
    )
    assert revisions_of(admin_conn, p["id"]) == []
    assert regs_of(admin_conn, p["id"]) == []


@pytest.mark.parametrize(
    "params,field",
    [
        ({"projectCode": "NOPE", "systemCode": "JIRA"}, "projectCode"),
        ({"projectCode": "PRJ1", "systemCode": "NOPE"}, "systemCode"),
    ],
)
def test_an_unknown_project_or_system_is_not_found(api, params, field):
    publish_system(api, "JIRA", "P", needs_k())
    create_project(api, "PRJ1", "One")
    r = lookup(api, **params)
    assert r.status_code == 404
    assert r.json()["code"] == "NOT_FOUND"
    assert r.json()["fields"] == [{"field": field, "reason": "NOT_FOUND"}]


def test_the_project_code_is_the_current_one_only(api):
    publish_system(api, "JIRA", "P", needs_k())
    p = create_project(api, "PRJ1", "One")
    r = api.patch(f"{V1}/projects/{p['id']}/code", json={"code": "PRJ2"}, headers=PM)
    assert r.status_code == 200, r.json()
    assert lookup(api, projectCode="PRJ1", systemCode="JIRA").status_code == 404
    assert ok_lookup(api, projectCode="PRJ2", systemCode="JIRA")["projectId"] == p["id"]


def _twins(api):
    """Two products sharing a Project Code, each with the System (ADR-0044)."""
    s = publish_system(api, "JIRA", "P", needs_k())
    alpha = create_project(api, "TWIN", "Alpha", plmCode="PLM-A")
    beta = create_project(api, "TWIN", "Beta", plmCode="PLM-B")
    return s, alpha, beta, register(api, s["id"], alpha["id"]), register(api, s["id"], beta["id"])


@pytest.mark.parametrize(
    "key",
    [
        lambda p: {"projectId": p["id"]},
        lambda p: {"plmCode": "PLM-B"},
        lambda p: {"projectCode": "TWIN", "projectName": "Beta"},
        lambda p: {"projectCode": "TWIN", "projectName": "  bETA "},
        lambda p: {"projectCode": " twin ", "projectName": "Beta"},
    ],
)
def test_a_project_sharing_its_code_is_found_by_any_one_key(api, key):
    _, _, beta, _, beta_reg = _twins(api)
    body = ok_lookup(api, systemCode="JIRA", **key(beta))
    assert (body["projectId"], body["registrationId"]) == (beta["id"], beta_reg["id"])


@pytest.mark.parametrize("code", ["TWIN", "twin "])
def test_a_shared_code_alone_is_ambiguous(api, code):
    _twins(api)
    r = lookup(api, projectCode=code, systemCode="JIRA")
    assert r.status_code == 409
    assert r.json()["code"] == "RULE_VIOLATION"
    assert r.json()["fields"] == [{"field": "projectCode", "reason": "AMBIGUOUS"}]


def test_a_shared_plm_code_is_ambiguous(api):
    """Projects may share a PLM code (ADR-0048)."""
    _, alpha, _, alpha_reg, _ = _twins(api)
    create_project(api, "OTHER", "Gamma", plmCode="PLM-B")
    r = lookup(api, plmCode="PLM-B", systemCode="JIRA")
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "plmCode", "reason": "AMBIGUOUS"}]
    body = ok_lookup(api, plmCode="PLM-A", systemCode="JIRA")
    assert (body["projectId"], body["registrationId"]) == (alpha["id"], alpha_reg["id"])


@pytest.mark.parametrize(
    "params",
    [
        {"projectId": 1, "plmCode": "PLM-A"},
        {"plmCode": "PLM-A", "projectCode": "TWIN"},
        {"projectName": "Alpha"},
        {"projectId": 1, "projectName": "Alpha"},
    ],
)
def test_exactly_one_project_key(api, params):
    _twins(api)
    r = lookup(api, systemCode="JIRA", **params)
    assert r.status_code == 400
    assert r.json()["fields"] == [{"field": "project", "reason": "ONE_KEY_REQUIRED"}]


def test_a_project_id_that_is_not_a_number_is_400(api):
    _twins(api)
    r = lookup(api, projectId="abc", systemCode="JIRA")
    assert r.status_code == 400
    assert [f["field"] for f in r.json()["fields"]] == ["projectId"]


def test_an_empty_nickname_counts_as_not_given(api):
    """`projectName=` alone does not pick a Project: the shared code stays ambiguous."""
    _twins(api)
    r = lookup(api, projectCode="TWIN", projectName="", systemCode="JIRA")
    assert r.status_code == 409
    assert r.json()["fields"] == [{"field": "projectCode", "reason": "AMBIGUOUS"}]


@pytest.mark.parametrize(
    "params,field",
    [
        ({"projectId": 999999}, "projectId"),
        ({"plmCode": "NOPE"}, "plmCode"),
        ({"projectCode": "TWIN", "projectName": "Gamma"}, "projectCode"),
    ],
)
def test_an_unknown_project_key_is_not_found(api, params, field):
    _twins(api)
    r = lookup(api, systemCode="JIRA", **params)
    assert r.status_code == 404
    assert r.json()["fields"] == [{"field": field, "reason": "NOT_FOUND"}]


@pytest.mark.parametrize("extra", [{}, {"revisionName": "  "}])
def test_a_pr_system_needs_a_revision_name(api, extra):
    publish_system(api, "DVFS", "PR", needs_k())
    create_project(api, "PRJ1", "One")
    r = lookup(api, projectCode="PRJ1", systemCode="DVFS", **extra)
    assert r.status_code == 400
    assert r.json()["fields"] == [{"field": "revisionName", "reason": "REQUIRED"}]


@pytest.mark.parametrize("params", [{"systemCode": "JIRA"}, {"projectCode": "PRJ1"}])
def test_both_codes_are_required(api, params):
    r = lookup(api, **params)
    assert r.status_code == 400
    assert r.json()["code"] == "VALIDATION_FAILED"


def test_the_lookup_needs_a_user(api):
    r = api.get(LOOKUP, params={"projectCode": "PRJ1", "systemCode": "JIRA"})
    assert r.status_code == 401


# --- preview before the Revision exists ------------------------------------------------------


@pytest.fixture
def rev_bound(api) -> dict:
    """A PR System whose default and options bind :revision."""
    default_q = create_query(api, "DEFAULT", "SELECT 'D-' || :revision VALUE FROM DUAL")
    option_q = create_query(api, "OPTION", "SELECT 'O-' || :revision VALUE, 'o' LABEL FROM DUAL")
    default = [
        {"key": "default_source", "values": ["QUERY"]},
        {"key": "default_query_id", "values": [str(default_q)]},
    ]
    s = publish_system(
        api,
        "REVB",
        "PR",
        section("common", text_input("tag", attrs=default), query_button("pick", option_q)),
    )
    p = create_project(api, "PRJ1", "One")
    return {"system": s, "project": p}


def test_the_new_form_previews_a_revision_by_name(api, admin_conn, rev_bound):
    s, p = rev_bound["system"], rev_bound["project"]
    r = api.get(
        f"{V1}/systems/{s['id']}/new-form",
        params={"projectId": p["id"], "revisionName": "evt 2"},
        headers=PM,
    )
    assert r.status_code == 200, r.json()
    values = {v["inputKey"]: v["values"] for v in r.json()["values"]}
    assert values["tag"] == ["D-EVT2"]
    assert revisions_of(admin_conn, p["id"]) == []


def test_runtime_options_take_a_revision_name(api, rev_bound):
    s, p = rev_bound["system"], rev_bound["project"]
    body = {
        "systemId": s["id"],
        "versionId": s["latestVersionId"],
        "projectId": p["id"],
        "revisionName": "EVT2",
        "inputKey": "pick",
    }
    r = api.post(f"{V1}/runtime/options", json=body, headers=PM)
    assert r.status_code == 200, r.json()
    assert r.json()["options"] == [{"value": "O-EVT2", "label": "o"}]


def test_a_revision_id_and_name_together_are_refused(api, rev_bound):
    s, p = rev_bound["system"], rev_bound["project"]
    rev = add_revision(api, p["id"], "EVT1")
    r = api.get(
        f"{V1}/systems/{s['id']}/new-form",
        params={"projectId": p["id"], "revisionId": rev["id"], "revisionName": "EVT2"},
        headers=PM,
    )
    assert r.status_code == 400
    body = {
        "systemId": s["id"],
        "versionId": s["latestVersionId"],
        "projectId": p["id"],
        "revisionId": rev["id"],
        "revisionName": "EVT2",
        "inputKey": "pick",
    }
    assert api.post(f"{V1}/runtime/options", json=body, headers=PM).status_code == 400


def test_a_p_system_refuses_a_revision_name_in_the_new_form(api):
    s = publish_system(api, "JIRA", "P", needs_k())
    p = create_project(api, "PRJ1", "One")
    r = api.get(
        f"{V1}/systems/{s['id']}/new-form",
        params={"projectId": p["id"], "revisionName": "EVT2"},
        headers=PM,
    )
    assert r.status_code == 400


# --- POST /embed/registrations ---------------------------------------------------------------


@pytest.fixture
def soc(api) -> dict:
    """PRJ1 (SOC) with no Revision, a PR Default System DFLT and a PR System TGT."""
    dflt = publish_system(api, "DFLT", "PR", needs_k())
    set_ptypes(api, dflt["id"], "SOC")
    tgt = publish_system(api, "TGT", "PR", needs_k())
    return {"dflt": dflt, "tgt": tgt, "p": create_project(api, "PRJ1", "One", plmName="One")}


def test_saving_adds_the_revision_its_default_systems_and_the_target(api, admin_conn, soc):
    r = embed(api, soc["tgt"]["id"], soc["p"]["id"], "evt 2", change("k", "kv"))
    assert r.status_code == 201, r.json()
    body = r.json()
    assert (body["status"], body["missingCount"]) == ("IN_PROGRESS", 0)

    assert revisions_of(admin_conn, soc["p"]["id"]) == ["EVT2"]
    assert regs_of(admin_conn, soc["p"]["id"]) == [
        ("DFLT", "EVT2", "DEFAULT_SYS", "INCOMPLETE"),
        ("TGT", "EVT2", "MANUAL", "IN_PROGRESS"),
    ]
    assert cell(api, body["id"], "k") == ["kv"]


def test_a_default_target_keeps_one_registration_with_the_values(api, admin_conn, soc):
    r = embed(api, soc["dflt"]["id"], soc["p"]["id"], "EVT2", change("k", "kv"))
    assert r.status_code == 201, r.json()
    body = r.json()
    assert body["status"] == "IN_PROGRESS"

    assert regs_of(admin_conn, soc["p"]["id"]) == [("DFLT", "EVT2", "DEFAULT_SYS", "IN_PROGRESS")]
    assert cell(api, body["id"], "k") == ["kv"]
    # Completed by this save: the one input-complete mail for it.
    assert [m[1] for m in outbox(admin_conn)] == ["[Registered] PRJ1 (One)/EVT2 · DFLT name"]


def test_a_default_target_complete_by_its_defaults_mails_once_and_syncs_the_last_values(
    api, admin_conn
):
    sections = section("common", static_default("spec", "S0", required=True), text_input("memo"))
    dflt = publish_system(api, "DFLT", "PR", sections)
    set_ptypes(api, dflt["id"], "SOC")
    assert put_sync(api, dflt["id"], [(MERGE, None)]).status_code == 200
    p = create_project(api, "PRJ1", "One", plmName="One")

    r = embed(api, dflt["id"], p["id"], "EVT2", change("spec", "S1"))
    assert r.status_code == 201, r.json()
    reg_id = r.json()["id"]

    assert regs_of(admin_conn, p["id"]) == [("DFLT", "EVT2", "DEFAULT_SYS", "IN_PROGRESS")]
    assert cell(api, reg_id, "spec") == ["S1"]
    assert len(outbox(admin_conn)) == 1  # the bundled mail of the auto-registration only
    assert state(admin_conn, reg_id)["event"] == "REGISTERED"
    # The request already carries the saved values: saving them again raises nothing, and its
    # fingerprint is the one S1 makes again after a detour through S2 (not S0's).
    before, fp = seq(admin_conn, reg_id), state(admin_conn, reg_id)["fp"]

    def put(value: str):
        body = {"changes": [change("spec", value)]}
        r = api.patch(f"{V1}/registrations/{reg_id}/values", json=body, headers=PM)
        assert r.status_code == 200, r.json()

    put("S1")
    assert seq(admin_conn, reg_id) == before
    put("S2")
    assert state(admin_conn, reg_id)["fp"] != fp
    put("S1")
    assert state(admin_conn, reg_id)["fp"] == fp


def test_a_refused_save_leaves_nothing_behind(api, admin_conn):
    strict = section(
        "common",
        text_input("k", required=True, attrs=[{"key": "regex", "values": ["^[A-Z]+$"]}]),
    )
    dflt = publish_system(api, "DFLT", "PR", section("common", static_default("x", "v")))
    set_ptypes(api, dflt["id"], "SOC")
    tgt = publish_system(api, "TGT", "PR", strict)
    p = create_project(api, "PRJ1", "One", plmName="One")

    r = embed(api, tgt["id"], p["id"], "EVT2", change("k", "lower"))
    assert r.status_code == 400, r.json()
    assert revisions_of(admin_conn, p["id"]) == []
    assert regs_of(admin_conn, p["id"]) == []
    assert outbox(admin_conn) == []


def test_a_refused_save_into_a_default_target_leaves_nothing_behind(api, admin_conn):
    strict = section(
        "common",
        text_input("k", required=True, attrs=[{"key": "regex", "values": ["^[A-Z]+$"]}]),
    )
    dflt = publish_system(api, "DFLT", "PR", strict)
    set_ptypes(api, dflt["id"], "SOC")
    other = publish_system(api, "OTHER", "PR", section("common", static_default("x", "v")))
    set_ptypes(api, other["id"], "SOC")  # complete by its default: a bundled mail row
    p = create_project(api, "PRJ1", "One", plmName="One")

    r = embed(api, dflt["id"], p["id"], "EVT2", change("k", "lower"))
    assert r.status_code == 400, r.json()
    assert revisions_of(admin_conn, p["id"]) == []
    assert regs_of(admin_conn, p["id"]) == []
    assert outbox(admin_conn) == []


def test_a_revision_committed_while_saving_is_reused(api, admin_conn, soc, monkeypatch):
    """The insert hits the unique key of a Revision another request committed in between."""
    from app.services import embed as embed_service

    real_insert = embed_service.revisions.insert

    def race(conn, project_id, name, user_id):
        with admin_conn.cursor() as cur:
            cur.execute(
                "INSERT INTO R_PROJECT_REVISION (PROJECT_ID, REVISION_NAME, SORT_ORDER,"
                " CREATED_BY, UPDATED_BY) VALUES (:p, :n, 1, 'pm02', 'pm02')",
                p=project_id,
                n=name,
            )
        admin_conn.commit()
        return real_insert(conn, project_id, name, user_id)

    monkeypatch.setattr(embed_service.revisions, "insert", race)
    r = embed(api, soc["tgt"]["id"], soc["p"]["id"], "EVT2", change("k", "kv"))
    assert r.status_code == 201, r.json()
    assert revisions_of(admin_conn, soc["p"]["id"]) == ["EVT2"]
    # Not added by this request: its Default Systems are the adder's to register.
    assert regs_of(admin_conn, soc["p"]["id"]) == [("TGT", "EVT2", "MANUAL", "IN_PROGRESS")]


def test_a_revision_added_meanwhile_is_reused(api, admin_conn, soc):
    add_revision(api, soc["p"]["id"], "EVT2")  # someone else, after the popup opened
    r = embed(api, soc["tgt"]["id"], soc["p"]["id"], "evt2", change("k", "kv"))
    assert r.status_code == 201, r.json()
    assert revisions_of(admin_conn, soc["p"]["id"]) == ["EVT2"]
    assert regs_of(admin_conn, soc["p"]["id"]) == [
        ("DFLT", "EVT2", "DEFAULT_SYS", "INCOMPLETE"),
        ("TGT", "EVT2", "MANUAL", "IN_PROGRESS"),
    ]


def test_a_target_committed_while_saving_is_a_conflict_with_its_registration(
    api, admin_conn, soc, monkeypatch
):
    """The Registration insert hits the unique key of one another request committed in between."""
    from tests.db.test_registrations_api import _race_registration_insert

    add_revision(api, soc["p"]["id"], "EVT2")
    before = regs_of(admin_conn, soc["p"]["id"])
    theirs = _race_registration_insert(monkeypatch, admin_conn)
    r = embed(api, soc["tgt"]["id"], soc["p"]["id"], "EVT2", change("k", "kv"))
    assert r.status_code == 409, r.json()
    assert r.json()["code"] == "RULE_VIOLATION"
    assert r.json()["fields"] == [
        {"field": "systemId", "reason": "ALREADY_ADDED", "detail": str(theirs[0])}
    ]
    assert regs_of(admin_conn, soc["p"]["id"]) == before + [("TGT", "EVT2", "MANUAL", "INCOMPLETE")]
    assert cell(api, theirs[0], "k") is None


def test_a_revision_name_over_50_bytes_is_400_and_writes_nothing(api, admin_conn, soc):
    r = embed(api, soc["tgt"]["id"], soc["p"]["id"], "가" * 17, change("k", "kv"))  # 51 bytes
    assert r.status_code == 400, r.json()
    assert r.json()["code"] == "VALIDATION_FAILED"
    assert r.json()["fields"] == [{"field": "revisionName", "reason": "TOO_LONG"}]
    assert revisions_of(admin_conn, soc["p"]["id"]) == []
    assert regs_of(admin_conn, soc["p"]["id"]) == []


def test_a_target_added_meanwhile_is_a_conflict_with_its_registration(api, admin_conn, soc):
    rev = add_revision(api, soc["p"]["id"], "EVT2")
    reg = register(api, soc["tgt"]["id"], soc["p"]["id"], rev["id"])
    r = embed(api, soc["tgt"]["id"], soc["p"]["id"], "EVT2", change("k", "kv"))
    assert r.status_code == 409
    assert r.json()["code"] == "RULE_VIOLATION"
    assert r.json()["fields"] == [
        {"field": "systemId", "reason": "ALREADY_ADDED", "detail": str(reg["id"])}
    ]
    assert cell(api, reg["id"], "k") is None


def test_a_default_target_added_meanwhile_is_a_conflict(api, soc):
    add_revision(api, soc["p"]["id"], "EVT2")  # registers DFLT
    r = embed(api, soc["dflt"]["id"], soc["p"]["id"], "EVT2", change("k", "kv"))
    assert r.status_code == 409


def test_an_unavailable_target_adds_no_revision(api, admin_conn, soc):
    drafty = create_system(api, "DRAFTY", "PR")
    r = embed(api, drafty["id"], soc["p"]["id"], "EVT2")
    assert r.status_code == 409
    assert revisions_of(admin_conn, soc["p"]["id"]) == []


@pytest.mark.parametrize("revision_name", [None, "  "])
def test_the_embed_save_needs_a_revision_name(api, admin_conn, soc, revision_name):
    r = embed(api, soc["tgt"]["id"], soc["p"]["id"], revision_name)
    assert r.status_code == 400
    assert revisions_of(admin_conn, soc["p"]["id"]) == []


def test_the_embed_save_is_for_pr_systems_only(api, admin_conn):
    s = publish_system(api, "JIRA", "P", needs_k())
    p = create_project(api, "PRJ1", "One")
    r = embed(api, s["id"], p["id"], "EVT2")
    assert r.status_code == 400
    assert revisions_of(admin_conn, p["id"]) == []
    assert regs_of(admin_conn, p["id"]) == []


def test_the_embed_save_needs_a_user(api, soc):
    r = api.post(
        EMBED,
        json={"systemId": soc["tgt"]["id"], "projectId": soc["p"]["id"], "revisionName": "EVT2"},
    )
    assert r.status_code == 401


def test_admin_and_pm_alike(api, admin_conn, soc):
    r = api.post(
        EMBED,
        json={"systemId": soc["tgt"]["id"], "projectId": soc["p"]["id"], "revisionName": "EVT3"},
        headers=ADMIN,
    )
    assert r.status_code == 201, r.json()
