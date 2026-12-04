"""A change of multi-select on an Input other Systems link to (spec.md → 선후행 관계, P9zzi 결정 9).

`dependents` are the Link/Prefill Inputs of other Systems' latest published versions that read
from this System. Changing whether a source Input takes many values must not break them.
"""

from dataclasses import replace

import pytest

from app.engine.draft_validator import Dependent, check_draft
from tests.unit.test_draft_validator_multi_dropdown import MCTX, common, d, fails, static

# pick: a single Button read by ACME.t (Text); tags: a single Dropdown read by ACME.dd (Dropdown)
CTX9 = replace(
    MCTX,
    dependents=(
        Dependent("pick", "ACME", "t", "TEXT", False),
        Dependent("pick", "BETA", "t", "TEXT", False),
        Dependent("tags", "ACME", "dd", "DROPDOWN", False),
        Dependent("many", "ACME", "many_copy", "BUTTON", True),
    ),
)


def test_keeping_the_linked_inputs_as_they_are_passes():
    check_draft(
        d(
            common(
                static("pick", "BUTTON"),
                static("tags"),
                static("many", "BUTTON", multi=True),
            )
        ),
        CTX9,
    )


def test_making_a_linked_single_button_multi_is_refused_for_each_successor():
    assert fails(d(common(static("pick", "BUTTON", multi=True))), CTX9) == (
        409,
        [
            ("common", "pick", "LINK_TARGET_MISMATCH", "ACME.t"),
            ("common", "pick", "LINK_TARGET_MISMATCH", "BETA.t"),
        ],
    )


@pytest.mark.parametrize(
    ("inp", "detail"),
    [
        (static("tags", multi=True), "ACME.dd"),  # single Dropdown → multi
        (static("many", "BUTTON"), "ACME.many_copy"),  # multi Button → single
    ],
)
def test_any_multi_change_that_breaks_a_link_is_refused(inp, detail):
    key = inp["inputKey"]
    assert fails(d(common(inp)), CTX9) == (
        409,
        [("common", key, "LINK_TARGET_MISMATCH", detail)],
    )


def test_inputs_no_one_links_to_may_change():
    check_draft(d(common(static("free", "BUTTON", multi=True))), CTX9)


def test_removing_a_linked_input_is_not_this_rule():
    check_draft(d(common(static("other"))), CTX9)
