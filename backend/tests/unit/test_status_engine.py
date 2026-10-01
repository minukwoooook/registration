"""Registration Status and missing count (spec.md → Registration Status, ADR-0009, ADR-0012)."""

from dataclasses import replace
from datetime import date

import pytest

from app.engine.status_engine import (
    InputFacts,
    RegFacts,
    SectionFacts,
    compute_status,
    default_support_end,
)

TODAY = date(2026, 9, 30)
D = date


# --- default support end (MTO rules) ---------------------------------------------------------


@pytest.mark.parametrize(
    ("scope", "revision_mto", "project_mtos", "expected"),
    [
        ("PR", D(2026, 7, 22), [], D(2026, 7, 22)),  # PR: its Revision's MTO
        ("PR", None, [D(2026, 1, 1)], None),  # PR: MTO 미정 → no end
        ("P", None, [D(2026, 4, 30), D(2026, 7, 22)], D(2026, 7, 22)),  # P: latest MTO
        ("P", None, [], None),  # P: no Revision → no end
        ("P", None, [D(2026, 7, 22), None], None),  # P: one Revision MTO 미정 → no end
    ],
)
def test_default_support_end(scope, revision_mto, project_mtos, expected):
    assert default_support_end(scope, revision_mto, project_mtos) == expected


# --- status ----------------------------------------------------------------------------------

COMMON = SectionFacts(
    key="common",
    subcat=False,
    min_items=0,
    inputs=[
        InputFacts("a", required=True),
        InputFacts("b", required=True),
        InputFacts("c", required=False),
    ],
)
BLOCK = SectionFacts(
    key="blk",
    subcat=True,
    min_items=2,
    inputs=[InputFacts("spec", required=True), InputFacts("note", required=False)],
)
BASE = RegFacts(
    scope="PR",
    deactivated=False,
    support_end=None,
    revision_mto=None,
    project_mtos=[],
    sections=[COMMON],
    items={},
    filled=set(),
)


def facts(**kw) -> RegFacts:
    return replace(BASE, **kw)


def test_every_empty_required_common_input_counts():
    r = compute_status(facts(), TODAY)
    assert (r.status, r.missing_count) == ("INCOMPLETE", 2)
    assert [(m.input_key, m.item, m.detail) for m in r.missing] == [
        ("a", None, None),
        ("b", None, None),
    ]


def test_filled_required_inputs_make_it_in_progress():
    r = compute_status(facts(filled={("a", None), ("b", None)}), TODAY)
    assert (r.status, r.missing_count) == ("IN_PROGRESS", 0)


def test_optional_inputs_never_count():
    r = compute_status(facts(filled={("a", None), ("b", None)}), TODAY)
    assert all(m.input_key != "c" for m in r.missing)


def test_sub_category_section_counts_missing_items_and_required_inputs_per_item():
    r = compute_status(
        facts(
            sections=[BLOCK],
            items={"blk": ["CPU"]},  # MIN_ITEMS 2, one Item → 1 short
            filled=set(),  # CPU.spec empty → 1
        ),
        TODAY,
    )
    assert r.missing_count == 2
    assert [(m.section_key, m.input_key, m.item, m.detail) for m in r.missing] == [
        ("blk", None, None, "MIN_ITEMS"),
        ("blk", "spec", "CPU", None),
    ]


def test_no_items_counts_the_whole_minimum():
    r = compute_status(facts(sections=[BLOCK], items={}), TODAY)
    assert r.missing_count == 2


def test_a_section_without_inputs_is_left_out():
    empty_block = replace(BLOCK, inputs=[])
    r = compute_status(facts(sections=[empty_block], items={}), TODAY)
    assert (r.status, r.missing_count, r.missing) == ("IN_PROGRESS", 0, [])


def test_enough_items_all_filled_is_complete():
    r = compute_status(
        facts(
            sections=[BLOCK],
            items={"blk": ["CPU", "NPU"]},
            filled={("spec", "CPU"), ("spec", "NPU")},
        ),
        TODAY,
    )
    assert (r.status, r.missing_count) == ("IN_PROGRESS", 0)


