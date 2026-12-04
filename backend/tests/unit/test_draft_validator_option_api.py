"""Draft checks for option API Dropdowns and Buttons (spec.md → 옵션 API, P9zzh)."""

from dataclasses import replace

from app.engine.draft_validator import AttrSpec, check_draft
from tests.unit.test_draft_validator import CODES, CTX, SPECS, block, common, d, fails, text

API_SPECS = {
    t: {**SPECS[t], "option_api_key": AttrSpec("TEXT", False, False)}
    for t in ("DROPDOWN", "BUTTON")
}
API_CTX = replace(
    CTX,
    attr_specs={**SPECS, **API_SPECS},
    codes={**CODES, "OPTION_SOURCE": {"STATIC", "QUERY", "API"}},
    option_apis={
        "jira_instances": {},
        "jira_projects": {"jira": (True, "JIRA")},
        "jira_issue_types": {"jira": (True, "JIRA"), "project_key": (True, "TEXT")},
    },
    jira_keys=frozenset({"JIRA_A", "JIRA_B"}),
)


def api_input(key, api, *params, type="DROPDOWN", extra=()):
    attrs = [
        {"key": "option_source", "values": ["API"]},
        {"key": "option_api_key", "values": [api]},
        *[{"key": f"option_api_param.{n}", "values": [v]} for n, v in params],
        *extra,
    ]
    return {"inputKey": key, "type": type, "label": key, "attrs": attrs}


def jira_list(key="jira"):
    return api_input(key, "jira_instances")


def projects(key="proj", jira="{{in.jira}}"):
    return api_input(key, "jira_projects", ("jira", jira))


def issue_types(key="types", jira="{{in.jira}}", project="{{in.proj}}"):
    return api_input(
        key,
        "jira_issue_types",
        ("jira", jira),
        ("project_key", project),
        type="BUTTON",
        extra=[{"key": "multi_yn", "values": ["Y"]}],
    )


# --- valid -----------------------------------------------------------------------------------


def test_a_jira_chain_chosen_by_the_user_passes():
    check_draft(d(common(jira_list(), projects(), issue_types())), API_CTX)


def test_a_fixed_jira_and_a_fixed_project_pass():
    check_draft(d(common(projects(jira="JIRA_A"))), API_CTX)
    check_draft(d(common(issue_types(jira="JIRA_B", project="ABC"))), API_CTX)


def test_an_item_section_chain_refers_to_its_own_item():
    check_draft(d(common(), block(jira_list(), projects(), issue_types(), subcat="UD")), API_CTX)


# --- 400 -------------------------------------------------------------------------------------


def test_the_api_source_needs_an_option_api():
    no_api = {
        "inputKey": "proj",
        "type": "DROPDOWN",
        "label": "p",
        "attrs": [{"key": "option_source", "values": ["API"]}],
    }
    assert fails(d(common(no_api)), API_CTX) == (
        400,
        [("common", "proj", "MISSING_ATTR", "option_api_key")],
    )


def test_an_unregistered_option_api_is_rejected():
    assert fails(d(common(api_input("x", "nope"))), API_CTX) == (
        400,
        [("common", "x", "BAD_VALUE", "option_api_key")],
    )


def test_a_param_the_option_api_does_not_declare_is_rejected():
    typo = api_input("proj", "jira_projects", ("jira", "JIRA_A"), ("jria", "x"))
    assert fails(d(common(typo)), API_CTX) == (
        400,
        [("common", "proj", "UNKNOWN_ATTR", "option_api_param.jria")],
    )


def test_a_missing_required_param_is_rejected():
    assert fails(d(common(api_input("proj", "jira_projects"))), API_CTX) == (
        400,
        [("common", "proj", "MISSING_ATTR", "option_api_param.jira")],
    )


def test_a_fixed_jira_key_that_is_not_configured_is_rejected():
    assert fails(d(common(projects(jira="JIRA_X"))), API_CTX) == (
        400,
        [("common", "proj", "BAD_VALUE", "option_api_param.jira")],
    )


def test_a_jira_param_mixing_text_and_a_template_is_rejected():
    assert fails(d(common(jira_list(), projects(jira="A{{in.jira}}"))), API_CTX) == (
        400,
        [("common", "proj", "BAD_VALUE", "option_api_param.jira")],
    )


def test_option_api_attributes_need_the_api_source():
    q = {
        "inputKey": "dd",
        "type": "DROPDOWN",
        "label": "dd",
        "attrs": [
            {"key": "option_source", "values": ["QUERY"]},
            {"key": "option_query_id", "values": ["1"]},
            {"key": "option_api_key", "values": ["jira_instances"]},
        ],
    }
    assert fails(d(common(q)), API_CTX) == (
        400,
        [("common", "dd", "UNKNOWN_ATTR", "option_api_key")],
    )


