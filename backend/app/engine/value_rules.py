"""Checks on saved values and static defaults (pure).

Format errors block the save (400); a missing required value does not (spec.md → 저장과 동시 편집).
Options from an ADMIN Query are checked at runtime from P5; here only static options.
"""

import re
from dataclasses import dataclass

MAX_BYTES = 4000  # REG_VALUE.VALUE_TEXT VARCHAR2(4000 BYTE)


@dataclass(frozen=True)
class InputRules:
    type: str  # TEXT / DROPDOWN / BUTTON / CHECKBOX
    regex: str | None
    multi: bool  # a multi-select Dropdown or Button (InputDef.takes_many)
    options: set[str] | None  # static options; None when the list comes from a query


def clean_values(values: list[str]) -> list[str]:
    """Blank entries are dropped, so [] (or [""]) clears the cell."""
    return [v for v in values if v.strip()]


def validate_values(rules: InputRules, values: list[str]) -> str | None:
    """The reason the values cannot be saved, or None."""
    if rules.type == "CHECKBOX":
        return None if values in ([], ["Y"]) else "BAD_CHECKBOX_VALUE"
    if len(values) > 1 and not rules.multi:
        return "MULTI_NOT_ALLOWED"
    if len(values) != len(set(values)):
        return "DUPLICATE_VALUE"
    for v in values:
        if len(v.encode("utf-8")) > MAX_BYTES:
            return "TOO_LONG"
        if rules.regex and not re.search(rules.regex, v):
            return "REGEX_MISMATCH"
        if rules.options is not None and v not in rules.options:
            return "NOT_IN_OPTIONS"
    return None


def in_option_order(values: list[str], options: list[str]) -> list[str]:
    """Values in the static option order; any not in the options keep their order at the end
    (spec.md → 다중 선택 값의 순서)."""
    listed = [o for o in options if o in values]
    return listed + [v for v in values if v not in options]


def static_default(values: list[str], options: set[str] | None) -> tuple[list[str], bool]:
    """(values to fill, whether some were dropped for not being in the static options)."""
    if options is None:
        return list(values), False
    kept = [v for v in values if v in options]
    return kept, len(kept) != len(values)
