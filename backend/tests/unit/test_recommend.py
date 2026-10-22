"""Recommendation and Milestone alarm rules without the DB (spec.md → 추천, Milestone 알람)."""

from datetime import date, timedelta

import pytest

from app.engine.recommend import (
    ProjectFacts,
    Reason,
    RuleFacts,
    SystemFacts,
    alarm_for,
    close_suggested,
    days_left,
    mail_step,
    merge,
    next_send,
    recommend,
)

TODAY = date(2026, 10, 2)


def d(n: int) -> date:
    """The date n days after TODAY."""
    return TODAY + timedelta(days=n)


# --- alarm steps -----------------------------------------------------------------------------


def test_days_left_counts_calendar_days():
    assert days_left(d(14), TODAY) == 14
    assert days_left(d(-3), TODAY) == -3


@pytest.mark.parametrize(
    ("remaining", "step"),
    [
        (31, None),  # before the first step
        (30, 30),
        (20, 30),
        (14, 14),
        (10, 14),  # the smallest N with remaining <= N
        (7, 7),
        (0, 7),  # Milestone day itself still sends
        (-1, None),  # Milestone passed: no more mail
    ],
)
def test_mail_step_is_the_smallest_reached_n(remaining, step):
    assert mail_step(d(remaining), (30, 14, 7), TODAY) == step


def test_next_send_is_today_while_the_current_step_is_unsent():
    assert next_send(d(10), (30, 14, 7), TODAY, sent=set()) == (TODAY, 14)


def test_next_send_moves_to_the_next_step_once_sent():
    assert next_send(d(10), (30, 14, 7), TODAY, sent={14}) == (d(3), 7)


def test_next_send_before_any_step():
    assert next_send(d(40), (30, 14, 7), TODAY, sent=set()) == (d(10), 30)


def test_next_send_none_after_the_last_step_or_milestone():
    assert next_send(d(5), (30, 14, 7), TODAY, sent={7}) is None
    assert next_send(d(-1), (30, 14, 7), TODAY, sent=set()) is None


# --- facts helpers ---------------------------------------------------------------------------

P1 = SystemFacts(1, "JIRA", "P")
PR3 = SystemFacts(3, "DVFS", "PR")
PR7 = SystemFacts(7, "Perf", "PR")
PR11 = SystemFacts(11, "PowerSim", "PR")
P9 = SystemFacts(9, "LibMgr", "P")


def systems(*ss: SystemFacts) -> dict[int, SystemFacts]:
    return {s.id: s for s in ss}


def project(registrations=None, revisions=(4, 5), milestones=None, closed=False) -> ProjectFacts:
    return ProjectFacts(
        product_type="SOC",
        closed=closed,
        revisions=list(revisions),
        registrations=registrations or {},
        milestones=milestones or {},
    )


def run(p: ProjectFacts, ss, *, defaults=(), preds=None, rules=()):
    return recommend(p, ss, set(defaults), preds or {}, list(rules), TODAY)


# --- default Systems -------------------------------------------------------------------------


def test_missing_p_default_is_recommended_at_project_level():
    got = run(project(), systems(P9), defaults=[9])
    assert got == {(9, None): ([Reason("DEFAULT_SYSTEM")], None)}


def test_missing_pr_default_is_recommended_in_each_revision_without_it():
    got = run(project({(3, 4): "IN_PROGRESS"}), systems(PR3), defaults=[3])
    assert set(got) == {(3, 5)}


def test_registered_default_is_not_recommended_even_deactivated():
    got = run(project({(9, None): "DEACTIVATED"}), systems(P9), defaults=[9])
    assert got == {}


def test_unpublished_or_unused_system_is_never_recommended():
    ss = {9: SystemFacts(9, "LibMgr", "P", published=False), 1: SystemFacts(1, "J", "P", use=False)}
    assert run(project(), ss, defaults=[9, 1]) == {}


def test_closed_project_gets_no_recommendation():
    assert run(project(closed=True), systems(P9), defaults=[9]) == {}


