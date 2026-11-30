"""Registration: create, form, value save, Items, support period (P4)."""

from datetime import date

import pytest

from app import clock
from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    create_query,
    events,
    publish_system,
    register,
    section,
    text_input,
)

REG = "/api/v1/registrations"


@pytest.fixture(autouse=True)
def _real_clock():
    yield
    clock.set_fixed(None)


def dropdown(key, options, *, default=None, required=False):
    attrs = [{"key": "option_source", "values": ["STATIC"]}]
    if default:
        attrs += [
            {"key": "default_source", "values": ["STATIC"]},
            {"key": "default_value", "values": [default]},
        ]
    return {
        "inputKey": key,
        "type": "DROPDOWN",
        "label": key,
        "required": required,
        "attrs": attrs,
        "options": [{"value": o, "label": o} for o in options],
    }


@pytest.fixture
def project(api):
    p = create_project(api, "PRJ7", "Seven", praDate="2026-12-31")
    rev = add_revision(api, p["id"], "EVT1")
    return {"id": p["id"], "rev": rev["id"]}


@pytest.fixture
def pr_system(api):
    """PR System: two required Text inputs and an optional one."""
    return publish_system(
        api,
        "BUSCFG",
        "PR",
        section(
            "common",
            text_input(
                "jira_key", required=True, attrs=[{"key": "regex", "values": ["^[A-Z]+-[A-Z]$"]}]
            ),
            text_input("spec_path", required=True),
            text_input("memo"),
        ),
    )


def _values(api, reg_id, changes, **extra):
    return api.patch(f"{REG}/{reg_id}/values", json={"changes": changes, **extra}, headers=PM)


def _form(api, reg_id):
    return api.get(f"{REG}/{reg_id}/form", headers=PM).json()


def _cell(form, key, item=None):
    return next((v for v in form["values"] if v["inputKey"] == key and v["item"] == item), None)


# --- create ----------------------------------------------------------------------------------


def test_two_missing_required_inputs_make_it_incomplete_with_the_events(
    api, admin_conn, project, pr_system
):
    r = register(api, pr_system["id"], project["id"], project["rev"])
    assert (r["status"], r["missingCount"], r["warnings"]) == ("INCOMPLETE", 2, [])
    assert events(admin_conn, r["id"]) == [
        ("CREATE", None, "MANUAL", "CREATE"),
        ("STATUS", None, "INCOMPLETE", "CREATE"),
    ]


def test_initial_values_can_come_with_the_create(api, project, pr_system):
    r = register(
        api,
        pr_system["id"],
        project["id"],
        project["rev"],
        changes=[
            {"inputKey": "jira_key", "item": None, "values": ["DVFS-A"]},
            {"inputKey": "spec_path", "item": None, "values": ["/spec"]},
        ],
    )
    assert (r["status"], r["missingCount"]) == ("IN_PROGRESS", 0)
    assert _cell(_form(api, r["id"]), "jira_key") == {
        "inputKey": "jira_key",
        "item": None,
        "values": ["DVFS-A"],
        "source": "USER",
    }


def test_defaults_count_as_filled_so_it_starts_in_progress(api, project):
    s = publish_system(
        api, "DEF", "PR", section("common", dropdown("pd", ["M", "A"], default="M", required=True))
    )
    r = register(api, s["id"], project["id"], project["rev"])
    assert r["status"] == "IN_PROGRESS"
    assert _cell(_form(api, r["id"]), "pd")["source"] == "DEFAULT"


def test_query_default_is_bound_to_the_project(api, project):
    q = create_query(api, "DEFAULT", "SELECT :project_code || '/' || :revision VALUE FROM DUAL")
    s = publish_system(
        api,
        "QDEF",
        "PR",
        section(
            "common",
            text_input(
                "path",
                attrs=[
                    {"key": "default_source", "values": ["QUERY"]},
                    {"key": "default_query_id", "values": [str(q)]},
                ],
            ),
        ),
    )
    r = register(api, s["id"], project["id"], project["rev"])
    assert _cell(_form(api, r["id"]), "path")["values"] == ["PRJ7/EVT1"]


