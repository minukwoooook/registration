"""Sync trigger and fingerprint (spec.md → Sync Query → 트리거)."""

import pytest

from app.engine.sync_rules import fail_mail, fingerprint, request_event, sync_binds, sync_state

CELLS = {("spec", None): ["A"], ("path", "B1"): ["/p"], ("opts", None): ["x", "y"]}
ITEMS = {"block": ["B1", "B2"]}


def test_a_fingerprint_is_a_sha256_hex():
    fp = fingerprint("PRJ1", "EVT1", CELLS, ITEMS)
    assert len(fp) == 64 and int(fp, 16) >= 0


def test_the_order_the_cells_come_in_does_not_matter():
    reordered = dict(reversed(list(CELLS.items())))
    assert fingerprint("PRJ1", "EVT1", reordered, ITEMS) == fingerprint(
        "PRJ1", "EVT1", CELLS, ITEMS
    )


def test_an_empty_cell_or_section_is_the_same_as_none():
    with_empty = {**CELLS, ("memo", None): []}
    assert fingerprint("PRJ1", None, with_empty, ITEMS) == fingerprint("PRJ1", None, CELLS, ITEMS)
    more = {**ITEMS, "other": []}
    assert fingerprint("PRJ1", None, CELLS, more) == fingerprint("PRJ1", None, CELLS, ITEMS)


@pytest.mark.parametrize(
    "args",
    [
        ("PRJ2", "EVT1", CELLS, ITEMS),
        ("PRJ1", "EVT2", CELLS, ITEMS),
        ("PRJ1", None, CELLS, ITEMS),
        ("PRJ1", "EVT1", {**CELLS, ("spec", None): ["B"]}, ITEMS),
        ("PRJ1", "EVT1", {**CELLS, ("opts", None): ["y", "x"]}, ITEMS),
        ("PRJ1", "EVT1", CELLS, {"block": ["B2", "B1"]}),
        ("PRJ1", "EVT1", CELLS, {"block": ["B1"]}),
    ],
)
def test_every_bindable_value_and_the_item_order_change_it(args):
    assert fingerprint(*args) != fingerprint("PRJ1", "EVT1", CELLS, ITEMS)


@pytest.mark.parametrize(
    ("created", "before", "after", "old_fp", "new_fp", "event"),
    [
        (True, None, "IN_PROGRESS", None, "f", "REGISTERED"),
        (False, "INCOMPLETE", "IN_PROGRESS", "f", "f", "REGISTERED"),
        (False, "DONE", "IN_PROGRESS", "f", "f", "REGISTERED"),
        (False, "DEACTIVATED", "IN_PROGRESS", "f", "f", "REGISTERED"),
        (False, "IN_PROGRESS", "IN_PROGRESS", "f", "g", "CHANGED"),
        (False, "IN_PROGRESS", "IN_PROGRESS", None, "g", "CHANGED"),
        (False, "IN_PROGRESS", "IN_PROGRESS", "f", "f", None),
        (False, "IN_PROGRESS", "INCOMPLETE", "f", "g", None),
        (False, "INCOMPLETE", "INCOMPLETE", "f", "g", None),
        (True, None, "INCOMPLETE", None, "f", None),
    ],
)
def test_request_event(created, before, after, old_fp, new_fp, event):
    assert request_event(created, before, after, old_fp, new_fp) == event


def test_once_per_registration_binds_the_common_cells_and_joins_multiple_values():
    assert sync_binds("PRJ1", "EVT1", CELLS) == {
        "project_code": "PRJ1",
        "revision": "EVT1",
        "item_name": None,
        "in_spec": "A",
        "in_opts": "x,y",
    }


def test_per_item_binds_that_items_cells_as_well():
    cells = {**CELLS, ("path", "B2"): ["/q"]}
    got = sync_binds("PRJ1", None, cells, "B2")
    assert (got["item_name"], got["in_path"], got["in_spec"]) == ("B2", "/q", "A")
    assert "in_path" not in sync_binds("PRJ1", None, cells, "B3")


def test_a_fail_mail_counts_every_failure_and_lists_up_to_fifty():
    lines = [f"line {n}" for n in range(52)]
    subject, body = fail_mail("Sys A", lines, "https://x/admin/systems/1?tab=sync&result=fail")
    assert subject == "[Sync 실패] Sys A · 52건"
    assert "line 49" in body and "line 50" not in body
    assert "외 2건" in body
    assert body.rstrip().endswith("https://x/admin/systems/1?tab=sync&result=fail")


def test_a_short_fail_mail_has_no_remainder():
    _, body = fail_mail("Sys A", ["only"], "L")
    assert "only" in body and "외" not in body


@pytest.mark.parametrize(
    ("req", "done", "failed", "last", "expected"),
    [
        (0, 0, False, None, None),  # only the baseline of turning Sync on
        (1, 0, False, None, "PENDING"),
        (2, 1, False, "FAIL", "PENDING"),  # waiting for a retry
        (2, 1, False, "RUNNING", "RUNNING"),
        (1, 1, False, "OK", "DONE"),
        (1, 1, False, "SKIPPED", "SKIPPED"),
        (1, 0, True, "FAIL", "FAILED"),
        (1, 1, False, "RUNNING", "RUNNING"),  # a run of a request already applied by another
    ],
)
def test_the_sync_state_of_a_registration(req, done, failed, last, expected):
    assert sync_state(req, done, failed, last) == expected
