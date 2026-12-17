"""Milestone Alarm Rules and the milestone-alarm job.

spec.md → Milestone 알람; api.md → /admin/systems/{id}/alarm-rules, POST /internal/jobs/*.
"""

from datetime import date

import pytest

from app import clock
from tests.db.helpers import (
    ADMIN,
    PM,
    add_erp_project,
    add_product_types,
    add_revision,
    add_user,
    create_project,
    publish_system,
    register,
    section,
    text_input,
)

SYS = "/api/v1/admin/systems"
JOB = "/internal/jobs/milestone-alarm"
TOKEN = {"Authorization": "Bearer test-token"}


@pytest.fixture(autouse=True)
def _setup(admin_conn):
    add_product_types(admin_conn, "SOC", "SENSOR")
    yield
    clock.set_fixed(None)


def rule(api, system_id: int, product_type="SOC", milestone="ML2", days=(30, 14, 7)):
    body = {"productType": product_type, "milestone": milestone, "days": list(days)}
    r = api.post(f"{SYS}/{system_id}/alarm-rules", json=body, headers=ADMIN)
    assert r.status_code == 201, r.json()
    return r.json()


def outbox(conn) -> list[tuple]:
    """(recipient, subject, body) of every mail, oldest first."""
    with conn.cursor() as cur:
        cur.execute("SELECT RECIPIENT, SUBJECT, BODY FROM DEV_MAIL_OUTBOX ORDER BY MAIL_ID")
        return [(r[0], r[1], r[2].read() if hasattr(r[2], "read") else r[2]) for r in cur]


def run_job(api, today: str) -> int:
    clock.set_fixed(date.fromisoformat(today))
    r = api.post(JOB, headers=TOKEN)
    assert r.status_code == 200, r.json()
    return r.json()["sent"]


def required():
    return section("common", text_input("k", required=True))


@pytest.fixture
def perf(api, admin_conn):
    """Perf (PR) with rule SoC ML2 [30, 14, 7]; A칩 (SoC) EVT1 has ML2 on 2026-05-15."""
    add_user(admin_conn, "own01", "DESIGN_SYS")
    add_erp_project(admin_conn, "PRA", "A-Chip", milestones=[("Evt 1", "ML2", "2026-05-15")])
    s = publish_system(api, "PERF", "PR", required())
    api.put(f"{SYS}/{s['id']}/owners", json={"userIds": ["own01"]}, headers=ADMIN)
    r = rule(api, s["id"])
    p = create_project(api, "PRA", "A-Chip", source="ERP", productType="SOC")
    rev = add_revision(api, p["id"], "EVT1")
    return {"system": s, "rule": r, "project": p, "rev": rev}


# --- rules -----------------------------------------------------------------------------------


def test_rule_crud(api, perf):
    sid = perf["system"]["id"]
    rules = api.get(f"{SYS}/{sid}/alarm-rules", headers=ADMIN).json()
    assert [(x["productType"], x["milestone"], x["days"]) for x in rules] == [
        ("SOC", "ML2", [30, 14, 7])
    ]
    rid = rules[0]["id"]
    r = api.patch(f"{SYS}/{sid}/alarm-rules/{rid}", json={"days": [7, 21, 7]}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    assert r.json()["days"] == [21, 7]
    assert api.delete(f"{SYS}/{sid}/alarm-rules/{rid}", headers=ADMIN).status_code == 204
    assert api.get(f"{SYS}/{sid}/alarm-rules", headers=ADMIN).json() == []


def test_same_rule_twice_is_409(api, perf):
    body = {"productType": "SOC", "milestone": "ML2", "days": [3]}
    r = api.post(f"{SYS}/{perf['system']['id']}/alarm-rules", json=body, headers=ADMIN)
    assert r.status_code == 409


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"productType": "NOPE", "milestone": "ML2", "days": [7]}, "productType"),
        ({"productType": "SOC", "milestone": "ML2", "days": [0]}, "days.0"),
        ({"productType": "SOC", "milestone": "ML2", "days": []}, "days"),
    ],
)
def test_bad_rule_is_400(api, perf, body, field):
    r = api.post(f"{SYS}/{perf['system']['id']}/alarm-rules", json=body, headers=ADMIN)
    assert r.status_code == 400
    assert r.json()["fields"][0]["field"] == field