def test_query_default_waiting_for_an_input_is_filled_once_that_input_is_saved(api, project):
    q = create_query(api, "DEFAULT", "SELECT :in_jira_key || '-out' VALUE FROM DUAL")
    s = publish_system(
        api,
        "DEFER",
        "PR",
        section(
            "common",
            text_input("jira_key"),
            text_input(
                "out",
                attrs=[
                    {"key": "default_source", "values": ["QUERY"]},
                    {"key": "default_query_id", "values": [str(q)]},
                ],
            ),
        ),
    )
    r = register(api, s["id"], project["id"], project["rev"])
    assert _cell(_form(api, r["id"]), "out") is None
    _values(api, r["id"], [{"inputKey": "jira_key", "item": None, "values": ["J1"]}])
    assert _cell(_form(api, r["id"]), "out") == {
        "inputKey": "out",
        "item": None,
        "values": ["J1-out"],
        "source": "DEFAULT",
    }


def test_a_default_not_in_the_options_is_dropped_with_a_warning(api, project):
    # A static default outside the options (the Draft check does not compare them, P9zu).
    s = publish_system(
        api,
        "BADQ",
        "PR",
        section(
            "common",
            {
                "inputKey": "pd",
                "type": "DROPDOWN",
                "label": "pd",
                "attrs": [
                    {"key": "option_source", "values": ["STATIC"]},
                    {"key": "default_source", "values": ["STATIC"]},
                    {"key": "default_value", "values": ["X"]},
                ],
                "options": [{"value": "M", "label": "M"}],
            },
        ),
    )
    r = register(api, s["id"], project["id"], project["rev"])
    assert r["warnings"] == [{"inputKey": "pd", "item": None, "reason": "DEFAULT_NOT_IN_OPTIONS"}]
    assert _cell(_form(api, r["id"]), "pd") is None


@pytest.mark.parametrize(
    ("revision", "reason"),
    [("none", "REVISION_REQUIRED"), ("other", "REVISION_NOT_IN_PROJECT")],
)
def test_pr_system_needs_a_revision_of_the_project(api, project, pr_system, revision, reason):
    other = create_project(api, "OTHER", "Other")
    rid = None if revision == "none" else add_revision(api, other["id"], "EVT0")["id"]
    r = api.post(
        REG,
        headers=PM,
        json={"systemId": pr_system["id"], "projectId": project["id"], "revisionId": rid},
    )
    assert r.status_code == 400
    assert r.json()["fields"][0]["reason"] == reason


def test_p_system_takes_no_revision(api, project):
    s = publish_system(api, "PSYS", "P", section("common", text_input("a")))
    r = api.post(
        REG,
        headers=PM,
        json={"systemId": s["id"], "projectId": project["id"], "revisionId": project["rev"]},
    )
    assert (r.status_code, r.json()["message"]) == (400, "Check what you're adding")
    assert r.json()["fields"][0]["reason"] == "REVISION_NOT_ALLOWED"
    assert register(api, s["id"], project["id"])["status"] == "IN_PROGRESS"


def test_the_same_system_twice_is_409(api, project, pr_system):
    first = register(api, pr_system["id"], project["id"], project["rev"])
    r = api.post(
        REG,
        headers=PM,
        json={
            "systemId": pr_system["id"],
            "projectId": project["id"],
            "revisionId": project["rev"],
        },
    )
    assert (r.status_code, r.json()["message"]) == (409, "This System is already added")
    assert r.json()["fields"] == [
        {"field": "systemId", "reason": "ALREADY_ADDED", "detail": str(first["id"])}
    ]


def _registrations_of(conn, system_id: int, project_id: int) -> list[int]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT REG_ID FROM R_REGISTRATION WHERE SYSTEM_ID = :s AND PROJECT_ID = :p",
            s=system_id,
            p=project_id,
        )
        return [r[0] for r in cur.fetchall()]


def _race_registration_insert(monkeypatch, admin_conn) -> list[int]:
    """Another request commits the same Registration just before this one inserts it."""
    from app.services import registrations as service

    real_insert = service.repo.insert
    theirs: list[int] = []

    def race(conn, **kw):
        with admin_conn.cursor() as cur:
            new_id = cur.var(int)
            cur.execute(
                "INSERT INTO R_REGISTRATION (SYSTEM_ID, SYS_VERSION_ID, PROJECT_ID, REVISION_ID,"
                " ORIGIN, STATUS, CREATED_BY, UPDATED_BY)"
                " VALUES (:s, :v, :p, :r, 'MANUAL', 'INCOMPLETE', 'pm02', 'pm02')"
                " RETURNING REG_ID INTO :new_id",
                s=kw["system_id"],
                v=kw["version_id"],
                p=kw["project_id"],
                r=kw["revision_id"],
                new_id=new_id,
            )
            theirs.append(new_id.getvalue()[0])
        admin_conn.commit()
        return real_insert(conn, **kw)

    monkeypatch.setattr(service.repo, "insert", race)
    return theirs


