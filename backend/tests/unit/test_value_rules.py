"""Value checks on save and static defaults (spec.md → 저장과 동시 편집, 값의 출처와 기본값)."""

import pytest

from app.engine.value_rules import (
    InputRules,
    clean_values,
    in_option_order,
    static_default,
    validate_values,
)

TEXT = InputRules(type="TEXT", regex=None, multi=False, options=None)


def test_blank_strings_are_dropped_so_an_empty_list_clears_the_cell():
    assert clean_values(["", "  ", "a"]) == ["a"]
    assert clean_values([""]) == []


def test_text_passes():
    assert validate_values(TEXT, ["hello"]) is None
    assert validate_values(TEXT, []) is None


def test_text_regex_must_match():
    r = InputRules(type="TEXT", regex=r"^[A-Z]+-[A-Z]$", multi=False, options=None)
    assert validate_values(r, ["DVFS-A"]) is None
    assert validate_values(r, ["dvfs-a"]) == "REGEX_MISMATCH"


def test_a_value_may_be_at_most_4000_bytes():
    assert validate_values(TEXT, ["a" * 4000]) is None
    assert validate_values(TEXT, ["가" * 1334]) == "TOO_LONG"  # 3 bytes each: 4002 bytes
    assert validate_values(TEXT, ["가" * 1333]) is None


@pytest.mark.parametrize("type_", ["TEXT", "DROPDOWN"])
def test_single_value_types_take_one_value(type_):
    r = InputRules(type=type_, regex=None, multi=False, options=None)
    assert validate_values(r, ["a", "b"]) == "MULTI_NOT_ALLOWED"


def test_single_button_takes_one_value_multi_button_many_without_repeats():
    single = InputRules(type="BUTTON", regex=None, multi=False, options=None)
    multi = InputRules(type="BUTTON", regex=None, multi=True, options=None)
    assert validate_values(single, ["a", "b"]) == "MULTI_NOT_ALLOWED"
    assert validate_values(multi, ["a", "b"]) is None
    assert validate_values(multi, ["a", "a"]) == "DUPLICATE_VALUE"


def test_a_multi_select_dropdown_takes_many_without_repeats():
    multi = InputRules(type="DROPDOWN", regex=None, multi=True, options=None)
    assert validate_values(multi, ["a", "b"]) is None
    assert validate_values(multi, ["a", "a"]) == "DUPLICATE_VALUE"


def test_static_options_limit_the_values():
    r = InputRules(type="DROPDOWN", regex=None, multi=False, options={"PD_MAIN", "PD_AUX"})
    assert validate_values(r, ["PD_MAIN"]) is None
    assert validate_values(r, ["PD_X"]) == "NOT_IN_OPTIONS"


def test_query_options_are_not_checked_here():
    # options=None: the list comes from an ADMIN Query at runtime (checked from P5).
    r = InputRules(type="DROPDOWN", regex=None, multi=False, options=None)
    assert validate_values(r, ["anything"]) is None


def test_checkbox_is_y_or_empty():
    r = InputRules(type="CHECKBOX", regex=None, multi=False, options=None)
    assert validate_values(r, ["Y"]) is None
    assert validate_values(r, []) is None
    assert validate_values(r, ["N"]) == "BAD_CHECKBOX_VALUE"


# --- static defaults -------------------------------------------------------------------------


def test_static_default_values():
    assert static_default(["PD_MAIN"], None) == (["PD_MAIN"], False)


def test_default_values_not_in_the_options_are_dropped_with_a_warning():
    assert static_default(["PD_MAIN", "PD_X"], {"PD_MAIN"}) == (["PD_MAIN"], True)
    assert static_default(["PD_X"], {"PD_MAIN"}) == ([], True)


def test_no_default():
    assert static_default([], None) == ([], False)


def test_values_follow_the_static_option_order():
    assert in_option_order(["C", "A"], ["A", "B", "C"]) == ["A", "C"]


def test_values_not_in_the_options_stay_at_the_end_in_their_order():
    assert in_option_order(["X", "C", "Y"], ["A", "C"]) == ["C", "X", "Y"]