def test_an_api_input_cannot_also_have_an_option_query():
    both = api_input("x", "jira_instances", extra=[{"key": "option_query_id", "values": ["1"]}])
    assert fails(d(common(both)), API_CTX) == (
        400,
        [("common", "x", "UNKNOWN_ATTR", "option_query_id")],
    )


def test_an_api_input_takes_no_static_options():
    with_options = {**jira_list(), "options": [{"value": "A", "label": "a"}]}
    assert fails(d(common(with_options)), API_CTX) == (
        400,
        [("common", "jira", "OPTIONS_NOT_ALLOWED", None)],
    )


def test_an_api_input_takes_no_static_or_query_default():
    for extra in (
        [
            {"key": "default_source", "values": ["STATIC"]},
            {"key": "default_value", "values": ["A"]},
        ],
        [
            {"key": "default_source", "values": ["QUERY"]},
            {"key": "default_query_id", "values": ["2"]},
        ],
    ):
        inp = api_input("jira", "jira_instances", extra=extra)
        status, fields = fails(d(common(inp)), API_CTX)
        assert status == 400
        assert ("common", "jira", "DEFAULT_SOURCE_MISMATCH", extra[0]["values"][0]) in fields
    none = api_input(
        "jira", "jira_instances", extra=[{"key": "default_source", "values": ["NONE"]}]
    )
    check_draft(d(common(none)), API_CTX)


# --- 409 -------------------------------------------------------------------------------------


def test_the_jira_param_may_only_refer_to_a_jira_list_input():
    for chooser in (
        text("jira"),
        {
            "inputKey": "jira",
            "type": "DROPDOWN",
            "label": "j",
            "attrs": [{"key": "option_source", "values": ["STATIC"]}],
            "options": [{"value": "JIRA_A", "label": "A"}],
        },
        api_input("jira", "jira_projects", ("jira", "JIRA_A")),
    ):
        assert fails(d(common(chooser, projects())), API_CTX) == (
            409,
            [("common", "proj", "JIRA_REF_NOT_LIST", "in_jira")],
        )


# --- 422 -------------------------------------------------------------------------------------


def test_param_templates_follow_the_bind_rules():
    # A multi-value Button, a missing Input, and a common Input reading an Item Section.
    multi = {**issue_types("tags"), "inputKey": "tags"}
    cases = [
        (
            d(common(multi, projects("p2", jira="JIRA_A"), issue_types(project="{{in.tags}}"))),
            "in_tags",
        ),
        (d(common(issue_types(jira="JIRA_A", project="{{in.ghost}}"))), "in_ghost"),
        (
            d(
                common(issue_types(jira="JIRA_A", project="{{in.p}}")),
                block(text("p"), subcat="UD"),
            ),
            "in_p",
        ),
    ]
    for defn, detail in cases:
        status, fields = fails(defn, API_CTX)
        assert status == 422
        assert ("common", "types", "BIND_NOT_ALLOWED", detail) in fields


def test_a_jira_template_to_an_unknown_input_is_a_bind_error_not_a_rule_error():
    assert fails(d(common(projects(jira="{{in.ghost}}"))), API_CTX) == (
        422,
        [("common", "proj", "BIND_NOT_ALLOWED", "in_ghost")],
    )


def test_a_jira_template_follows_the_bind_rules_too():
    # A multi-value Jira list Button, and a common Input reading an Item Section's Jira list.
    multi = api_input(
        "jira", "jira_instances", type="BUTTON", extra=[{"key": "multi_yn", "values": ["Y"]}]
    )
    for defn in (
        d(common(multi, projects())),
        d(common(projects()), block(jira_list(), subcat="UD")),
    ):
        status, fields = fails(defn, API_CTX)
        assert status == 422
        assert ("common", "proj", "BIND_NOT_ALLOWED", "in_jira") in fields


def test_a_jira_param_cannot_name_a_multi_select_jira_list():
    # P9zzi 결정 4: like a multi-select Button, a multi-select Dropdown is not bound
    many = api_input("jira", "jira_instances", extra=[{"key": "multi_yn", "values": ["Y"]}])
    specs = {
        **API_CTX.attr_specs,
        "DROPDOWN": {**API_CTX.attr_specs["DROPDOWN"], "multi_yn": AttrSpec("YN", False, False)},
    }
    ctx = replace(API_CTX, attr_specs=specs)
    assert fails(d(common(many, projects())), ctx) == (
        422,
        [("common", "proj", "BIND_NOT_ALLOWED", "in_jira")],
    )