@pytest.mark.parametrize("scope", ["PR", "P"])
def test_the_same_system_added_concurrently_is_409_with_one_registration(
    api, admin_conn, project, monkeypatch, scope
):
    s = publish_system(api, f"RACE_{scope}", scope, section("common", text_input("a")))
    rev = project["rev"] if scope == "PR" else None
    theirs = _race_registration_insert(monkeypatch, admin_conn)
    r = api.post(
        REG,
        headers=PM,
        json={"systemId": s["id"], "projectId": project["id"], "revisionId": rev},
    )
    assert r.status_code == 409, r.json()
    assert (r.json()["code"], r.json()["message"]) == (
        "RULE_VIOLATION",
        "This System is already added",
    )
    assert r.json()["fields"] == [
        {"field": "systemId", "reason": "ALREADY_ADDED", "detail": str(theirs[0])}
    ]
    assert _registrations_of(admin_conn, s["id"], project["id"]) == theirs


def test_unused_or_unpublished_systems_take_no_new_registrations(api, project, pr_system):
    api.patch(f"/api/v1/admin/systems/{pr_system['id']}", json={"use": False}, headers=ADMIN)
    r = api.post(
        REG,
        headers=PM,
        json={
            "systemId": pr_system["id"],
            "projectId": project["id"],
            "revisionId": project["rev"],
        },
    )
    assert (r.status_code, r.json()["message"]) == (
        409,
        "Retired Systems can't be added",
    )
    draft_only = api.post(
        "/api/v1/admin/systems",
        headers=ADMIN,
        json={"systemCode": "NEW", "systemName": "New", "scope": "PR", "systemGroup": "Core"},
    ).json()
    r = api.post(
        REG,
        headers=PM,
        json={
            "systemId": draft_only["id"],
            "projectId": project["id"],
            "revisionId": project["rev"],
        },
    )
    assert r.status_code == 409


# --- form ------------------------------------------------------------------------------------


def test_form_carries_the_definition_values_and_missing_reasons(api, project, pr_system):
    r = register(
        api,
        pr_system["id"],
        project["id"],
        project["rev"],
        changes=[{"inputKey": "jira_key", "item": None, "values": ["DVFS-A"]}],
    )
    form = _form(api, r["id"])
    reg = form["registration"]
    assert (reg["id"], reg["status"], reg["missingCount"], reg["versionNo"], reg["origin"]) == (
        r["id"],
        "INCOMPLETE",
        1,
        1,
        "MANUAL",
    )
    assert (reg["supportStart"], reg["supportEnd"], reg["supportEndDefault"]) == (
        None,
        None,
        "2026-12-31",
    )
    assert (reg["system"]["code"], reg["project"]["displayName"], reg["revision"]["name"]) == (
        "BUSCFG",
        "Seven",
        "EVT1",
    )
    inputs = form["sections"][0]["inputs"]
    assert [i["inputKey"] for i in inputs] == ["jira_key", "spec_path", "memo"]
    assert inputs[0]["attrs"] == [{"key": "regex", "values": ["^[A-Z]+-[A-Z]$"]}]
    assert form["missing"] == [
        {
            "sectionKey": "common",
            "inputKey": "spec_path",
            "item": None,
            "cause": "DIRECT",
            "detail": None,
        }
    ]
    assert form["predecessors"] == []


def test_form_lists_the_inputs_a_query_depends_on(api, project):
    q = create_query(api, "OPTION", "SELECT :in_jira_key VALUE, 'x' LABEL FROM DUAL")
    s = publish_system(
        api,
        "DEP",
        "PR",
        section(
            "common",
            text_input("jira_key"),
            {
                "inputKey": "mods",
                "type": "BUTTON",
                "label": "m",
                "attrs": [
                    {"key": "option_source", "values": ["QUERY"]},
                    {"key": "option_query_id", "values": [str(q)]},
                ],
            },
        ),
    )
    r = register(api, s["id"], project["id"], project["rev"])
    inputs = _form(api, r["id"])["sections"][0]["inputs"]
    assert [(i["inputKey"], i["dependsOn"]) for i in inputs] == [
        ("jira_key", []),
        ("mods", ["jira_key"]),
    ]