def test_rule_of_another_system_is_404(api, perf):
    other = publish_system(api, "OTHER", "PR", required())
    r = api.delete(f"{SYS}/{other['id']}/alarm-rules/{perf['rule']['id']}", headers=ADMIN)
    assert r.status_code == 404


def test_next_send(api, perf):
    clock.set_fixed(date(2026, 4, 1))  # 44 days left: D-30 goes out on 04-15
    rules = api.get(f"{SYS}/{perf['system']['id']}/alarm-rules", headers=ADMIN).json()
    assert rules[0]["nextSend"] == {"date": "2026-04-15", "daysBefore": 30, "label": "A-Chip/EVT1"}


def test_next_send_none_when_registered(api, perf):
    register(
        api,
        perf["system"]["id"],
        perf["project"]["id"],
        perf["rev"]["id"],
        changes=[{"inputKey": "k", "item": None, "values": ["v"]}],
    )
    clock.set_fixed(date(2026, 4, 1))
    rules = api.get(f"{SYS}/{perf['system']['id']}/alarm-rules", headers=ADMIN).json()
    assert rules[0]["nextSend"] is None


# --- job -------------------------------------------------------------------------------------


def test_job_sends_the_smallest_reached_step_once_per_recipient(api, admin_conn, perf):
    assert run_job(api, "2026-05-05") == 1  # 10 days left: D-14, one mail for both recipients
    mails = outbox(admin_conn)
    assert [m[0] for m in mails] == ["own01@example.com, pm01@example.com"]
    _, subject, body = mails[0]
    assert subject.startswith("[Action needed] Add PERF name to ")
    assert subject.endswith(" PRA (A-Chip)/EVT1 by ML2 (D-14)")
    assert "Please add or complete PERF name for " in body
    assert "Milestone ML2: 2026-05-15 (D-10)" in body
    assert "\nOpen: " in body
    path = (
        f"/projects/{perf['project']['id']}/systems/new?revision={perf['rev']['id']}"
        f"&system={perf['system']['id']}"
    )
    assert path in body
    assert "Status: Not added" in body
    assert run_job(api, "2026-05-05") == 0  # NOTI_LOG keeps it to once
    assert run_job(api, "2026-05-06") == 0  # still the D-14 step


def test_job_sends_next_step_and_stops_after_milestone(api, perf):
    run_job(api, "2026-05-05")
    assert run_job(api, "2026-05-09") == 1  # D-7
    assert run_job(api, "2026-05-16") == 0  # passed


def test_missed_steps_send_only_the_latest(api, admin_conn, perf):
    assert run_job(api, "2026-05-10") == 1
    assert all("D-7" in m[1] for m in outbox(admin_conn))


def test_incomplete_registration_is_alarmed_with_its_link(api, admin_conn, perf):
    add_user(admin_conn, "pm02", "VERIFY")
    reg = register(
        api,
        perf["system"]["id"],
        perf["project"]["id"],
        perf["rev"]["id"],
        headers={"X-User-Id": "pm02"},
    )
    assert reg["status"] == "INCOMPLETE"
    assert run_job(api, "2026-05-05") == 1  # + the Registration's creator, in the same mail
    assert outbox(admin_conn)[0][0].count("@") == 3
    assert f"/registrations/{reg['id']}" in outbox(admin_conn)[0][2]
    assert reg["missingCount"] == 1
    assert "Status: Needs input (1 field)" in outbox(admin_conn)[0][2]


def test_two_missing_fields_are_plural(api, admin_conn):
    add_user(admin_conn, "own01", "DESIGN_SYS")
    add_erp_project(admin_conn, "PRA", "A-Chip", milestones=[("Evt 1", "ML2", "2026-05-15")])
    two = section("common", text_input("k", required=True), text_input("k2", required=True))
    s = publish_system(api, "PERF", "PR", two)
    rule(api, s["id"])
    p = create_project(api, "PRA", "A-Chip", source="ERP", productType="SOC")
    rev = add_revision(api, p["id"], "EVT1")
    reg = register(api, s["id"], p["id"], rev["id"])
    assert reg["missingCount"] == 2
    assert run_job(api, "2026-05-05") == 1
    assert "Status: Needs input (2 fields)" in outbox(admin_conn)[0][2]


