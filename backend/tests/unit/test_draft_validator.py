"""Draft validation (docs/api.md → PUT /admin/systems/{id}/draft): 400 → 409 → 422."""

from dataclasses import replace

import pytest

from app.api.errors import ApiError
from app.engine.draft_validator import (
    AttrSpec,
    DraftContext,
    SourceInput,
    SyncRef,
    check_draft,
    draft_warnings,
    health_bind_violations,
    rule_violations,
    sync_bind_violations,
    sync_ref_missing,
)
from app.engine.query_executor import QueryPurpose
from app.models.systems import Definition, Scope

SPECS = {
    "TEXT": {
        "regex": AttrSpec("TEXT", False, False),
        "default_source": AttrSpec("CODE", False, False),
        "default_value": AttrSpec("TEXT", False, False),
        "default_query_id": AttrSpec("QUERY_REF", False, False),
    },
    "DROPDOWN": {
        "option_source": AttrSpec("CODE", True, False),
        "option_query_id": AttrSpec("QUERY_REF", False, False),
        "default_source": AttrSpec("CODE", False, False),
        "default_value": AttrSpec("TEXT", False, False),
        "default_query_id": AttrSpec("QUERY_REF", False, False),
    },
    "BUTTON": {
        "option_source": AttrSpec("CODE", True, False),
        "option_query_id": AttrSpec("QUERY_REF", False, False),
        "multi_yn": AttrSpec("YN", False, False),
        "default_source": AttrSpec("CODE", False, False),
        "default_value": AttrSpec("TEXT", False, True),
        "default_query_id": AttrSpec("QUERY_REF", False, False),
    },
    "CHECKBOX": {
        "action_type": AttrSpec("CODE", False, False),
        "action_query_id": AttrSpec("QUERY_REF", False, False),
        "action_key": AttrSpec("TEXT", False, False),
        "default_source": AttrSpec("CODE", False, False),
        "default_value": AttrSpec("TEXT", False, False),
    },
}
CODES = {
    "OPTION_SOURCE": {"STATIC", "QUERY"},
    "DEFAULT_SOURCE": {"NONE", "STATIC", "QUERY"},
    "ACTION_TYPE": {"SQL", "PLUGIN"},
}
Q_OPTION = 1
Q_DEFAULT = 2
Q_ACTION = 3
Q_REVISION = 4
Q_IN_JIRA = 5
Q_ITEM_NAME = 6
QUERIES = {
    Q_OPTION: (QueryPurpose.OPTION, "SELECT 1 VALUE, 1 LABEL FROM DUAL"),
    Q_DEFAULT: (QueryPurpose.DEFAULT, "SELECT 1 VALUE FROM DUAL"),
    Q_ACTION: (QueryPurpose.ACTION, "SELECT 'OK' STATUS, 'x' MESSAGE FROM DUAL"),
    Q_REVISION: (QueryPurpose.OPTION, "SELECT 1 VALUE, 1 LABEL FROM DUAL WHERE :revision = 'A'"),
    Q_IN_JIRA: (QueryPurpose.OPTION, "SELECT :in_jira_key VALUE, 1 LABEL FROM DUAL"),
    Q_ITEM_NAME: (QueryPurpose.OPTION, "SELECT :item_name VALUE, 1 LABEL FROM DUAL"),
}

CTX = DraftContext(
    scope=Scope.PR,
    subcat_need_revision={"BLOCK": True, "LABEL": True, "UD": False},
    attr_specs=SPECS,
    codes=CODES,
    queries=QUERIES,
    fixed_sections={},
    fixed_inputs={},
    listed_subcats=frozenset({"BLOCK", "LABEL"}),
)


def text(key="jira_key", **kw):
    return {"inputKey": key, "type": "TEXT", "label": "label", **kw}


def dropdown(key="dd", *, query=Q_OPTION, **kw):
    attrs = [
        {"key": "option_source", "values": ["QUERY"]},
        {"key": "option_query_id", "values": [str(query)]},
    ]
    return {"inputKey": key, "type": "DROPDOWN", "label": key, "attrs": attrs, **kw}


def common(*inputs, key="common"):
    return {
        "sectionKey": key,
        "name": "공통",
        "subcatType": None,
        "minItems": 0,
        "inputs": list(inputs),
    }


def block(*inputs, key="block", subcat="BLOCK"):
    return {
        "sectionKey": key,
        "name": "Block",
        "subcatType": subcat,
        "minItems": 1,
        "inputs": list(inputs),
    }


def d(*sections) -> Definition:
    return Definition.model_validate({"sections": list(sections)})


