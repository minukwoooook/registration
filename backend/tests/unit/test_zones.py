from app.engine.zones import Zone, zones_of
from app.models.systems import Definition, InputDef, InputType, SectionDef


def _in(key: str, group: str | None = None) -> InputDef:
    return InputDef(input_key=key, type=InputType.TEXT, label=key, input_group=group)


def _sec(key: str, *inputs: InputDef, subcat: str | None = None, name: str | None = None):
    return SectionDef(section_key=key, name=name or key, subcat_type=subcat, inputs=list(inputs))


def test_common_then_input_groups_in_input_order_then_item_sections_in_section_order():
    defn = Definition(
        sections=[
            _sec("sui", _in("path"), subcat="USER_DEFINED", name="Suites"),
            _sec("common", _in("a"), _in("e1", "Env"), _in("r1", "Reg"), _in("r2", "Reg")),
            _sec("blk", _in("spec"), subcat="BLOCK", name="Parts"),
        ]
    )
    assert zones_of(defn) == [
        Zone("Common", "common", None, ("a",)),
        Zone("Env", "common", None, ("e1",)),
        Zone("Reg", "common", None, ("r1", "r2")),
        Zone("Suites", "sui", "USER_DEFINED", ("path",)),
        Zone("Parts", "blk", "BLOCK", ("spec",)),
    ]


def test_zones_without_inputs_are_left_out():
    defn = Definition(
        sections=[
            _sec("common", _in("r1", "Reg")),  # no ungrouped Input: no Common
            _sec("emp", subcat="USER_DEFINED", name="Empty"),
        ]
    )
    assert zones_of(defn) == [Zone("Reg", "common", None, ("r1",))]


def test_the_common_zone_is_called_common_whatever_the_section_name():
    defn = Definition(sections=[_sec("common", _in("a"), name="공통")])
    assert zones_of(defn) == [Zone("Common", "common", None, ("a",))]


def test_no_sections_no_zones():
    assert zones_of(Definition()) == []
