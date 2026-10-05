from app.engine.compare import RegValues, RowDef, compare

COMMON = RowDef("common", "Common", False, "jira", "Jira", True)
POWER = RowDef("common", "Common", False, "pd", "Power", False)
SPEC = RowDef("block", "Block", True, "spec", "Spec", True)


def reg(reg_id, keys, cells=None, items=None, version_no=1) -> RegValues:
    return RegValues(reg_id, version_no, frozenset(keys), items or {}, cells or {})


def _cells(row):
    return {rid: (c.values, c.absent, c.diff) for rid, c in row.cells.items()}


def test_values_that_differ_from_the_base_are_marked():
    a = reg(1, {"jira"}, {("jira", None): (["A"], "USER")})
    b = reg(2, {"jira"}, {("jira", None): (["B"], "USER")})
    c = reg(3, {"jira"}, {("jira", None): (["A"], "COPY")})
    (row,) = compare([COMMON], [a, b, c], base=1)
    assert (row.input_key, row.item, row.label) == ("jira", None, "Jira")
    assert _cells(row) == {1: (["A"], None, False), 2: (["B"], None, True), 3: (["A"], None, False)}
    assert row.cells[3].source == "COPY"


def test_a_different_base_flips_the_marks():
    a = reg(1, {"jira"}, {("jira", None): (["A"], "USER")})
    b = reg(2, {"jira"}, {("jira", None): (["B"], "USER")})
    (row,) = compare([COMMON], [a, b], base=2)
    assert _cells(row) == {1: (["A"], None, True), 2: (["B"], None, False)}


def test_multiple_values_compare_regardless_of_order():
    a = reg(1, {"jira"}, {("jira", None): (["x", "y"], "USER")})
    b = reg(2, {"jira"}, {("jira", None): (["y", "x"], "USER")})
    (row,) = compare([COMMON], [a, b], base=1)
    assert row.cells[2].diff is False


def test_an_input_missing_from_a_version_is_absent_and_different():
    a = reg(1, {"jira"}, version_no=2)
    b = reg(2, {"jira", "pd"}, {("pd", None): (["PD"], "DEFAULT")}, version_no=3)
    _, row = compare([COMMON, POWER], [a, b], base=1)
    assert row.cells[1].absent == "NOT_IN_VERSION"
    assert row.cells[1].version_no == 2
    assert _cells(row)[2] == (["PD"], None, True)


def test_empty_cells_are_equal_to_each_other():
    (row,) = compare([COMMON], [reg(1, {"jira"}), reg(2, {"jira"})], base=1)
    assert _cells(row) == {1: ([], None, False), 2: ([], None, False)}


def test_items_are_matched_by_name_and_a_missing_item_is_absent():
    a = reg(1, {"spec"}, {("spec", "CPU"): (["/a"], "USER")}, {"block": ["CPU"]})
    b = reg(
        2,
        {"spec"},
        {("spec", "CPU"): (["/a"], "USER"), ("spec", "NPU"): (["/n"], "USER")},
        {"block": ["CPU", "NPU"]},
    )
    cpu, npu = compare([SPEC], [a, b], base=1)
    assert (cpu.item, npu.item) == ("CPU", "NPU")
    assert _cells(cpu) == {1: (["/a"], None, False), 2: (["/a"], None, False)}
    assert _cells(npu) == {1: ([], "NO_ITEM", False), 2: (["/n"], None, True)}


def test_item_rows_are_grouped_by_item_then_input():
    mods = RowDef("block", "Block", True, "mods", "Mods", False)
    a = reg(1, {"spec", "mods"}, items={"block": ["CPU", "GPU"]})
    rows = compare([SPEC, mods], [a, a], base=1)
    assert [(r.item, r.input_key) for r in rows] == [
        ("CPU", "spec"),
        ("CPU", "mods"),
        ("GPU", "spec"),
        ("GPU", "mods"),
    ]


def test_an_item_section_without_items_has_no_rows():
    assert compare([SPEC], [reg(1, {"spec"}), reg(2, {"spec"})], base=1) == []