def test_new_form_previews_defaults_before_anything_is_saved(api, project):
    s = publish_system(
        api,
        "NEWF",
        "PR",
        section("common", dropdown("pd", ["M", "A"], default="M"), text_input("a", required=True)),
    )
    r = api.get(
        f"/api/v1/systems/{s['id']}/new-form",
        params={"projectId": project["id"], "revisionId": project["rev"]},
        headers=PM,
    )
    assert r.status_code == 200
    form = r.json()
    assert form["registration"] is None
    assert form["values"] == [
        {"inputKey": "pd", "item": None, "values": ["M"], "source": "DEFAULT"}
    ]
    assert [m["inputKey"] for m in form["missing"]] == ["a"]
    with api.app.state.pool.acquire() as conn, conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_REGISTRATION")
        assert cur.fetchone()[0] == 0


# --- save values -----------------------------------------------------------------------------


def test_saving_the_missing_values_makes_it_in_progress_and_is_recorded(
    api, admin_conn, project, pr_system
):
    r = register(api, pr_system["id"], project["id"], project["rev"])
    s = _values(
        api,
        r["id"],
        [
            {"inputKey": "jira_key", "item": None, "values": ["DVFS-A"]},
            {"inputKey": "spec_path", "item": None, "values": ["/s"]},
        ],
    )
    assert s.status_code == 200
    assert s.json() == {
        "status": "IN_PROGRESS",
        "missingCount": 0,
        "invalidated": [],
        "linkedUpdated": 0,
        "warnings": [],
    }
    assert events(admin_conn, r["id"])[-1] == (
        "STATUS",
        "INCOMPLETE",
        "IN_PROGRESS",
        "INPUT_CHANGE",
    )
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT OLD_VALUE, NEW_VALUE, VALUE_SOURCE, CHANGED_BY FROM R_REG_VALUE_HIST"
            " WHERE REG_ID = :r ORDER BY HIST_ID",
            r=r["id"],
        )
        assert cur.fetchall() == [(None, "DVFS-A", "USER", "pm01"), (None, "/s", "USER", "pm01")]


def test_clearing_a_required_value_makes_it_incomplete_again(api, project, pr_system):
    r = register(
        api,
        pr_system["id"],
        project["id"],
        project["rev"],
        changes=[
            {"inputKey": "jira_key", "item": None, "values": ["DVFS-A"]},
            {"inputKey": "spec_path", "item": None, "values": ["/s"]},
        ],
    )
    s = _values(api, r["id"], [{"inputKey": "spec_path", "item": None, "values": []}])
    assert (s.json()["status"], s.json()["missingCount"]) == ("INCOMPLETE", 1)
    assert _cell(_form(api, r["id"]), "spec_path") is None


def test_two_people_saving_different_cells_keep_both_values(api, project, pr_system):
    r = register(api, pr_system["id"], project["id"], project["rev"])
    _values(api, r["id"], [{"inputKey": "jira_key", "item": None, "values": ["DVFS-A"]}])
    api.patch(
        f"{REG}/{r['id']}/values",
        headers=ADMIN,
        json={"changes": [{"inputKey": "spec_path", "item": None, "values": ["/s"]}]},
    )
    form = _form(api, r["id"])
    assert (_cell(form, "jira_key")["values"], _cell(form, "spec_path")["values"]) == (
        ["DVFS-A"],
        ["/s"],
    )


def test_format_errors_are_400_per_cell_and_nothing_is_saved(api, project, pr_system):
    r = register(api, pr_system["id"], project["id"], project["rev"])
    s = _values(
        api,
        r["id"],
        [
            {"inputKey": "memo", "item": None, "values": ["ok"]},
            {"inputKey": "jira_key", "item": None, "values": ["lower"]},
            {"inputKey": "spec_path", "item": None, "values": ["가" * 1400]},
            {"inputKey": "nope", "item": None, "values": ["x"]},
        ],
    )
    assert s.status_code == 400
    assert s.json()["fields"] == [
        {"inputKey": "jira_key", "item": None, "reason": "REGEX_MISMATCH"},
        {"inputKey": "spec_path", "item": None, "reason": "TOO_LONG"},
        {"inputKey": "nope", "item": None, "reason": "UNKNOWN_INPUT"},
    ]
    assert _cell(_form(api, r["id"]), "memo") is None


