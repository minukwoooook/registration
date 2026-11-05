from app.engine.version_diff import diff
from app.models.systems import Definition


def d(*sections) -> Definition:
    return Definition.model_validate({"sections": list(sections)})


def sec(key="common", *inputs, name="공통", subcat=None, min_items=0):
    return {
        "sectionKey": key,
        "name": name,
        "subcatType": subcat,
        "minItems": min_items,
        "inputs": list(inputs),
    }


def inp(key, **kw):
    return {"inputKey": key, "type": "TEXT", "label": key, **kw}


def kinds(old, new) -> list[tuple]:
    return [(c.kind, c.section_key, c.input_key) for c in diff(old, new)]


def test_first_version_lists_every_section_and_input_as_added():
    assert kinds(None, d(sec("common", inp("a"), inp("b")))) == [
        ("SECTION_ADDED", "common", None),
        ("INPUT_ADDED", "common", "a"),
        ("INPUT_ADDED", "common", "b"),
    ]


def test_no_change():
    v = d(sec("common", inp("a")))
    assert kinds(v, v) == []


def test_added_and_removed_inputs_and_sections():
    old = d(sec("common", inp("a"), inp("b")), sec("blk", subcat="BLOCK"))
    new = d(sec("common", inp("a"), inp("c")))
    assert kinds(old, new) == [
        ("SECTION_REMOVED", "blk", None),
        ("INPUT_ADDED", "common", "c"),
        ("INPUT_REMOVED", "common", "b"),
    ]


def test_required_attrs_and_options_changes():
    old = d(sec("common", inp("a"), inp("b", attrs=[{"key": "regex", "values": ["x"]}])))
    new = d(
        sec("common", inp("a", required=True), inp("b", attrs=[{"key": "regex", "values": ["y"]}]))
    )
    assert kinds(old, new) == [
        ("REQUIRED_CHANGED", "common", "a"),
        ("ATTRS_CHANGED", "common", "b"),
    ]
    dd = {
        "inputKey": "dd",
        "type": "DROPDOWN",
        "label": "dd",
        "attrs": [{"key": "option_source", "values": ["STATIC"]}],
        "options": [{"value": "A", "label": "a"}],
    }
    dd2 = {**dd, "options": [{"value": "A", "label": "a"}, {"value": "B", "label": "b"}]}
    assert kinds(d(sec("common", dd)), d(sec("common", dd2))) == [
        ("OPTIONS_CHANGED", "common", "dd")
    ]


def test_reuse_changes_but_not_the_read_back_system_name():
    link = {"mode": "LINK", "systemCode": "JIRA", "inputKey": "out"}
    old = d(sec("common", inp("a", reuse=link), inp("b", reuse=link)))
    new = d(
        sec(
            "common",
            inp("a", reuse={**link, "mode": "PREFILL"}),
            inp("b", reuse={**link, "systemName": "Jira"}),
        )
    )
    assert kinds(old, new) == [("REUSE_CHANGED", "common", "a")]


def test_attr_order_does_not_count_as_a_change():
    a = [{"key": "default_source", "values": ["STATIC"]}, {"key": "default_value", "values": ["1"]}]
    old = d(sec("common", inp("a", attrs=a)))
    new = d(sec("common", inp("a", attrs=list(reversed(a)))))
    assert kinds(old, new) == []


def test_display_changes():
    old = d(sec("common", inp("a"), inp("b")))
    new = d(sec("common", inp("b"), inp("a", label="A!"), name="Common"))
    assert kinds(old, new) == [
        ("DISPLAY_CHANGED", "common", None),
        ("DISPLAY_CHANGED", "common", "a"),
        ("DISPLAY_CHANGED", "common", "b"),
    ]


def test_item_guidance_change_is_a_display_change_of_the_section():
    old = d(sec("ud", inp("a"), name="Dashboards", subcat="USER_DEFINED", min_items=1))
    for attr in ("itemLabel", "itemDescription", "itemPlaceholder"):
        new = d({**old.sections[0].model_dump(by_alias=True), attr: "x"})
        assert kinds(old, new) == [("DISPLAY_CHANGED", "ud", None)]


def test_input_group_change_alone():
    old = d(sec("common", inp("a"), inp("b", inputGroup="Env")))
    new = d(sec("common", inp("a"), inp("b", inputGroup="Regression")))
    assert kinds(old, new) == [("INPUT_GROUP_CHANGED", "common", "b")]


def test_moving_an_input_into_an_input_group_also_moves_it():
    old = d(sec("common", inp("a"), inp("b"), inp("c")))
    new = d(sec("common", inp("b"), inp("c"), inp("a", inputGroup="Env")))
    assert kinds(old, new) == [
        ("INPUT_GROUP_CHANGED", "common", "a"),
        ("DISPLAY_CHANGED", "common", "a"),
        ("DISPLAY_CHANGED", "common", "b"),
        ("DISPLAY_CHANGED", "common", "c"),
    ]


def test_min_items_change():
    old = d(sec("blk", subcat="BLOCK", min_items=1))
    new = d(sec("blk", subcat="BLOCK", min_items=2))
    assert kinds(old, new) == [("MIN_ITEMS_CHANGED", "blk", None)]
