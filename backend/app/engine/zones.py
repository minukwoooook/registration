"""The zones of the input form (spec.md → 입력 폼, ADR-0031, ADR-0047): Common → Input Groups →
Item Sections, each with its Inputs, zones without Inputs left out (as the PM screen draws them,
frontend zonesOf). The owner view's INPUT_GROUP_NAME and the external API's groups use these
names. Pure function."""

from dataclasses import dataclass

from app.models.systems import COMMON_SECTION_NAME, Definition


@dataclass(frozen=True)
class Zone:
    name: str
    section_key: str
    subcat_type: str | None  # None = Common or an Input Group (values entered once)
    input_keys: tuple[str, ...]


def zones_of(defn: Definition) -> list[Zone]:
    zones: list[Zone] = []
    for s in defn.sections:
        if s.subcat_type is not None:
            continue
        groups: dict[str, list[str]] = {}
        for i in s.inputs:
            if i.input_group:
                groups.setdefault(i.input_group, []).append(i.input_key)
        # A fixed name: an old version may still carry a renamed common Section.
        ungrouped = tuple(i.input_key for i in s.inputs if not i.input_group)
        zones.append(Zone(COMMON_SECTION_NAME, s.section_key, None, ungrouped))
        zones += [Zone(g, s.section_key, None, tuple(keys)) for g, keys in groups.items()]
    zones += [
        Zone(s.name, s.section_key, s.subcat_type, tuple(i.input_key for i in s.inputs))
        for s in defn.sections
        if s.subcat_type is not None
    ]
    return [z for z in zones if z.input_keys]
