"""Project rules without a DB: Revision names, display names, ERP differences."""

import pytest

from app.engine.project_rules import ERP_FIELDS, display_name, erp_diff, normalize_revision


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
    "plmProjectCode": "PPC-77",
}


def test_no_difference_when_the_values_match():
    assert erp_diff(OURS, dict(OURS)) == []


def test_lists_each_field_that_differs():
    erp = {**OURS, "plmName": "A-Chip Platform v2", "plmProjectCode": None}
    assert erp_diff(OURS, erp) == [
        {"field": "plmName", "ours": "A-Chip Platform", "erp": "A-Chip Platform v2"},
        {"field": "plmProjectCode", "ours": "PPC-77", "erp": None},
    ]


def test_no_erp_record_means_nothing_to_compare():
    assert erp_diff(OURS, None) == []


def test_compared_fields():
    # The PLM code links our Project to its ERP row, so it is not compared (ADR-0025).
    assert ERP_FIELDS == ("projectName", "plmName", "productType", "plmProjectCode")
