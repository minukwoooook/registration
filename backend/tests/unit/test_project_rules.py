"""Project rules without a DB: Revision names, display names, ERP differences."""

from datetime import date

import pytest

from app.engine.project_rules import (
    ERP_FIELDS,
    LOCKED_FIELDS,
    close_due,
    display_name,
    erp_diff,
    locked_changes,
    normalize_revision,
)


@pytest.mark.parametrize(
    ("raw", "normalized"),
    [("evt 1", "EVT1"), ("Evt 1", "EVT1"), (" es\t1 ", "ES1"), ("EVT0", "EVT0"), ("r 1 a", "R1A")],
)
def test_revision_names_are_upper_cased_without_spaces(raw, normalized):
    assert normalize_revision(raw) == normalized


def test_blank_revision_name_is_rejected():
    with pytest.raises(ValueError):
        normalize_revision("  ")


def test_display_name_uses_the_viewer_team_alias():
    aliases = {"VERIFY": "A칩"}
    assert display_name("A-Chip", aliases, "VERIFY") == "A칩"
    assert display_name("A-Chip", aliases, "SOC_DEV") == "A-Chip"
    assert display_name("A-Chip", {}, None) == "A-Chip"


OURS = {
    "projectName": "A-Chip",
    "plmCode": "PLM-0012",
    "plmName": "A-Chip Platform",
    "productType": "SOC",
}


def test_no_difference_when_the_values_match():
    assert erp_diff(OURS, dict(OURS)) == []


def test_lists_each_field_that_differs():
    erp = {**OURS, "plmName": None, "productType": "SENSOR"}
    assert erp_diff(OURS, erp) == [
        {"field": "plmName", "ours": "A-Chip Platform", "erp": None},
        {"field": "productType", "ours": "SOC", "erp": "SENSOR"},
    ]


def test_no_erp_record_means_nothing_to_compare():
    assert erp_diff(OURS, None) == []


def test_compared_fields():
    # The PLM code links our Project to its ERP row, so it is not compared (ADR-0025).
    # The NickName is ours, not the company's (ADR-0027).
    assert ERP_FIELDS == ("plmName", "productType", "praDate")


def test_locked_fields():
    assert LOCKED_FIELDS == ("productType", "plmName", "plmCode")


def test_pra_date_differs_only_when_the_erp_row_has_one():
    ours = {**OURS, "praDate": date(2026, 12, 1)}
    assert erp_diff(ours, {**ours, "praDate": None}) == []
    assert erp_diff(ours, {**ours, "praDate": date(2026, 12, 15)}) == [
        {"field": "praDate", "ours": date(2026, 12, 1), "erp": date(2026, 12, 15)}
    ]


def test_pra_date_is_never_locked():
    ours = {**OURS, "praDate": date(2026, 12, 1)}
    erp = {**ours, "praDate": date(2026, 12, 15)}
    assert locked_changes(ours, {"praDate": date(2027, 1, 1)}, erp) == []


def test_changing_a_value_the_erp_row_has_is_locked():
    new = {"plmName": "mine", "plmCode": "PLM-9", "projectName": "은하"}
    assert locked_changes(OURS, new, dict(OURS)) == ["plmName", "plmCode"]


def test_unchanged_values_are_not_locked_even_when_the_erp_row_moved_on():
    erp = {**OURS, "plmName": "A-Chip Platform v2"}
    assert locked_changes(OURS, {"plmName": "A-Chip Platform"}, erp) == []


def test_a_value_empty_in_the_erp_row_can_be_typed():
    erp = {**OURS, "plmName": None, "productType": ""}
    assert locked_changes(OURS, {"plmName": "mine", "productType": "SENSOR"}, erp) == []


def test_nothing_is_locked_without_a_linked_erp_row():
    assert locked_changes(OURS, {"plmCode": "PLM-FIXED", "plmName": "x"}, None) == []


# --- automatic close (spec.md → Project Status, ADR-0049) -----------------------------------


@pytest.mark.parametrize(
    ("pra", "day_before", "first_day"),
    [
        (date(2025, 9, 1), date(2025, 9, 30), date(2025, 10, 1)),
        (date(2025, 10, 1), date(2025, 10, 30), date(2025, 10, 31)),  # a 31-day month
        (date(2026, 1, 31), date(2026, 3, 1), date(2026, 3, 2)),  # over February
        (date(2028, 1, 31), date(2028, 2, 29), date(2028, 3, 1)),  # leap year
        (date(2025, 12, 31), date(2026, 1, 29), date(2026, 1, 30)),  # over the year end
    ],
)
def test_a_project_is_due_30_days_after_its_pra_date(pra, day_before, first_day):
    assert not close_due(pra, day_before)
    assert close_due(pra, first_day)
    assert close_due(pra, date(2030, 1, 1))


def test_no_pra_date_is_never_due():
    assert not close_due(None, date(2030, 1, 1))
