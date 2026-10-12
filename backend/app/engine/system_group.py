"""System Group names (spec.md → 시스템 관리). A group is just a name on the System."""

# The filter value for Systems without a group; it can never be a group name.
UNCLASSIFIED = "__NONE__"

_MAX_BYTES = 100  # SYS_SYSTEM.SYSTEM_GROUP VARCHAR2(100), byte semantics


def clean_group(raw: str) -> str:
    """The name to store: trimmed, case kept. ValueError when it cannot be a group."""
    name = raw.strip()
    if not name:
        raise ValueError("System Group이 비어 있습니다")
    if len(name.encode("utf-8")) > _MAX_BYTES:
        raise ValueError("System Group은 UTF-8 100바이트 이내여야 합니다")
    if name == UNCLASSIFIED:
        raise ValueError(f"{UNCLASSIFIED}는 쓸 수 없는 System Group입니다")
    return name


def in_group(system_group: str | None, selected: str) -> bool:
    """The System Group filter (`systemGroup=`): an exact name, or UNCLASSIFIED for none."""
    if selected == UNCLASSIFIED:
        return system_group is None
    return system_group == selected