def test_static_options_are_checked(api, project):
    s = publish_system(api, "OPT", "PR", section("common", dropdown("pd", ["M"])))
    r = register(api, s["id"], project["id"], project["rev"])
    s2 = _values(api, r["id"], [{"inputKey": "pd", "item": None, "values": ["X"]}])
    assert s2.json()["fields"] == [{"inputKey": "pd", "item": None, "reason": "NOT_IN_OPTIONS"}]


def multi_button(key, options, *, default=None):
    attrs = [
        {"key": "option_source", "values": ["STATIC"]},
        {"key": "multi_yn", "values": ["Y"]},
    ]
    if default:
        attrs += [
            {"key": "default_source", "values": ["STATIC"]},
            {"key": "default_value", "values": default},
        ]
    return {
        "inputKey": key,
        "type": "BUTTON",
        "label": key,
        "attrs": attrs,
        "options": [{"value": o, "label": o} for o in options],
    }


def test_a_static_multi_button_saves_in_the_option_order(api, project):
    s = publish_system(api, "ORD", "PR", section("common", multi_button("mods", ["A", "B", "C"])))
    r = register(api, s["id"], project["id"], project["rev"])
    for source in ("USER", "COPY"):
        saved = _values(
            api,
            r["id"],
            [{"inputKey": "mods", "item": None, "values": ["C", "A", "B"], "source": source}],
        )
        assert saved.status_code == 200, saved.json()
        assert _cell(_form(api, r["id"]), "mods")["values"] == ["A", "B", "C"]
        _values(api, r["id"], [{"inputKey": "mods", "item": None, "values": []}])


def test_a_static_default_fills_in_the_option_order(api, project):
    button = multi_button("mods", ["A", "B", "C"], default=["C", "A"])
    s = publish_system(api, "ORDD", "PR", section("common", button))
    r = register(api, s["id"], project["id"], project["rev"])
    assert _cell(_form(api, r["id"]), "mods")["values"] == ["A", "C"]


def test_a_query_multi_button_keeps_the_chosen_order(api, project):
    q = create_query(
        api, "OPTION", "SELECT CHR(64 + LEVEL) VALUE, 'x' LABEL FROM DUAL CONNECT BY LEVEL <= 3"
    )
    button = {
        "inputKey": "mods",
        "type": "BUTTON",
        "label": "mods",
        "attrs": [
            {"key": "option_source", "values": ["QUERY"]},
            {"key": "option_query_id", "values": [str(q)]},
            {"key": "multi_yn", "values": ["Y"]},
        ],
    }
    s = publish_system(api, "ORDQ", "PR", section("common", button))
    r = register(api, s["id"], project["id"], project["rev"])
    saved = _values(api, r["id"], [{"inputKey": "mods", "item": None, "values": ["C", "A"]}])
    assert saved.status_code == 200, saved.json()
    assert _cell(_form(api, r["id"]), "mods")["values"] == ["C", "A"]


def test_copy_is_the_only_other_source_accepted(api, project, pr_system):
    r = register(api, pr_system["id"], project["id"], project["rev"])
    ok = _values(
        api, r["id"], [{"inputKey": "memo", "item": None, "values": ["c"], "source": "COPY"}]
    )
    assert ok.status_code == 200
    assert _cell(_form(api, r["id"]), "memo")["source"] == "COPY"
    bad = _values(
        api, r["id"], [{"inputKey": "memo", "item": None, "values": ["d"], "source": "DEFAULT"}]
    )
    assert bad.status_code == 400


# --- Items -----------------------------------------------------------------------------------


@pytest.fixture
def ud_system(api):
    """Only a User Defined Section has Inputs; the common Section is empty."""
    return publish_system(
        api,
        "UDSYS",
        "PR",
        section("common"),
        section("items", text_input("spec", required=True), subcat="USER_DEFINED"),
    )


def test_form_leaves_out_sections_without_inputs(api, project, ud_system):
    r = register(api, ud_system["id"], project["id"], project["rev"])
    assert [s["sectionKey"] for s in _form(api, r["id"])["sections"]] == ["items"]