def test_pr_default_without_revisions_is_not_recommended():
    assert run(project(revisions=()), systems(PR3), defaults=[3]) == {}


# --- missing predecessors (spec.md → 추천 3번) -----------------------------------------------


def pred_missing(*successors: str) -> Reason:
    return Reason("PREDECESSOR_OF_REGISTERED", successors=successors)


def test_p_predecessor_of_a_registered_p_is_recommended_at_project_level():
    got = run(project({(9, None): "IN_PROGRESS"}), systems(P1, P9), preds={9: [1]})
    assert got == {(1, None): ([pred_missing("LibMgr")], None)}


def test_pr_predecessor_of_a_registered_pr_only_in_the_successors_revision():
    got = run(project({(7, 4): "INCOMPLETE"}), systems(PR3, PR7), preds={7: [3]})
    assert got == {(3, 4): ([pred_missing("Perf")], None)}


def test_p_predecessor_of_a_pr_registered_in_any_revision_once_at_project_level():
    p = project({(3, 4): "IN_PROGRESS", (3, 5): "INCOMPLETE"})
    got = run(p, systems(P1, PR3), preds={3: [1]})
    assert got == {(1, None): ([pred_missing("DVFS")], None)}


def test_only_the_direct_predecessor_is_recommended():
    p = project({(11, 4): "IN_PROGRESS"})
    got = run(p, systems(PR3, PR7, PR11), preds={7: [3], 11: [7]})
    assert set(got) == {(7, 4)}


def test_a_registered_predecessor_recommends_no_successor():
    p = project({(1, None): "IN_PROGRESS", (3, 4): "IN_PROGRESS"})
    assert run(p, systems(P1, P9, PR3, PR7), preds={9: [1], 7: [3]}) == {}


def test_a_deactivated_predecessor_counts_as_registered():
    p = project({(9, None): "IN_PROGRESS", (1, None): "DEACTIVATED"})
    assert run(p, systems(P1, P9), preds={9: [1]}) == {}


@pytest.mark.parametrize("status", ["DONE", "DEACTIVATED"])
def test_a_finished_pr_successor_asks_for_no_predecessor(status):
    assert run(project({(7, 4): status}), systems(PR3, PR7), preds={7: [3]}) == {}


def test_an_unregistrable_p_predecessor_is_not_asked():
    jira = SystemFacts(1, "JIRA", "P", published=False)
    assert run(project({(9, None): "IN_PROGRESS"}), systems(jira, P9), preds={9: [1]}) == {}


def test_reasons_are_merged_per_cell():
    p = project({(7, 4): "IN_PROGRESS", (11, 4): "IN_PROGRESS"}, revisions=(4,))
    got = run(p, systems(PR3, PR7, PR11), defaults=[3], preds={7: [3], 11: [3]})
    reasons, _ = got[(3, 4)]
    assert reasons == [Reason("DEFAULT_SYSTEM"), pred_missing("Perf", "PowerSim")]


# --- PR predecessor → P successor (spec.md → PR 선행 → P 후행) --------------------------------


def test_pr_predecessor_of_a_registered_p_is_recommended_where_it_is_missing():
    p = project({(9, None): "IN_PROGRESS", (3, 4): "DEACTIVATED"})
    got = run(p, systems(PR3, P9), preds={9: [3]})
    assert got == {(3, 5): ([Reason("PREDECESSOR_OF_REGISTERED", successors=("LibMgr",))], None)}


@pytest.mark.parametrize("status", ["DONE", "DEACTIVATED"])
def test_a_finished_p_successor_asks_for_no_predecessor(status):
    assert run(project({(9, None): status}), systems(PR3, P9), preds={9: [3]}) == {}


def test_an_unregistrable_pr_predecessor_is_not_asked():
    pom = SystemFacts(3, "DVFS", "PR", use=False)
    assert run(project({(9, None): "IN_PROGRESS"}), systems(pom, P9), preds={9: [3]}) == {}


# --- alarms ----------------------------------------------------------------------------------