def fails(defn: Definition, ctx=CTX) -> tuple[int, list[tuple]]:
    with pytest.raises(ApiError) as e:
        check_draft(defn, ctx)
    return e.value.status, [
        (f.get("sectionKey"), f.get("inputKey"), f["reason"], f.get("detail"))
        for f in e.value.fields
    ]


def reasons(defn: Definition, ctx=CTX) -> tuple[int, set[str]]:
    status, fields = fails(defn, ctx)
    return status, {f[2] for f in fields}


# --- valid -----------------------------------------------------------------------------------


def test_a_well_formed_draft_passes():
    check_draft(d(common(text(), dropdown()), block(text("spec_path"))), CTX)


def test_a_draft_without_inputs_passes():
    # A System whose Registration itself is the point (spec.md → System 정의).
    check_draft(d(common(), block(subcat="UD")), CTX)


def test_static_options_and_defaults_pass():
    dd = {
        "inputKey": "dd",
        "type": "DROPDOWN",
        "label": "x",
        "attrs": [
            {"key": "option_source", "values": ["STATIC"]},
            {"key": "default_source", "values": ["STATIC"]},
            {"key": "default_value", "values": ["A"]},
        ],
        "options": [{"value": "A", "label": "a"}, {"value": "B", "label": "b"}],
    }
    check_draft(d(common(dd)), CTX)


def test_button_may_have_several_default_values():
    btn = {
        "inputKey": "b",
        "type": "BUTTON",
        "label": "b",
        "attrs": [
            {"key": "option_source", "values": ["STATIC"]},
            {"key": "multi_yn", "values": ["Y"]},
            {"key": "default_source", "values": ["STATIC"]},
            {"key": "default_value", "values": ["A", "B"]},
        ],
        "options": [{"value": "A", "label": "a"}, {"value": "B", "label": "b"}],
    }
    check_draft(d(common(btn)), CTX)


# --- 400: format -----------------------------------------------------------------------------


@pytest.mark.parametrize("key", ["Jira", "1abc", "a-b", "a" * 31, "", "_x"])
def test_input_key_format(key):
    assert reasons(d(common(text(key)))) == (400, {"KEY_FORMAT"})


def test_section_key_format():
    assert reasons(d(common(key="Common"))) == (400, {"KEY_FORMAT"})


def test_input_keys_are_unique_across_sections():
    status, fields = fails(d(common(text("a")), block(text("a"))))
    assert status == 400
    assert (None, "a", "DUPLICATE_KEY", None) in [(None, f[1], f[2], f[3]) for f in fields]


def test_section_keys_are_unique():
    assert reasons(d(common(key="s"), block(key="s"))) == (400, {"DUPLICATE_KEY"})


def test_unknown_subcat_type():
    assert reasons(d(block(subcat="NOPE"))) == (400, {"UNKNOWN_SUBCAT"})


def test_attribute_not_defined_for_the_type():
    t = text(attrs=[{"key": "option_source", "values": ["STATIC"]}])
    assert fails(d(common(t)))[1] == [("common", "jira_key", "UNKNOWN_ATTR", "option_source")]


def test_attribute_given_twice():
    t = text(attrs=[{"key": "regex", "values": ["a"]}, {"key": "regex", "values": ["b"]}])
    assert reasons(d(common(t))) == (400, {"DUPLICATE_ATTR"})


def test_attribute_without_values():
    assert reasons(d(common(text(attrs=[{"key": "regex", "values": []}])))) == (
        400,
        {"EMPTY_ATTR"},
    )


def test_several_values_for_a_single_value_attribute():
    t = text(attrs=[{"key": "regex", "values": ["a", "b"]}])
    assert reasons(d(common(t))) == (400, {"MULTI_NOT_ALLOWED"})


def test_bad_regex():
    assert reasons(d(common(text(attrs=[{"key": "regex", "values": ["(["]}])))) == (
        400,
        {"BAD_REGEX"},
    )


def test_code_value_must_be_in_its_code_group():
    dd = dropdown()
    dd["attrs"][0]["values"] = ["SOMETIMES"]
    assert ("common", "dd", "BAD_VALUE", "option_source") in fails(d(common(dd)))[1]


def test_yn_value():
    btn = {
        "inputKey": "b",
        "type": "BUTTON",
        "label": "b",
        "attrs": [
            {"key": "option_source", "values": ["QUERY"]},
            {"key": "option_query_id", "values": [str(Q_OPTION)]},
            {"key": "multi_yn", "values": ["yes"]},
        ],
    }
    assert reasons(d(common(btn))) == (400, {"BAD_VALUE"})