def test_min_items_counts_as_missing_until_an_item_is_added(api, admin_conn, project, ud_system):
    r = register(api, ud_system["id"], project["id"], project["rev"])
    assert r["missingCount"] == 1
    assert _form(api, r["id"])["missing"] == [
        {
            "sectionKey": "items",
            "inputKey": None,
            "item": None,
            "cause": "DIRECT",
            "detail": "MIN_ITEMS",
        }
    ]
    s = _values(
        api,
        r["id"],
        [{"inputKey": "spec", "item": "CPU", "values": ["/cpu"]}],
        itemsAdded=[{"sectionKey": "items", "name": "CPU"}],
    )
    assert (s.json()["status"], s.json()["missingCount"]) == ("IN_PROGRESS", 0)
    assert events(admin_conn, r["id"])[-2:] == [
        ("ITEM", None, "CPU", "ITEM_CHANGE"),
        ("STATUS", "INCOMPLETE", "IN_PROGRESS", "ITEM_CHANGE"),
    ]


def test_removed_item_comes_back_with_its_values(api, admin_conn, project, ud_system):
    r = register(api, ud_system["id"], project["id"], project["rev"])
    _values(
        api,
        r["id"],
        [{"inputKey": "spec", "item": "CPU", "values": ["/cpu"]}],
        itemsAdded=[{"sectionKey": "items", "name": "CPU"}],
    )
    s = _values(api, r["id"], [], itemsRemoved=[{"sectionKey": "items", "name": "CPU"}])
    assert s.json()["missingCount"] == 1
    form = _form(api, r["id"])
    assert form["items"] == [] and _cell(form, "spec", "CPU") is None
    _values(api, r["id"], [], itemsAdded=[{"sectionKey": "items", "name": "CPU"}])
    form = _form(api, r["id"])
    assert form["items"] == [{"sectionKey": "items", "name": "CPU", "inSourceList": True}]
    assert _cell(form, "spec", "CPU")["values"] == ["/cpu"]
    assert ("ITEM", "CPU", None, "ITEM_CHANGE") in events(admin_conn, r["id"])


def test_values_need_an_active_item_and_items_a_sub_category_section(
    api, project, ud_system, pr_system
):
    r = register(api, ud_system["id"], project["id"], project["rev"])
    s = _values(api, r["id"], [{"inputKey": "spec", "item": "GPU", "values": ["x"]}])
    assert s.json()["fields"] == [{"inputKey": "spec", "item": "GPU", "reason": "UNKNOWN_ITEM"}]
    r2 = register(api, pr_system["id"], project["id"], project["rev"])
    s = _values(api, r2["id"], [], itemsAdded=[{"sectionKey": "common", "name": "X"}])
    assert s.status_code == 400


def test_new_item_cells_get_their_defaults(api, project):
    s = publish_system(
        api,
        "UDDEF",
        "PR",
        section("common"),
        section("items", dropdown("mode", ["a", "b"], default="b"), subcat="USER_DEFINED"),
    )
    r = register(api, s["id"], project["id"], project["rev"])
    _values(api, r["id"], [], itemsAdded=[{"sectionKey": "items", "name": "X1"}])
    assert _cell(_form(api, r["id"]), "mode", "X1") == {
        "inputKey": "mode",
        "item": "X1",
        "values": ["b"],
        "source": "DEFAULT",
    }


# --- support period --------------------------------------------------------------------------


def test_support_period_start_must_not_be_after_end(api, project, pr_system):
    r = register(api, pr_system["id"], project["id"], project["rev"])
    s = api.patch(
        f"{REG}/{r['id']}",
        headers=PM,
        json={"supportStart": "2026-12-01", "supportEnd": "2026-11-01"},
    )
    assert s.status_code == 400


def test_an_end_date_in_the_past_makes_it_done_even_when_incomplete(
    api, admin_conn, project, pr_system
):
    clock.set_fixed(date(2026, 10, 10))
    r = register(api, pr_system["id"], project["id"], project["rev"])
    s = api.patch(f"{REG}/{r['id']}", headers=PM, json={"supportEnd": "2026-10-01"})
    assert s.status_code == 200
    assert (s.json()["status"], s.json()["missingCount"]) == ("DONE", 2)
    assert events(admin_conn, r["id"])[-2:] == [
        ("SUPPORT_PERIOD", "~", "~2026-10-01", "SUPPORT_PERIOD"),
        ("STATUS", "INCOMPLETE", "DONE", "SUPPORT_PERIOD"),
    ]
    form = _form(api, r["id"])["registration"]
    assert (form["supportEnd"], form["supportEndDefault"]) == ("2026-10-01", "2026-12-31")