def test_on_the_milestone_day_the_mail_says_d_day(api, admin_conn, perf):
    assert run_job(api, "2026-05-15") == 1  # 0 days left: still the D-7 step
    _, subject, body = outbox(admin_conn)[0]
    assert subject.endswith("by ML2 (D-7)")
    assert "Milestone ML2: 2026-05-15 (D-day)" in body


def test_in_progress_registration_stops_the_alarm(api, perf):
    register(
        api,
        perf["system"]["id"],
        perf["project"]["id"],
        perf["rev"]["id"],
        changes=[{"inputKey": "k", "item": None, "values": ["v"]}],
    )
    assert run_job(api, "2026-05-05") == 0


def test_closed_project_and_unused_system_get_no_alarm(api, perf):
    api.patch(f"/api/v1/projects/{perf['project']['id']}", json={"status": "CLOSED"}, headers=PM)
    assert run_job(api, "2026-05-05") == 0
    api.patch(f"/api/v1/projects/{perf['project']['id']}", json={"status": "ONGOING"}, headers=PM)
    api.patch(f"{SYS}/{perf['system']['id']}", json={"use": False}, headers=ADMIN)
    assert run_job(api, "2026-05-05") == 0


def test_other_product_type_gets_no_alarm(api, admin_conn, perf):
    add_erp_project(
        admin_conn,
        "PRS",
        "Sensor",
        product_type="SENSOR",
        milestones=[("EVT1", "ML2", "2026-05-15")],
    )
    p = create_project(api, "PRS", "Sensor", source="ERP", productType="SENSOR")
    add_revision(api, p["id"], "EVT1")
    assert run_job(api, "2026-05-05") == 1  # only A-Chip


def test_p_system_uses_the_earliest_revision_and_logs_no_revision(api, admin_conn, perf):
    sid = perf["system"]["id"]
    api.delete(f"{SYS}/{sid}/alarm-rules/{perf['rule']['id']}", headers=ADMIN)
    add_erp_project(
        admin_conn,
        "PRB",
        "B-Chip",
        milestones=[("EVT0", "ML2", "2026-05-25"), ("EVT1", "ML2", "2026-05-14")],
    )
    jira = publish_system(api, "JIRA", "P", required())
    rule(api, jira["id"], days=(14,))
    p = create_project(api, "PRB", "B-Chip", source="ERP", productType="SOC")
    assert run_job(api, "2026-05-05") == 1  # only A-Chip (EVT1); B-Chip has no Revision yet
    add_revision(api, p["id"], "EVT0")
    assert run_job(api, "2026-05-12") == 1  # B-Chip EVT0: 13 days left, mail to the creator
    assert outbox(admin_conn)[1][1] == "[Action needed] Add JIRA name to PRB (B-Chip) by ML2 (D-14)"
    add_revision(api, p["id"], "EVT1")  # an earlier ML2 now, same step: not sent again
    assert run_job(api, "2026-05-13") == 0
    with admin_conn.cursor() as cur:
        cur.execute("SELECT REVISION_ID FROM R_NOTI_LOG WHERE PROJECT_ID = :p", p=p["id"])
        assert cur.fetchall() == [(None,)]


def test_project_name_is_the_code_and_nickname_whatever_the_teams_alias(api, admin_conn, perf):
    """Not the PLM name: Projects may share it (ADR-0048)."""
    r = api.put(
        f"/api/v1/projects/{perf['project']['id']}/aliases",
        json={"aliases": [{"teamCode": "SOC_DEV", "alias": "A칩"}]},
        headers=ADMIN,
    )
    assert r.status_code == 200
    run_job(api, "2026-05-05")
    mails = outbox(admin_conn)
    assert len(mails) == 1
    assert "PRA (A-Chip)/EVT1" in mails[0][1]
    assert "A칩" not in mails[0][1] + mails[0][2]
    assert "Platform" not in mails[0][1]


