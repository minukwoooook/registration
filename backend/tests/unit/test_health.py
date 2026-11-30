"""Health Check rules without the DB (spec.md → 시스템 현황 (Health Check) 페이지)."""

import pytest

from app.engine.health import cell_state, judge, next_streak, query_failed, should_mail, worst

COLS = ["STATUS", "MESSAGE"]


# --- judging a check query's result ----------------------------------------------------------


def test_no_rows_is_ok():
    assert judge(COLS, []) == ("OK", "No issues")


def test_one_row_is_taken_as_is():
    assert judge(COLS, [["WARN", "곧 만료"]]) == ("WARN", "곧 만료")


def test_status_is_case_insensitive_and_message_may_be_null():
    assert judge(COLS, [["fail", None]]) == ("FAIL", "")


def test_many_rows_take_the_worst_status_and_join_its_messages():
    rows = [["OK", "a"], ["FAIL", "spec 경로 없음"], ["WARN", "b"], ["FAIL", "권한 없음"]]
    assert judge(COLS, rows) == ("FAIL", "spec 경로 없음 / 권한 없음")


def test_column_order_does_not_matter():
    assert judge(["MESSAGE", "X", "STATUS"], [["m", 1, "WARN"]]) == ("WARN", "m")


def test_unknown_status_is_a_failed_query():
    assert judge(COLS, [["OK", "a"], ["ERROR", "b"]]) == (
        "FAIL",
        "Check query failed: Unknown STATUS ERROR",
    )


def test_query_failed_message():
    assert query_failed("TIMEOUT 5000 ms") == ("FAIL", "Check query failed: TIMEOUT 5000 ms")


# --- consecutive FAIL count and mail ---------------------------------------------------------


@pytest.mark.parametrize(
    ("previous", "status", "streak"),
    [(0, "FAIL", 1), (1, "FAIL", 2), (2, "FAIL", 3), (3, "OK", 0), (1, "WARN", 0)],
)
def test_next_streak(previous, status, streak):
    assert next_streak(previous, status) == streak


@pytest.mark.parametrize(("streak", "mail"), [(1, False), (2, True), (3, False), (0, False)])
def test_mail_only_when_the_streak_reaches_two(streak, mail):
    assert should_mail(streak) is mail


# --- heatmap cells ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("reg_status", "checked", "health", "state"),
    [
        ("IN_PROGRESS", True, "FAIL", "ERROR"),
        ("IN_PROGRESS", True, "WARN", "WARNING"),
        ("IN_PROGRESS", True, "OK", "OK"),
        ("IN_PROGRESS", True, None, "OK"),  # not checked yet
        ("IN_PROGRESS", False, "FAIL", "OK"),  # no check (query removed or turned off)
        ("INCOMPLETE", True, "FAIL", "INCOMPLETE"),
        ("DONE", True, "FAIL", "DONE"),
        ("DEACTIVATED", True, "OK", "DEACTIVATED"),
    ],
)
def test_cell_state(reg_status, checked, health, state):
    assert cell_state(reg_status, checked, health) == state


def test_worst_follows_the_cell_priority():
    assert worst(["OK", "DONE", "INCOMPLETE"]) == "INCOMPLETE"
    assert worst(["DEACTIVATED", "WARNING", "ERROR"]) == "ERROR"
    assert worst(["DEACTIVATED", "DONE"]) == "DONE"
