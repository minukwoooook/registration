"""System Group names (spec.md → 시스템 관리, api.md → POST /admin/systems)."""

import pytest

from app.engine.system_group import UNCLASSIFIED, clean_group, in_group


def test_surrounding_spaces_are_dropped_and_case_is_kept():
    assert clean_group("  Infra ") == "Infra"
    assert clean_group("infra") == "infra"
    assert clean_group("\t인프라 팀\n") == "인프라 팀"


@pytest.mark.parametrize("raw", ["", "   ", "\t\n"])
def test_a_blank_name_is_refused(raw):
    with pytest.raises(ValueError, match="비어"):
        clean_group(raw)


def test_the_limit_is_100_utf8_bytes_after_trimming():
    assert clean_group("a" * 100) == "a" * 100
    assert clean_group(" " + "가" * 33 + " ") == "가" * 33  # 99 bytes
    with pytest.raises(ValueError, match="100바이트"):
        clean_group("a" * 101)
    with pytest.raises(ValueError, match="100바이트"):
        clean_group("가" * 34)  # 102 bytes


def test_the_unclassified_filter_value_is_reserved():
    assert UNCLASSIFIED == "__NONE__"
    with pytest.raises(ValueError, match="__NONE__"):
        clean_group(" __NONE__ ")
    assert clean_group("__none__") == "__none__"  # only the exact value is reserved


def test_a_group_filter_matches_the_exact_name():
    assert in_group("Infra", "Infra")
    assert not in_group("infra", "Infra")  # case-only differences are other groups
    assert not in_group(None, "Infra")


def test_the_unclassified_filter_matches_systems_without_a_group():
    assert in_group(None, UNCLASSIFIED)
    assert not in_group("Infra", UNCLASSIFIED)