def test_the_recipients_of_one_alarm_share_one_mail(api, admin_conn, perf):
    # The creator (pm01) and the System Owner (own01) get the same mail: one row, both addresses.
    assert run_job(api, "2026-05-05") == 1
    assert [m[0] for m in outbox(admin_conn)] == ["own01@example.com, pm01@example.com"]
    with admin_conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_NOTI_LOG")
        assert cur.fetchone()[0] == 2  # still one log per recipient


def test_a_recipient_outside_the_allowed_domains_is_dropped_but_logged(api, admin_conn, perf):
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE DEV_HR_USER SET EMAIL = 'own01@naver.com' WHERE USER_ID = 'own01'")
    admin_conn.commit()
    run_job(api, "2026-05-05")
    assert [m[0] for m in outbox(admin_conn)] == ["pm01@example.com"]
    with admin_conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_NOTI_LOG")
        assert cur.fetchone()[0] == 2  # not tried again tomorrow


def test_no_allowed_recipient_sends_nothing(api, admin_conn, perf):
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE DEV_HR_USER SET EMAIL = USER_ID || '@naver.com'")
    admin_conn.commit()
    assert run_job(api, "2026-05-05") == 0
    assert outbox(admin_conn) == []


def test_an_empty_plm_name_does_not_change_the_project_name(api, admin_conn, perf):
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE R_PROJECT SET PLM_NAME = NULL")
    admin_conn.commit()
    run_job(api, "2026-05-05")
    assert "PRA (A-Chip)/EVT1" in outbox(admin_conn)[0][1]


def test_mail_shows_predecessor_status(api, admin_conn, perf):
    dvfs = publish_system(api, "DVFS", "PR", required())
    trace = publish_system(api, "TRACE", "PR", required())
    done = publish_system(api, "DONE1", "PR", section("common", text_input("k")))
    api.put(
        f"{SYS}/{perf['system']['id']}/predecessors",
        json={"systemIds": [dvfs["id"], trace["id"], done["id"]]},
        headers=ADMIN,
    )
    register(api, dvfs["id"], perf["project"]["id"], perf["rev"]["id"])
    register(api, done["id"], perf["project"]["id"], perf["rev"]["id"])
    run_job(api, "2026-05-05")
    body = next(m[2] for m in outbox(admin_conn) if m[1].startswith("[Action needed]"))
    assert "DVFS name: Needs input" in body
    assert "DONE1 name: Registered" in body
    assert "TRACE name: Not added" in body


def test_mail_lists_a_pr_predecessor_of_a_p_system_per_revision(api, admin_conn, perf):
    # spec.md → PR 선행 → P 후행: each Revision without it gets an S4 link.
    api.delete(f"{SYS}/{perf['system']['id']}/alarm-rules/{perf['rule']['id']}", headers=ADMIN)
    portal = publish_system(api, "PORTAL", "P", required())
    rule(api, portal["id"])
    api.put(
        f"{SYS}/{portal['id']}/predecessors",
        json={"systemIds": [perf["system"]["id"]]},
        headers=ADMIN,
    )
    pid = perf["project"]["id"]
    register(api, perf["system"]["id"], pid, perf["rev"]["id"])
    evt2 = add_revision(api, pid, "EVT2")
    run_job(api, "2026-05-05")
    body = outbox(admin_conn)[0][2]
    assert "- PERF name (per Revision):\n  - EVT1: Needs input\n  - EVT2: Not added · Add: " in body
    assert (
        f"/projects/{pid}/systems/new?revision={evt2['id']}&system={perf['system']['id']}" in body
    )


def test_deleting_the_project_drops_its_log(api, admin_conn, perf):
    run_job(api, "2026-05-05")
    r = api.delete(f"/api/v1/projects/{perf['project']['id']}", headers=PM)
    assert r.status_code == 204
    with admin_conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_NOTI_LOG")
        assert cur.fetchone()[0] == 0