def test_query_reference_must_exist_and_have_the_right_purpose():
    assert ("common", "dd", "UNKNOWN_QUERY", "option_query_id") in fails(
        d(common(dropdown(query=999)))
    )[1]
    assert ("common", "dd", "WRONG_PURPOSE", "option_query_id") in fails(
        d(common(dropdown(query=Q_DEFAULT)))
    )[1]
    bad = dropdown()
    bad["attrs"][1]["values"] = ["abc"]
    assert ("common", "dd", "UNKNOWN_QUERY", "option_query_id") in fails(d(common(bad)))[1]


def test_required_attribute_missing():
    dd = {"inputKey": "dd", "type": "DROPDOWN", "label": "x"}
    assert fails(d(common(dd)))[1] == [("common", "dd", "MISSING_ATTR", "option_source")]


def test_query_option_source_needs_a_query():
    dd = {
        "inputKey": "dd",
        "type": "DROPDOWN",
        "label": "x",
        "attrs": [{"key": "option_source", "values": ["QUERY"]}],
    }
    assert fails(d(common(dd)))[1] == [("common", "dd", "MISSING_ATTR", "option_query_id")]


def test_static_option_source_needs_options():
    dd = {
        "inputKey": "dd",
        "type": "DROPDOWN",
        "label": "x",
        "attrs": [{"key": "option_source", "values": ["STATIC"]}],
    }
    assert fails(d(common(dd)))[1] == [("common", "dd", "MISSING_OPTIONS", None)]


def test_query_option_source_takes_no_static_options():
    dd = dropdown(options=[{"value": "A", "label": "a"}])
    assert reasons(d(common(dd))) == (400, {"OPTIONS_NOT_ALLOWED"})


def test_options_only_on_dropdown_and_button():
    assert reasons(d(common(text(options=[{"value": "A", "label": "a"}])))) == (
        400,
        {"OPTIONS_NOT_ALLOWED"},
    )


def test_duplicate_option_values():
    dd = {
        "inputKey": "dd",
        "type": "DROPDOWN",
        "label": "x",
        "attrs": [{"key": "option_source", "values": ["STATIC"]}],
        "options": [{"value": "A", "label": "a"}, {"value": "A", "label": "b"}],
    }
    assert reasons(d(common(dd))) == (400, {"DUPLICATE_OPTION"})


@pytest.mark.parametrize(
    ("attrs", "missing"),
    [
        ([{"key": "default_source", "values": ["STATIC"]}], "default_value"),
        ([{"key": "default_source", "values": ["QUERY"]}], "default_query_id"),
    ],
)
def test_default_source_needs_its_value(attrs, missing):
    assert fails(d(common(text(attrs=attrs))))[1] == [
        ("common", "jira_key", "MISSING_ATTR", missing)
    ]


def test_default_value_without_default_source_is_rejected():
    t = text(attrs=[{"key": "default_value", "values": ["x"]}])
    assert reasons(d(common(t))) == (400, {"MISSING_ATTR"})


# The default source follows the option source (spec.md → 값의 출처와 기본값, P9zu).
def test_static_options_take_no_query_default():
    dd = {
        "inputKey": "dd",
        "type": "DROPDOWN",
        "label": "x",
        "attrs": [
            {"key": "option_source", "values": ["STATIC"]},
            {"key": "default_source", "values": ["QUERY"]},
            {"key": "default_query_id", "values": [str(Q_DEFAULT)]},
        ],
        "options": [{"value": "A", "label": "a"}],
    }
    assert fails(d(common(dd)))[1] == [("common", "dd", "DEFAULT_SOURCE_MISMATCH", "QUERY")]


def test_query_options_take_no_fixed_default():
    dd = dropdown(
        attrs=[
            {"key": "option_source", "values": ["QUERY"]},
            {"key": "option_query_id", "values": [str(Q_OPTION)]},
            {"key": "default_source", "values": ["STATIC"]},
            {"key": "default_value", "values": ["A"]},
        ]
    )
    assert fails(d(common(dd)))[1] == [("common", "dd", "DEFAULT_SOURCE_MISMATCH", "STATIC")]


def test_query_options_take_a_query_default():
    dd = dropdown(
        attrs=[
            {"key": "option_source", "values": ["QUERY"]},
            {"key": "option_query_id", "values": [str(Q_OPTION)]},
            {"key": "default_source", "values": ["QUERY"]},
            {"key": "default_query_id", "values": [str(Q_DEFAULT)]},
        ]
    )
    check_draft(d(common(dd)), CTX)


@pytest.mark.parametrize(
    ("attrs", "missing"),
    [
        ([{"key": "action_type", "values": ["SQL"]}], "action_query_id"),
        ([{"key": "action_type", "values": ["PLUGIN"]}], "action_key"),
    ],
)
def test_action_type_needs_its_target(attrs, missing):
    cb = {"inputKey": "ok", "type": "CHECKBOX", "label": "ok", "attrs": attrs}
    assert fails(d(common(cb)))[1] == [("common", "ok", "MISSING_ATTR", missing)]


