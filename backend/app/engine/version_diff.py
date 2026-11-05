"""Change summary between two System definitions (Draft bar, publish response)."""

from app.models.systems import Change, Definition, InputDef, SectionDef

# Report order: section-level first, then inputs; within a kind by Section Key, Input Key.
_ORDER = [
    ("SECTION_ADDED", False), ("SECTION_REMOVED", False), ("MIN_ITEMS_CHANGED", False),
    ("DISPLAY_CHANGED", False), ("INPUT_ADDED", True), ("INPUT_REMOVED", True),
    ("REQUIRED_CHANGED", True), ("ATTRS_CHANGED", True), ("OPTIONS_CHANGED", True),
    ("REUSE_CHANGED", True), ("INPUT_GROUP_CHANGED", True), ("DISPLAY_CHANGED", True),
]  # fmt: skip


def _sections(defn: Definition | None) -> dict[str, tuple[int, SectionDef]]:
    return {s.section_key: (i, s) for i, s in enumerate(defn.sections if defn else [])}


def _inputs(defn: Definition | None) -> dict[str, tuple[int, str, InputDef]]:
    out = {}
    for s in defn.sections if defn else []:
        for i, inp in enumerate(s.inputs):
            out[inp.input_key] = (i, s.section_key, inp)
    return out


def _attrs(inp: InputDef) -> dict[str, tuple[str, ...]]:
    return {a.key: tuple(a.values) for a in inp.attrs}


def _reuse(inp: InputDef) -> tuple | None:
    r = inp.reuse
    return (r.mode, r.system_code, r.input_key) if r else None


def diff(old: Definition | None, new: Definition) -> list[Change]:
    changes: list[Change] = []

    def add(kind: str, section: str | None, inp: str | None = None) -> None:
        changes.append(Change(kind=kind, section_key=section, input_key=inp))

    old_s, new_s = _sections(old), _sections(new)
    for key, (pos, s) in new_s.items():
        if key not in old_s:
            add("SECTION_ADDED", key)
            continue
        old_pos, o = old_s[key]
        if o.min_items != s.min_items:
            add("MIN_ITEMS_CHANGED", key)
        guide = ("item_label", "item_description", "item_placeholder")
        if o.name != s.name or old_pos != pos or any(getattr(o, g) != getattr(s, g) for g in guide):
            add("DISPLAY_CHANGED", key)
    for key in old_s.keys() - new_s.keys():
        add("SECTION_REMOVED", key)

    old_i, new_i = _inputs(old), _inputs(new)
    for key, (pos, sk, inp) in new_i.items():
        if key not in old_i:
            add("INPUT_ADDED", sk, key)
            continue
        old_pos, _, o = old_i[key]
        if o.required != inp.required:
            add("REQUIRED_CHANGED", sk, key)
        if _attrs(o) != _attrs(inp):
            add("ATTRS_CHANGED", sk, key)
        if o.options != inp.options:
            add("OPTIONS_CHANGED", sk, key)
        if _reuse(o) != _reuse(inp):
            add("REUSE_CHANGED", sk, key)
        if o.input_group != inp.input_group:
            add("INPUT_GROUP_CHANGED", sk, key)
        if (o.label, o.description, old_pos) != (inp.label, inp.description, pos):
            add("DISPLAY_CHANGED", sk, key)
    for key in old_i.keys() - new_i.keys():
        add("INPUT_REMOVED", old_i[key][1], key)

    rank = {k: i for i, k in enumerate(_ORDER)}
    return sorted(
        changes,
        key=lambda c: (
            rank[(c.kind, c.input_key is not None)],
            c.section_key or "",
            c.input_key or "",
        ),
    )