RULE7 = RuleFacts(rule_id=70, system_id=7, milestone="ML2", days=(30, 14, 7))


def test_alarm_due_recommends_the_unregistered_pr_cell():
    p = project(milestones={5: {"ML2": d(10)}, 4: {"ML2": d(100)}})
    got = run(p, systems(PR7), rules=[RULE7])
    assert got == {
        (7, 5): (
            [Reason("ALARM_DUE", milestone="ML2", days_left=10, milestone_date=d(10))],
            10,
        )
    }


def test_alarm_past_milestone_stays_recommended_with_negative_days():
    p = project(milestones={5: {"ML2": d(-3)}})
    assert run(p, systems(PR7), rules=[RULE7])[(7, 5)][1] == -3


def test_alarm_not_due_yet_is_no_reason():
    p = project(milestones={5: {"ML2": d(31)}})
    assert run(p, systems(PR7), rules=[RULE7]) == {}


def test_alarm_without_erp_milestone_is_no_reason():
    p = project(milestones={5: {"ML1": d(1)}})
    assert run(p, systems(PR7), rules=[RULE7]) == {}


def test_p_system_alarm_uses_the_earliest_revision_milestone():
    rule = RuleFacts(rule_id=1, system_id=9, milestone="ML2", days=(14,))
    p = project(milestones={4: {"ML2": d(40)}, 5: {"ML2": d(12)}})
    reasons, left = run(p, systems(P9), rules=[rule])[(9, None)]
    assert left == 12
    assert reasons[0].milestone_date == d(12)


def test_p_system_alarm_needs_a_revision():
    rule = RuleFacts(rule_id=1, system_id=9, milestone="ML2", days=(14,))
    assert run(project(revisions=()), systems(P9), rules=[rule]) == {}


def test_alarm_for_reports_the_smallest_days_left_of_the_rules():
    other = RuleFacts(rule_id=71, system_id=7, milestone="ML3", days=(30,))
    p = project(milestones={5: {"ML2": d(10), "ML3": d(20)}})
    assert alarm_for(p, PR7, 5, [RULE7, other], TODAY) == ("ML2", 10)


def test_alarm_for_registered_cell_still_reports():
    p = project({(7, 5): "INCOMPLETE"}, milestones={5: {"ML2": d(10)}})
    assert alarm_for(p, PR7, 5, [RULE7], TODAY) == ("ML2", 10)


# --- merging Revisions -----------------------------------------------------------------------


def test_merge_keeps_one_reason_per_kind():
    a = ([Reason("DEFAULT_SYSTEM"), Reason("ALARM_DUE", milestone="ML2", days_left=10)], 10)
    b = (
        [
            Reason("DEFAULT_SYSTEM"),
            Reason("ALARM_DUE", milestone="ML1", days_left=4, milestone_date=d(4)),
        ],
        4,
    )
    assert merge([a, b]) == (
        [
            Reason("DEFAULT_SYSTEM"),
            Reason("ALARM_DUE", milestone="ML1", days_left=4, milestone_date=d(4)),
        ],
        4,
    )


def test_merge_unions_the_successors_of_a_missing_predecessor_last():
    a = ([Reason("PREDECESSOR_OF_REGISTERED", successors=("Portal",))], None)
    b = (
        [Reason("PREDECESSOR_OF_REGISTERED", successors=("Docs",)), Reason("DEFAULT_SYSTEM")],
        None,
    )
    assert merge([a, b]) == (
        [
            Reason("DEFAULT_SYSTEM"),
            Reason("PREDECESSOR_OF_REGISTERED", successors=("Docs", "Portal")),
        ],
        None,
    )


def test_merge_nothing():
    assert merge([]) == ([], None)


# --- close suggestion ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("pra", "expected"),
    [
        (d(-1), True),  # the PRA Date has passed
        (d(0), False),  # it is today
        (None, False),  # PRA 미정
    ],
)
def test_close_suggested(pra, expected):
    assert close_suggested(pra, TODAY) is expected