# --- 409: structure --------------------------------------------------------------------------


def test_there_is_always_exactly_one_common_section():
    assert reasons(d()) == (409, {"SECTION_COUNT"})
    assert reasons(d(block())) == (409, {"SECTION_COUNT"})
    assert reasons(d(common(key="a"), common(key="b"), block())) == (409, {"SECTION_COUNT"})
    check_draft(d(common(), block(key="b1"), block(key="b2", subcat="LABEL")), CTX)


def test_one_section_per_listed_sub_category():
    defn = d(common(), block(key="b1"), block(key="b2"))
    assert fails(defn) == (409, [("b2", None, "SECTION_COUNT", "BLOCK")])
    check_draft(d(common(), block(key="u1", subcat="UD"), block(key="u2", subcat="UD")), CTX)


def test_p_system_cannot_use_revision_sub_categories():
    p = replace(CTX, scope=Scope.P)
    assert fails(d(common(), block()), p)[1] == [("block", None, "SUBCAT_NOT_ALLOWED", "BLOCK")]
    check_draft(d(common(), block(subcat="UD")), p)


def test_published_input_type_and_section_are_fixed():
    ctx = replace(
        CTX, fixed_inputs={"jira_key": ("TEXT", "common")}, fixed_sections={"common": None}
    )
    changed_type = dropdown("jira_key")
    assert reasons(d(common(changed_type)), ctx) == (409, {"TYPE_CHANGED"})
    assert reasons(d(common(), block(text("jira_key"))), ctx) == (409, {"SECTION_CHANGED"})


def test_published_section_sub_category_is_fixed():
    ctx = replace(CTX, fixed_sections={"block": "BLOCK"})
    assert reasons(d(common(), block(subcat="LABEL")), ctx) == (409, {"SUBCAT_CHANGED"})


def test_action_checkbox_cannot_have_a_default():
    cb = {
        "inputKey": "ok",
        "type": "CHECKBOX",
        "label": "ok",
        "attrs": [
            {"key": "action_type", "values": ["SQL"]},
            {"key": "action_query_id", "values": [str(Q_ACTION)]},
            {"key": "default_source", "values": ["STATIC"]},
            {"key": "default_value", "values": ["Y"]},
        ],
    }
    assert fails(d(common(cb)))[1] == [("common", "ok", "DEFAULT_NOT_ALLOWED", None)]


def test_format_errors_are_reported_before_structure_errors():
    assert reasons(d(common(text("Bad"), key="a"), common(key="b")))[0] == 400


# --- Input Group (P9zg, spec.md → Input Group) -----------------------------------------------


def test_ungrouped_inputs_then_one_block_per_input_group_pass():
    check_draft(
        d(
            common(
                text("a"),
                text("b", inputGroup="Regression"),
                text("c", inputGroup="Regression"),
                text("e", inputGroup="가" * 33 + "a"),  # 100 bytes
            ),
            block(text("x")),
        ),
        CTX,
    )


@pytest.mark.parametrize("name", [" Env", "Env ", "", "가" * 34])  # 34 × 3 = 102 bytes
def test_input_group_name_format(name):
    assert fails(d(common(text("a", inputGroup=name)))) == (
        400,
        [("common", "a", "INPUT_GROUP_FORMAT", name)],
    )


def test_an_input_group_cannot_be_named_common():
    assert fails(d(common(text("a", inputGroup="common")))) == (
        400,
        [("common", "a", "DUPLICATE_GROUP_NAME", "common")],
    )


def test_input_group_names_differ_regardless_of_case():
    defn = d(common(text("a", inputGroup="Env"), text("b", inputGroup="ENV")))
    assert fails(defn) == (400, [("common", "b", "DUPLICATE_GROUP_NAME", "ENV")])


def test_an_input_group_cannot_take_an_item_section_name():
    defn = d(common(text("a", inputGroup="block")), block(text("x")))
    assert fails(defn) == (400, [("common", "a", "DUPLICATE_GROUP_NAME", "block")])


def test_an_item_section_cannot_be_named_common():
    item = {**block(text("x")), "name": "COMMON"}
    assert fails(d(common(), item)) == (400, [("block", None, "DUPLICATE_GROUP_NAME", "COMMON")])