def test_done_when_the_explicit_support_end_has_passed():
    r = compute_status(facts(support_end=D(2026, 9, 29), filled={("a", None), ("b", None)}), TODAY)
    assert r.status == "DONE"


def test_the_end_day_itself_is_still_supported():
    r = compute_status(facts(support_end=TODAY, filled={("a", None), ("b", None)}), TODAY)
    assert r.status == "IN_PROGRESS"


def test_done_by_the_mto_default_when_no_end_is_set():
    r = compute_status(facts(revision_mto=D(2026, 9, 29), filled={("a", None), ("b", None)}), TODAY)
    assert (r.status, r.effective_end, r.default_end) == ("DONE", D(2026, 9, 29), D(2026, 9, 29))


def test_explicit_end_wins_over_the_mto_default():
    r = compute_status(
        facts(
            support_end=D(2026, 12, 31),
            revision_mto=D(2026, 9, 1),
            filled={("a", None), ("b", None)},
        ),
        TODAY,
    )
    assert (r.status, r.effective_end) == ("IN_PROGRESS", D(2026, 12, 31))


def test_done_even_when_incomplete_and_the_count_is_kept():
    r = compute_status(facts(revision_mto=D(2026, 1, 1)), TODAY)  # "미완료 종료"
    assert (r.status, r.missing_count) == ("DONE", 2)


def test_mto_undecided_never_ends():
    r = compute_status(facts(scope="P", project_mtos=[D(2020, 1, 1), None]), TODAY)
    assert r.status == "INCOMPLETE"
    assert r.effective_end is None


def test_p_system_without_revisions_never_ends():
    r = compute_status(facts(scope="P", project_mtos=[], filled={("a", None), ("b", None)}), TODAY)
    assert r.status == "IN_PROGRESS"


def test_deactivated_wins_over_everything():
    r = compute_status(facts(deactivated=True, revision_mto=D(2026, 1, 1)), TODAY)
    assert (r.status, r.missing_count) == ("DEACTIVATED", 2)


# --- Link Inputs (spec.md → Registration Status: 필수 Link Input) ----------------------------

LINKED = SectionFacts(
    key="common",
    subcat=False,
    min_items=0,
    inputs=[
        InputFacts("path", required=True, link=True),
        InputFacts("note", required=False, link=True),
    ],
)


def test_a_required_link_with_a_predecessor_issue_is_a_predecessor_cause():
    r = compute_status(
        facts(
            sections=[LINKED],
            filled={("path", None)},  # a copied value is kept, but the predecessor is off
            link_issues={("path", None): "PRED_DEACTIVATED", ("note", None): "PRED_EMPTY"},
        ),
        TODAY,
    )
    assert (r.status, r.missing_count) == ("INCOMPLETE", 1)  # the optional Link is not counted
    assert [(m.input_key, m.cause, m.detail) for m in r.missing] == [
        ("path", "PREDECESSOR", "PRED_DEACTIVATED")
    ]


def test_an_empty_required_link_without_an_issue_is_predecessor_empty():
    r = compute_status(facts(sections=[LINKED]), TODAY)
    assert [(m.input_key, m.cause, m.detail) for m in r.missing] == [
        ("path", "PREDECESSOR", "PRED_EMPTY")
    ]


def test_a_filled_link_without_issues_is_complete():
    r = compute_status(facts(sections=[LINKED], filled={("path", None)}), TODAY)
    assert (r.status, r.missing_count) == ("IN_PROGRESS", 0)


def test_link_issues_count_per_item():
    blk = SectionFacts("blk", True, 1, [InputFacts("spec", required=True, link=True)])
    r = compute_status(
        facts(
            sections=[blk],
            items={"blk": ["CPU", "NPU"]},
            filled={("spec", "CPU"), ("spec", "NPU")},
            link_issues={("spec", "NPU"): "PRED_EMPTY"},
        ),
        TODAY,
    )
    assert [(m.input_key, m.item, m.detail) for m in r.missing] == [("spec", "NPU", "PRED_EMPTY")]
