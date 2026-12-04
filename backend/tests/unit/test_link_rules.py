"""Predecessor rules without the DB (spec.md → 선후행 관계, 선행 Input 연결, 순차 등록)."""

import pytest

from app.engine.link_rules import (
    Port,
    PredFacts,
    Resolved,
    compatible,
    creates_cycle,
    next_value,
    plan_order,
    resolve,
)

TEXT = Port("TEXT", False)
DROPDOWN = Port("DROPDOWN", False)
DROPDOWN_N = Port("DROPDOWN", True)
BUTTON1 = Port("BUTTON", False)
BUTTON_N = Port("BUTTON", True)
CHECKBOX = Port("CHECKBOX", False)


@pytest.mark.parametrize(
    ("src", "dst", "ok"),
    [
        (TEXT, TEXT, True),
        (DROPDOWN, DROPDOWN, True),
        (BUTTON_N, BUTTON_N, True),
        (BUTTON1, BUTTON_N, False),  # Button: multi must match
        (BUTTON_N, BUTTON1, False),
        (DROPDOWN, TEXT, True),  # Text takes a Dropdown …
        (BUTTON1, TEXT, True),  # … and a single Button
        (BUTTON_N, TEXT, False),
        (TEXT, DROPDOWN, False),
        (DROPDOWN, BUTTON1, False),
        (DROPDOWN_N, DROPDOWN_N, True),  # Dropdown: multi must match too (P9zzi)
        (DROPDOWN, DROPDOWN_N, False),
        (DROPDOWN_N, DROPDOWN, False),
        (DROPDOWN_N, TEXT, False),  # Text takes only a single Dropdown
        (DROPDOWN_N, BUTTON_N, False),
        (CHECKBOX, CHECKBOX, False),  # Checkbox never links
        (CHECKBOX, TEXT, False),
    ],
)
def test_type_compatibility(src, dst, ok):
    assert compatible(src, dst) is ok


# deps: successor -> its predecessors
def test_a_new_predecessor_that_depends_on_the_system_is_a_cycle():
    deps = {2: {1}, 3: {2}}  # 1 → 2 → 3
    assert creates_cycle(deps, 1, {3}) is True
    assert creates_cycle(deps, 3, {1}) is False


def test_the_system_itself_is_a_cycle():
    assert creates_cycle({}, 1, {1}) is True


def test_the_new_list_replaces_the_old_one():
    deps = {1: {3}, 3: {2}}  # 2 → 3 → 1
    assert creates_cycle(deps, 3, {1}) is True  # 1 already follows 3
    assert creates_cycle({1: set(), 3: {1}}, 3, {2}) is False  # 3's old list does not count


def test_plan_lists_unregistered_ancestors_in_order_then_the_target():
    preds = {"B": ["A"], "A": ["Z"], "Z": []}
    assert plan_order("B", preds, registered=set()) == ["Z", "A", "B"]


def test_plan_goes_past_a_registered_predecessor():
    preds = {"B": ["A"], "A": ["Z"], "Z": []}
    assert plan_order("B", preds, registered={"A"}) == ["Z", "B"]


# --- resolving a predecessor value -----------------------------------------------------------
# spec.md → 어느 선행 Registration인가, Section 조합, 연결 끊김

PRED = PredFacts(
    deactivated=False,
    sources={"out": False, "spec": True},  # out: common Section, spec: an Item Section
    cells={("out", None): ["/a", "/b"], ("spec", "CPU"): ["cpu.yaml"]},
)
OFF = PredFacts(True, PRED.sources, PRED.cells)
WITHOUT_SOURCE = PredFacts(False, {"spec": True}, PRED.cells)


@pytest.mark.parametrize(
    ("pred", "listed", "key", "item", "expected"),
    [
        (PRED, True, "out", None, Resolved(["/a", "/b"], None)),  # 공통 → 공통, order kept
        (PRED, True, "out", "NPU", Resolved(["/a", "/b"], None)),  # 공통 → Item: every Item
        (PRED, True, "spec", "CPU", Resolved(["cpu.yaml"], None)),  # Item → Item by name
        (PRED, True, "spec", "NPU", Resolved([], "PRED_EMPTY")),  # no such Item: no value
        (None, True, "out", None, Resolved(None, "PRED_EMPTY")),  # no predecessor Registration
        (OFF, True, "out", None, Resolved(None, "PRED_DEACTIVATED")),
        (PRED, False, "out", None, Resolved(None, "PRED_EMPTY")),  # left the predecessor list
        (WITHOUT_SOURCE, True, "out", None, Resolved(None, "PRED_EMPTY")),  # not in its version
    ],
)
def test_resolve(pred, listed, key, item, expected):
    assert resolve(pred, listed, key, item) == expected


@pytest.mark.parametrize(
    ("mode", "current", "resolved", "expected"),
    [
        ("LINK", [], Resolved(["x"], None), ["x"]),
        ("LINK", ["old"], Resolved(["x"], None), ["x"]),  # Link follows
        ("LINK", ["x"], Resolved(["x"], None), None),  # nothing to write
        ("LINK", ["x"], Resolved([], "PRED_EMPTY"), []),  # follows an emptied predecessor
        ("LINK", ["x"], Resolved(None, "PRED_DEACTIVATED"), None),  # broken: kept
        ("PREFILL", [], Resolved(["x"], None), ["x"]),  # empty cell: copied
        ("PREFILL", ["mine"], Resolved(["x"], None), None),  # never overwritten
        ("PREFILL", [], Resolved([], "PRED_EMPTY"), None),
        ("PREFILL", [], Resolved(None, "PRED_EMPTY"), None),
    ],
)
def test_next_value(mode, current, resolved, expected):
    assert next_value(mode, current, resolved) == expected


def test_plan_keeps_a_diamond_once_and_in_order():
    preds = {"D": ["B", "C"], "B": ["A"], "C": ["A"], "A": []}
    order = plan_order("D", preds, registered=set())
    assert order[0] == "A" and order[-1] == "D" and sorted(order[1:3]) == ["B", "C"]
    assert len(order) == 4