def test_item_guidance_is_trimmed_and_blank_is_none():
    ud = {
        **block(text("x"), key="dash", subcat="UD"),
        "itemLabel": "  Dashboard ",
        "itemDescription": "\n같은 Project라도\nJQL별로 추가하세요.  ",
        "itemPlaceholder": "   ",
    }
    s = d(common(), ud).sections[1]
    assert (s.item_label, s.item_description, s.item_placeholder) == (
        "Dashboard",
        "같은 Project라도\nJQL별로 추가하세요.",
        None,
    )
    assert d(common(), block(text("x"))).sections[1].item_label is None


def test_item_guidance_within_its_byte_limits_passes():
    ud = {
        **block(text("x"), key="dash", subcat="UD"),
        "itemLabel": "가" * 33 + "a",  # 100 bytes
        "itemDescription": "가" * 333 + "a",  # 1000 bytes
        "itemPlaceholder": "가" * 66 + "ab",  # 200 bytes
    }
    check_draft(d(common(), ud), CTX)


@pytest.mark.parametrize(
    "attr, value",
    [("itemLabel", "가" * 34), ("itemDescription", "가" * 334), ("itemPlaceholder", "가" * 67)],
    ids=["label", "description", "placeholder"],
)
def test_item_guidance_over_its_byte_limit(attr, value):
    ud = {**block(text("x"), key="dash", subcat="UD"), attr: value}
    assert fails(d(common(), ud)) == (400, [("dash", None, "ITEM_GUIDE_TOO_LONG", attr)])


@pytest.mark.parametrize("attr", ["itemLabel", "itemDescription", "itemPlaceholder"])
def test_only_a_user_defined_section_takes_item_guidance(attr):
    listed = {**block(text("x")), attr: "Block"}
    assert fails(d(common(), listed)) == (400, [("block", None, "ITEM_GUIDE_NOT_ALLOWED", attr)])
    common_section = {**common(), attr: "x"}
    assert fails(d(common_section)) == (400, [("common", None, "ITEM_GUIDE_NOT_ALLOWED", attr)])


def test_only_common_section_inputs_take_an_input_group():
    defn = d(common(), block(text("x", inputGroup="Env")))
    assert fails(defn) == (409, [("block", "x", "INPUT_GROUP_NOT_COMMON", None)])


def test_ungrouped_inputs_come_before_the_input_groups():
    defn = d(common(text("a", inputGroup="Env"), text("b")))
    assert fails(defn) == (409, [("common", "b", "INPUT_GROUP_ORDER", "Env")])


def test_an_input_group_stays_in_one_block():
    defn = d(
        common(
            text("a", inputGroup="Env"),
            text("b", inputGroup="Regression"),
            text("c", inputGroup="Env"),
        )
    )
    assert fails(defn) == (409, [("common", "c", "INPUT_GROUP_ORDER", "Env")])


# --- 422: query context ----------------------------------------------------------------------


def test_p_system_query_cannot_use_revision():
    p = replace(CTX, scope=Scope.P)
    assert fails(d(common(dropdown(query=Q_REVISION))), p) == (
        422,
        [("common", "dd", "BIND_NOT_ALLOWED", "revision")],
    )
    check_draft(d(common(dropdown(query=Q_REVISION))), CTX)


def test_in_bind_must_name_an_input_of_the_draft():
    assert fails(d(common(dropdown(query=Q_IN_JIRA)))) == (
        422,
        [("common", "dd", "BIND_NOT_ALLOWED", "in_jira_key")],
    )
    check_draft(d(common(text(), dropdown(query=Q_IN_JIRA))), CTX)


def test_in_bind_cannot_name_a_multi_value_button():
    btn = {
        "inputKey": "jira_key",
        "type": "BUTTON",
        "label": "b",
        "attrs": [
            {"key": "option_source", "values": ["QUERY"]},
            {"key": "option_query_id", "values": [str(Q_OPTION)]},
            {"key": "multi_yn", "values": ["Y"]},
        ],
    }
    assert fails(d(common(btn, dropdown(query=Q_IN_JIRA))))[0] == 422


def test_item_input_may_use_same_section_or_common_inputs():
    check_draft(d(common(), block(text(), dropdown(query=Q_IN_JIRA))), CTX)
    check_draft(d(common(text()), block(dropdown(query=Q_IN_JIRA))), CTX)


def test_item_input_cannot_use_another_item_section():
    defn = d(
        common(),
        block(text(), key="b1"),
        block(dropdown(query=Q_IN_JIRA), key="b2", subcat="LABEL"),
    )
    assert fails(defn) == (422, [("b2", "dd", "BIND_NOT_ALLOWED", "in_jira_key")])


def test_common_input_cannot_use_an_item_input():
    defn = d(common(dropdown(query=Q_IN_JIRA)), block(text()))
    assert fails(defn) == (422, [("common", "dd", "BIND_NOT_ALLOWED", "in_jira_key")])


