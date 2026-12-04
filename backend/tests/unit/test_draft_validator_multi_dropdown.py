"""Draft checks for a multi-select Dropdown (spec.md → Input 타입, 기본값, 바인드, P9zzi).

A multi-select Dropdown follows the multi-select Button rules. The attribute specs mirror the DB
after V028: Dropdown has `multi_yn`, and `default_value` may hold several values for both types.
"""

from dataclasses import replace

import pytest

from app.engine.draft_validator import AttrSpec, SourceInput, check_draft, sync_bind_violations
from app.models.systems import Scope
from tests.unit.test_draft_validator import (
    CTX,
    LINK_CTX,
    Q_IN_JIRA,
    Q_OPTION,
    SPECS,
    common,
    d,
    dropdown,
    fails,
    linked,
    reasons,
    text,
)

V028_SPECS = {
    **SPECS,
    "DROPDOWN": {
        **SPECS["DROPDOWN"],
        "multi_yn": AttrSpec("YN", False, False),
        "default_value": AttrSpec("TEXT", False, True),
    },
}
MCTX = replace(CTX, attr_specs=V028_SPECS)
MULTI = {"key": "multi_yn", "values": ["Y"]}


def static(key, type_="DROPDOWN", *, multi=False, defaults=()):
    attrs = [{"key": "option_source", "values": ["STATIC"]}]
    if multi:
        attrs.append(MULTI)
    if defaults:
        attrs += [
            {"key": "default_source", "values": ["STATIC"]},
            {"key": "default_value", "values": list(defaults)},
        ]
    options = [{"value": v, "label": v.lower()} for v in ("A", "B", "C")]
    return {"inputKey": key, "type": type_, "label": key, "attrs": attrs, "options": options}


def multi_query_dropdown(key="jira_key"):
    attrs = [
        {"key": "option_source", "values": ["QUERY"]},
        {"key": "option_query_id", "values": [str(Q_OPTION)]},
        MULTI,
    ]
    return {"inputKey": key, "type": "DROPDOWN", "label": key, "attrs": attrs}


# --- the switch and defaults (결정 1, 6) ------------------------------------------------------


def test_a_dropdown_may_be_multi_select():
    check_draft(d(common(static("tags", multi=True))), MCTX)


def test_a_multi_select_dropdown_may_have_several_fixed_defaults():
    check_draft(d(common(static("tags", multi=True, defaults=("A", "C")))), MCTX)


@pytest.mark.parametrize("type_", ["DROPDOWN", "BUTTON"])
def test_a_single_select_input_takes_one_fixed_default(type_):
    inp = static("pick", type_, defaults=("A", "B"))
    assert fails(d(common(inp)), MCTX) == (
        400,
        [("common", "pick", "MULTI_NOT_ALLOWED", "default_value")],
    )


def test_a_single_select_dropdown_still_takes_one_fixed_default():
    check_draft(d(common(static("pick", defaults=("B",)))), MCTX)


# --- binds (결정 4) ---------------------------------------------------------------------------


def test_in_bind_cannot_name_a_multi_select_dropdown():
    defn = d(common(multi_query_dropdown(), dropdown(query=Q_IN_JIRA)))
    assert fails(defn, MCTX) == (422, [("common", "dd", "BIND_NOT_ALLOWED", "in_jira_key")])


def test_a_sync_query_may_bind_a_multi_select_dropdown():
    defn = d(common(multi_query_dropdown()))
    assert sync_bind_violations(["in_jira_key"], None, defn, Scope.PR) == []


# --- links (결정 5) ---------------------------------------------------------------------------

M_LINK_CTX = replace(
    LINK_CTX,
    attr_specs=V028_SPECS,
    sources={
        **LINK_CTX.sources,
        ("JIRA", "tags"): SourceInput("DROPDOWN", True, None),
    },
)


def linked_dropdown(key, source, *, multi):
    inp = static(key, multi=multi)
    return {**inp, "reuse": {"mode": "LINK", "systemCode": "JIRA", "inputKey": source}}


def test_a_multi_select_dropdown_takes_a_multi_select_dropdown():
    check_draft(d(common(linked_dropdown("t2", "tags", multi=True))), M_LINK_CTX)


@pytest.mark.parametrize(
    "inp",
    [
        linked(source="tags"),  # Text ← multi Dropdown
        linked_dropdown("t2", "tags", multi=False),  # single ← multi
        linked_dropdown("t2", "pick", multi=True),  # multi ← single
    ],
)
def test_a_dropdown_link_must_match_multi(inp):
    assert reasons(d(common(inp)), M_LINK_CTX) == (409, {"LINK_TYPE_MISMATCH"})


def test_text_still_takes_a_single_select_dropdown():
    check_draft(d(common(linked(source="pick"))), M_LINK_CTX)


def test_a_text_input_cannot_be_multi():
    # multi_yn stays a Dropdown/Button attribute
    assert reasons(d(common(text(attrs=[MULTI]))), MCTX) == (400, {"UNKNOWN_ATTR"})