def test_item_name_only_in_sub_category_sections():
    assert fails(d(common(dropdown(query=Q_ITEM_NAME))))[1] == [
        ("common", "dd", "BIND_NOT_ALLOWED", "item_name")
    ]
    check_draft(d(common(), block(dropdown(query=Q_ITEM_NAME))), CTX)


def test_default_and_action_queries_are_checked_too():
    p = replace(
        CTX,
        scope=Scope.P,
        queries={**QUERIES, 9: (QueryPurpose.DEFAULT, "SELECT :revision VALUE FROM DUAL")},
    )
    t = text(
        attrs=[
            {"key": "default_source", "values": ["QUERY"]},
            {"key": "default_query_id", "values": ["9"]},
        ]
    )
    assert fails(d(common(t)), p)[0] == 422


# --- scope change ----------------------------------------------------------------------------


def test_rule_violations_collects_structure_and_query_problems_for_a_scope_change():
    p = replace(CTX, scope=Scope.P)
    got = rule_violations(d(common(dropdown(query=Q_REVISION)), block()), p)
    assert {f["reason"] for f in got} == {"SUBCAT_NOT_ALLOWED", "BIND_NOT_ALLOWED"}


# --- plugin Actions (spec.md → 플러그인 Action) ------------------------------------------------

PLUGIN_CTX = replace(CTX, plugins={"jira_perm": {"project_key": True, "role": False}})


def plugin_cb(key="ok", *params, plugin="jira_perm"):
    attrs = [
        {"key": "action_type", "values": ["PLUGIN"]},
        {"key": "action_key", "values": [plugin]},
        *[{"key": f"action_param.{n}", "values": [v]} for n, v in params],
    ]
    return {"inputKey": key, "type": "CHECKBOX", "label": key, "attrs": attrs}


def test_a_plugin_checkbox_with_its_declared_params_passes():
    check_draft(d(common(plugin_cb("ok", ("project_key", "{{in.jira_key}}")), text())), PLUGIN_CTX)
    check_draft(d(common(plugin_cb("ok", ("project_key", "P"), ("role", "admin")))), PLUGIN_CTX)


def test_an_unknown_plugin_is_rejected():
    assert fails(d(common(plugin_cb("ok", plugin="nope"))), PLUGIN_CTX)[1] == [
        ("common", "ok", "BAD_VALUE", "action_key")
    ]


def test_a_param_the_plugin_does_not_declare_is_rejected():
    cb = plugin_cb("ok", ("project_key", "P"), ("projet_key", "typo"))
    assert fails(d(common(cb)), PLUGIN_CTX)[1] == [
        ("common", "ok", "UNKNOWN_ATTR", "action_param.projet_key")
    ]


def test_a_missing_required_param_is_rejected():
    assert fails(d(common(plugin_cb("ok"))), PLUGIN_CTX)[1] == [
        ("common", "ok", "MISSING_ATTR", "action_param.project_key")
    ]


def test_params_only_belong_to_plugin_checkboxes():
    t = text(attrs=[{"key": "action_param.project_key", "values": ["P"]}])
    assert fails(d(common(t)), PLUGIN_CTX)[1] == [
        ("common", "jira_key", "UNKNOWN_ATTR", "action_param.project_key")
    ]


def test_templates_follow_the_in_bind_rules():
    cb = plugin_cb("ok", ("project_key", "{{in.nope}}-{{in.spec_path}}"))
    defn = d(common(cb), block(text("spec_path")))
    assert fails(defn, PLUGIN_CTX) == (
        422,
        [
            ("common", "ok", "BIND_NOT_ALLOWED", "in_nope"),
            ("common", "ok", "BIND_NOT_ALLOWED", "in_spec_path"),
        ],
    )


# --- 409: predecessor links (spec.md → 선행 Input 연결) ---------------------------------------

LINK_CTX = replace(
    CTX,
    predecessor_codes=frozenset({"JIRA"}),
    sources={
        ("JIRA", "out_path"): SourceInput("TEXT", False, None),
        ("JIRA", "pick"): SourceInput("DROPDOWN", False, None),
        ("JIRA", "mods"): SourceInput("BUTTON", True, None),
        ("JIRA", "ok"): SourceInput("CHECKBOX", False, None),
        ("JIRA", "blk_path"): SourceInput("TEXT", False, "BLOCK"),
    },
)


def linked(key="path", source="out_path", mode="LINK", system="JIRA", **kw):
    reuse = {"mode": mode, "systemCode": system, "inputKey": source}
    return {**text(key, **kw), "reuse": reuse}


def test_links_to_listed_predecessors_pass():
    check_draft(
        d(
            common(linked(), linked("p2", "pick", mode="PREFILL")),
            block(linked("b1", "blk_path"), linked("b2", "out_path")),  # Item → Item, 공통 → Item
        ),
        LINK_CTX,
    )


@pytest.mark.parametrize(
    ("inp", "where", "reason"),
    [
        (linked(system="TRACE"), "common", "PRED_NOT_LISTED"),
        (linked(source="nope"), "common", "SOURCE_NOT_FOUND"),
        (linked(source="ok"), "common", "LINK_CHECKBOX"),
        (linked(source="mods"), "common", "LINK_TYPE_MISMATCH"),  # Text ← multi Button
        (linked(source="blk_path"), "common", "LINK_ITEM_TO_COMMON"),
        (linked(source="blk_path"), "label", "LINK_SUBCAT_MISMATCH"),
    ],
)
def test_link_rules_are_structure_violations(inp, where, reason):
    defn = d(common(inp)) if where == "common" else d(common(), block(inp, subcat="LABEL"))
    detail = f"{inp['reuse']['systemCode']}.{inp['reuse']['inputKey']}"
    status, fields = fails(defn, LINK_CTX)
    assert (status, [f[2:] for f in fields]) == (409, [(reason, detail)])


PR_PRED_CTX = replace(
    LINK_CTX,
    predecessor_codes=frozenset({"JIRA", "POM"}),
    pr_predecessor_codes=frozenset({"POM"}),
    sources={**LINK_CTX.sources, ("POM", "owner"): SourceInput("TEXT", False, None)},
)


@pytest.mark.parametrize("mode", ["LINK", "PREFILL"])
def test_a_p_system_cannot_link_to_a_pr_predecessor(mode):
    # spec.md → PR 선행 → P 후행: guidance only, which Revision's value would it be?
    ctx = replace(PR_PRED_CTX, scope=Scope.P)
    status, fields = fails(d(common(linked(source="owner", system="POM", mode=mode))), ctx)
    assert (status, [f[2:] for f in fields]) == (409, [("LINK_PR_TO_P", "POM.owner")])


def test_a_pr_system_may_link_to_a_pr_predecessor():
    check_draft(d(common(linked(source="owner", system="POM"))), PR_PRED_CTX)


def test_a_checkbox_cannot_take_a_link():
    cb = {"inputKey": "ok", "type": "CHECKBOX", "label": "ok"}
    cb["reuse"] = {"mode": "PREFILL", "systemCode": "JIRA", "inputKey": "ok"}
    assert reasons(d(common(cb)), LINK_CTX) == (409, {"LINK_CHECKBOX"})


def test_a_link_input_has_no_default_but_a_prefill_may():
    default = [
        {"key": "default_source", "values": ["STATIC"]},
        {"key": "default_value", "values": ["x"]},
    ]
    assert reasons(d(common(linked(attrs=default))), LINK_CTX) == (409, {"DEFAULT_NOT_ALLOWED"})
    check_draft(d(common(linked(mode="PREFILL", attrs=default))), LINK_CTX)


# --- warnings: kept out of the save/publish checks (spec.md → 선행 Input 연결) ---------------


def test_a_required_link_to_an_optional_source_is_a_warning():
    ctx = replace(
        LINK_CTX,
        sources={
            ("JIRA", "out_path"): SourceInput("TEXT", False, None),  # optional
            ("JIRA", "need"): SourceInput("TEXT", False, None, required=True),
            ("JIRA", "blk_path"): SourceInput("TEXT", False, "BLOCK"),
        },
    )
    defn = d(
        common(
            linked("a", required=True),  # warned
            linked("b"),  # an optional Link: no warning
            linked("c", mode="PREFILL", required=True),  # Prefill: no warning
            linked("e", "need", required=True),  # the source is required too
        ),
        block(linked("f", "blk_path", required=True)),  # warned, per Section
    )
    check_draft(defn, ctx)  # a warning never blocks
    assert draft_warnings(defn, ctx) == [
        {
            "sectionKey": "common",
            "inputKey": "a",
            "reason": "LINK_SOURCE_OPTIONAL",
            "detail": "JIRA.out_path",
        },
        {
            "sectionKey": "block",
            "inputKey": "f",
            "reason": "LINK_SOURCE_OPTIONAL",
            "detail": "JIRA.blk_path",
        },
    ]


def test_a_link_to_a_missing_source_is_not_also_a_warning():
    assert draft_warnings(d(common(linked(source="nope", required=True))), LINK_CTX) == []


# --- Sync Query references (spec.md → Sync Query → 문제 상태) --------------------------------

SYNC_REFS = (
    SyncRef(1, ("project_code", "in_jira_key"), None, False),  # fine
    SyncRef(2, ("in_gone", "item_name", "in_spec_path"), "block", True),  # a missing Input
    SyncRef(3, ("in_spec_path",), "old_block", True),  # its Item Section is gone
    SyncRef(4, (), None, True),  # its Section row itself is gone
)


def test_sync_references_missing_from_a_definition():
    defn = d(common(text()), block(text("spec_path")))
    assert sync_ref_missing(SYNC_REFS, defn) == [
        (2, "gone", None),
        (3, None, "old_block"),  # in_spec_path itself is still there
        (4, None, None),
    ]


def test_missing_sync_references_are_draft_warnings():
    ctx = replace(CTX, sync_refs=SYNC_REFS[:2])
    defn = d(common(text()), block(text("spec_path")))
    assert draft_warnings(defn, ctx) == [
        {"sectionKey": None, "inputKey": "gone", "reason": "SYNC_REF_MISSING", "detail": "2"}
    ]


# --- Health Check query binds (Registration level: the common Section only) -----------------


def test_health_query_may_bind_project_revision_and_common_inputs():
    defn = d(common(text()), block(text("spec_path")))
    assert health_bind_violations(["project_code", "revision", "in_jira_key"], defn, Scope.PR) == []


def test_health_query_cannot_bind_item_name_item_inputs_or_unknown_keys():
    defn = d(common(text()), block(text("spec_path")))
    binds = ["item_name", "in_spec_path", "in_nope"]
    assert health_bind_violations(binds, defn, Scope.PR) == binds


def test_health_query_of_a_p_system_cannot_bind_revision():
    assert health_bind_violations(["revision"], d(common()), Scope.P) == ["revision"]


def test_health_query_without_a_definition_knows_no_input():
    assert health_bind_violations(["project_code", "in_x"], None, Scope.PR) == ["in_x"]


# --- Sync Query binds (spec.md → Sync Query → 바인드) -----------------------------------------


def multi_button(key="tags"):
    attrs = [{"key": "option_source", "values": ["STATIC"]}, {"key": "multi_yn", "values": ["Y"]}]
    options = [{"value": "A", "label": "a"}]
    return {"inputKey": key, "type": "BUTTON", "label": key, "attrs": attrs, "options": options}


SYNC_DEFN = d(
    common(text(), multi_button()),
    block(text("spec_path"), multi_button("block_tags")),
    block(text("label_text"), key="label", subcat="LABEL"),
)


def test_sync_registration_unit_may_bind_project_revision_and_common_inputs_even_multi():
    binds = ["project_code", "revision", "in_jira_key", "in_tags"]
    assert sync_bind_violations(binds, None, SYNC_DEFN, Scope.PR) == []


def test_sync_registration_unit_cannot_bind_item_name_or_item_inputs():
    binds = ["item_name", "in_spec_path"]
    assert sync_bind_violations(binds, None, SYNC_DEFN, Scope.PR) == [
        ("SYNC_UNIT_MISMATCH", "item_name"),
        ("SYNC_UNIT_MISMATCH", "in_spec_path"),
    ]


def test_sync_item_unit_may_bind_item_name_common_and_its_own_section_inputs():
    binds = ["item_name", "in_jira_key", "in_spec_path", "in_block_tags"]
    assert sync_bind_violations(binds, "block", SYNC_DEFN, Scope.PR) == []


def test_sync_item_unit_cannot_bind_another_item_sections_inputs():
    binds = ["in_label_text"]
    assert sync_bind_violations(binds, "block", SYNC_DEFN, Scope.PR) == [
        ("SYNC_UNIT_MISMATCH", "in_label_text")
    ]


def test_sync_query_of_a_p_system_cannot_bind_revision():
    assert sync_bind_violations(["revision"], "block", SYNC_DEFN, Scope.P) == [
        ("BIND_NOT_ALLOWED", "revision")
    ]


def test_sync_query_cannot_bind_an_input_missing_from_the_definition():
    assert sync_bind_violations(["in_nope"], None, SYNC_DEFN, Scope.PR) == [
        ("BIND_NOT_ALLOWED", "in_nope")
    ]


def test_an_input_label_of_200_bytes_passes():
    check_draft(d(common(text("a", label="가" * 66 + "ab"))), CTX)  # 200 bytes


def test_an_input_label_over_200_bytes_is_400():
    # 67 characters pass the model's 200-character limit; the column holds 200 bytes.
    assert fails(d(common(text("a", label="가" * 67)))) == (
        400,
        [("common", "a", "LABEL_TOO_LONG", None)],
    )
