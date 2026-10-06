"""Health Check (spec.md → 시스템 현황 (Health Check) 페이지; api.md → /health, health-query)."""

from datetime import timedelta

import pytest

from app import clock
from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    add_user,
    create_project,
    create_system,
    publish_system,
    register,
    section,
    text_input,
)

V1 = "/api/v1"
OK_SQL = "SELECT 'OK' STATUS, 'fine' MESSAGE FROM DUAL"


def put_health(api, system_id: int, sql: str | None, use: bool = True):
    return api.put(
        f"{V1}/admin/systems/{system_id}/health-query",
        json={"sqlText": sql, "use": use},
        headers=ADMIN,
    )


def item_section(key: str, *inputs) -> dict:
    return section(key, *inputs, subcat="USER_DEFINED")


# --- PUT/GET /admin/systems/{id}/health-query ------------------------------------------------


def test_a_new_system_has_no_health_query(api):
    s = create_system(api, "HC1")
    r = api.get(f"{V1}/admin/systems/{s['id']}/health-query", headers=ADMIN)
    assert r.status_code == 200
    assert r.json() == {
        "sqlText": None,
        "use": False,
        "recent": {"ok": 0, "warn": 0, "fail": 0, "lastCheckedAt": None},
        "items": [],
        "samples": [],
    }


def test_save_and_read_the_health_query(api):
    s = create_system(api, "HC1")
    r = put_health(api, s["id"], OK_SQL)
    assert r.status_code == 200, r.json()
    assert (r.json()["sqlText"], r.json()["use"]) == (OK_SQL, True)
    got = api.get(f"{V1}/admin/systems/{s['id']}/health-query", headers=ADMIN).json()
    assert (got["sqlText"], got["use"]) == (OK_SQL, True)
    listed = api.get(f"{V1}/admin/systems/{s['id']}", headers=ADMIN).json()
    assert listed["healthCheck"] is True


def test_editing_keeps_one_query_and_it_cannot_be_deleted_while_used(api):
    s = create_system(api, "HC1")
    put_health(api, s["id"], OK_SQL)
    put_health(api, s["id"], "SELECT 'WARN' STATUS, 'x' MESSAGE FROM DUAL")
    queries = [q for q in api.get(f"{V1}/admin/queries", headers=ADMIN).json()]
    assert [q["purpose"] for q in queries] == ["HEALTH"]
    q = api.get(f"{V1}/admin/queries/{queries[0]['id']}", headers=ADMIN).json()
    assert q["references"] == [{"kind": "SYSTEM_HEALTH", "id": s["id"], "name": "HC1 name"}]
    assert api.delete(f"{V1}/admin/queries/{q['id']}", headers=ADMIN).status_code == 409


def test_clearing_the_query_turns_the_check_off(api):
    s = create_system(api, "HC1")
    put_health(api, s["id"], OK_SQL)
    r = put_health(api, s["id"], None, use=False)
    assert r.status_code == 200, r.json()
    assert (r.json()["sqlText"], r.json()["use"]) == (None, False)
    assert api.get(f"{V1}/admin/queries", headers=ADMIN).json() == []
    assert api.get(f"{V1}/admin/systems/{s['id']}", headers=ADMIN).json()["healthCheck"] is False


def test_turning_it_on_needs_a_query(api):
    s = create_system(api, "HC1")
    r = put_health(api, s["id"], None, use=True)
    assert r.status_code == 400
    assert r.json()["fields"][0]["field"] == "sqlText"


def test_a_query_turned_off_is_kept(api):
    s = create_system(api, "HC1")
    r = put_health(api, s["id"], OK_SQL, use=False)
    assert (r.json()["sqlText"], r.json()["use"]) == (OK_SQL, False)
    assert api.get(f"{V1}/admin/systems/{s['id']}", headers=ADMIN).json()["healthCheck"] is False


def test_health_query_cannot_use_user_id(api):
    s = create_system(api, "HC1")
    r = put_health(api, s["id"], "SELECT 'OK' STATUS, :user_id MESSAGE FROM DUAL")
    assert r.status_code == 422
    assert r.json()["code"] == "QUERY_REJECTED"


def test_health_query_binds_like_a_common_section_input(api):
    s = publish_system(
        api,
        "HC1",
        "PR",
        section("common", text_input("spec_path")),
        item_section("blk", text_input("blk_path")),
    )
    sql = "SELECT 'OK' STATUS, :in_spec_path || :project_code || :revision MESSAGE FROM DUAL"
    assert put_health(api, s["id"], sql).status_code == 200
    for bad in (":item_name", ":in_blk_path", ":in_nope"):
        r = put_health(api, s["id"], f"SELECT 'OK' STATUS, {bad} MESSAGE FROM DUAL")
        assert r.status_code == 422, bad
        assert r.json()["fields"] == [{"reason": "BIND_NOT_ALLOWED", "detail": bad[1:]}]


def test_health_query_of_a_p_system_cannot_use_revision(api):
    s = create_system(api, "HC1", "P")
    r = put_health(api, s["id"], "SELECT 'OK' STATUS, :revision MESSAGE FROM DUAL")
    assert r.status_code == 422


def test_changing_scope_to_p_is_blocked_by_a_revision_bind(api):
    s = create_system(api, "HC1", "PR")
    put_health(api, s["id"], "SELECT 'OK' STATUS, :revision MESSAGE FROM DUAL")
    r = api.patch(f"{V1}/admin/systems/{s['id']}", json={"scope": "P"}, headers=ADMIN)
    assert r.status_code == 409
    assert {"field": "healthQuery", "reason": "BIND_NOT_ALLOWED", "detail": "revision"} in r.json()[
        "fields"
    ]


def test_deleting_the_system_deletes_its_health_query(api):
    s = create_system(api, "HC1")
    put_health(api, s["id"], OK_SQL)
    assert api.delete(f"{V1}/admin/systems/{s['id']}", headers=ADMIN).status_code == 204
    assert api.get(f"{V1}/admin/queries", headers=ADMIN).json() == []


def test_health_query_needs_admin(api):
    s = create_system(api, "HC1")
    r = api.put(
        f"{V1}/admin/systems/{s['id']}/health-query",
        json={"sqlText": OK_SQL, "use": True},
        headers=PM,
    )
    assert r.status_code == 403


def test_health_query_of_an_unknown_system_is_404(api):
    assert put_health(api, 999999, OK_SQL).status_code == 404


# --- running a check: POST /health/{regId}/run and the health-check job ----------------------

JOB = "/internal/jobs/health-check"
TOKEN = {"Authorization": "Bearer test-token"}
# FAIL while the Registration's spec_path is 'bad', OK otherwise.
SPEC_SQL = (
    "SELECT CASE WHEN :in_spec_path = 'bad' THEN 'FAIL' ELSE 'OK' END STATUS,"
    " :project_code || '/' || :revision || ':' || :in_spec_path MESSAGE FROM DUAL"
)


_a1: list[tuple[int, int]] = []  # (project id, EVT0 id), made by a test's first setup_reg


def setup_reg(api, admin_conn, sql: str | None = SPEC_SQL, spec: str = "bad", code="HC1"):
    """A PR System with Owner own01 and one IN_PROGRESS Registration on A1/EVT0."""
    s = publish_system(api, code, "PR", section("common", text_input("spec_path")))
    if not _a1:
        add_user(admin_conn, "own01", "SOC_DEV")
        p = create_project(api, "A1", "A one")
        _a1.append((p["id"], add_revision(api, p["id"], "EVT0")["id"]))
    api.put(f"{V1}/admin/systems/{s['id']}/owners", json={"userIds": ["own01"]}, headers=ADMIN)
    if sql:
        assert put_health(api, s["id"], sql).status_code == 200
    project_id, revision_id = _a1[0]
    changes = [{"inputKey": "spec_path", "values": [spec]}]
    reg = register(api, s["id"], project_id, revision_id, changes=changes)
    assert reg["status"] == "IN_PROGRESS", reg
    return s, reg["id"]


@pytest.fixture(autouse=True)
def _forget_a1():
    _a1.clear()


def run(api, reg_id: int):
    return api.post(f"{V1}/health/{reg_id}/run", headers=PM)


def latest(conn, reg_id: int):
    with conn.cursor() as cur:
        cur.execute(
            "SELECT STATUS, MESSAGE, FAIL_COUNT FROM R_HEALTH_LATEST WHERE REG_ID = :r", r=reg_id
        )
        return cur.fetchone()


def hist_count(conn, reg_id: int) -> int:
    with conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_HEALTH_HIST WHERE REG_ID = :r", r=reg_id)
        return cur.fetchone()[0]


def mails(conn) -> list[tuple]:
    with conn.cursor() as cur:
        cur.execute("SELECT RECIPIENT, SUBJECT, BODY FROM DEV_MAIL_OUTBOX ORDER BY MAIL_ID")
        return [(r[0], r[1], r[2].read() if hasattr(r[2], "read") else r[2]) for r in cur]


def test_run_one_binds_the_registration_and_stores_the_result(api, admin_conn):
    _, reg_id = setup_reg(api, admin_conn, spec="good")
    r = run(api, reg_id)
    assert r.status_code == 200, r.json()
    body = r.json()
    assert (body["status"], body["message"], body["streak"]) == ("OK", "A1/EVT0:good", 0)
    assert body["checkedAt"]
    assert latest(admin_conn, reg_id) == ("OK", "A1/EVT0:good", 0)
    assert hist_count(admin_conn, reg_id) == 1


def test_two_fails_in_a_row_mail_the_owner_once(api, admin_conn):
    _, reg_id = setup_reg(api, admin_conn)
    assert run(api, reg_id).json()["streak"] == 1
    assert mails(admin_conn) == []
    assert run(api, reg_id).json()["streak"] == 2
    (to, subject, body), *rest = mails(admin_conn)
    assert rest == []
    assert to == "own01@example.com"
    assert subject == "[상태 체크 오류] A one/EVT0 · HC1 name"
    assert "A1/EVT0:bad" in body and "연속 2회" in body
    assert f"%2Fregistrations%2F{reg_id}" in body  # the deep link (mail.link encodes it)
    assert run(api, reg_id).json()["streak"] == 3
    assert len(mails(admin_conn)) == 1
    assert hist_count(admin_conn, reg_id) == 3


def test_an_ok_resets_the_streak(api, admin_conn):
    _, reg_id = setup_reg(api, admin_conn)
    run(api, reg_id)
    r = api.patch(
        f"{V1}/registrations/{reg_id}/values",
        json={"changes": [{"inputKey": "spec_path", "values": ["good"]}]},
        headers=PM,
    )
    assert r.status_code == 200, r.json()
    assert run(api, reg_id).json()["streak"] == 0
    assert latest(admin_conn, reg_id)[2] == 0


def test_a_failing_query_is_a_fail(api, admin_conn):
    sql = "SELECT 'OK' STATUS, TO_CHAR(1 / 0) MESSAGE FROM DUAL"
    _, reg_id = setup_reg(api, admin_conn, sql)
    status, message, streak = latest_after_run(api, admin_conn, reg_id)
    assert (status, streak) == ("FAIL", 1)
    assert message.startswith("체크 쿼리 실행 실패: SQL_ERROR")


def test_a_timeout_is_a_fail(api, admin_conn):
    slow = (
        "SELECT 'OK' STATUS, TO_CHAR(COUNT(*)) MESSAGE"
        " FROM ALL_OBJECTS a, ALL_OBJECTS b, ALL_OBJECTS c"
    )
    _, reg_id = setup_reg(api, admin_conn, slow)
    status, message, _ = latest_after_run(api, admin_conn, reg_id)
    assert (status, message) == ("FAIL", "체크 쿼리 실행 실패: TIMEOUT 5000 ms")


def latest_after_run(api, conn, reg_id):
    r = run(api, reg_id)
    assert r.status_code == 200, r.json()
    return latest(conn, reg_id)


def test_run_one_needs_a_target(api, admin_conn):
    _, no_query = setup_reg(api, admin_conn, None, code="HC0")
    assert run(api, no_query).status_code == 409
    s, reg_id = setup_reg(api, admin_conn, code="HC1")
    put_health(api, s["id"], SPEC_SQL, use=False)
    assert run(api, reg_id).status_code == 409
    put_health(api, s["id"], SPEC_SQL, use=True)
    api.post(f"{V1}/registrations/{reg_id}/deactivate", headers=PM)
    assert run(api, reg_id).json()["code"] == "RULE_VIOLATION"
    assert run(api, 999999).status_code == 404


def test_the_job_checks_every_target(api, admin_conn):
    _, bad = setup_reg(api, admin_conn, code="HC1")
    _, good = setup_reg(api, admin_conn, SPEC_SQL, spec="good", code="HC2")
    _, off = setup_reg(api, admin_conn, None, code="HC3")
    r = api.post(JOB, headers=TOKEN)
    assert r.status_code == 200, r.json()
    assert r.json() == {"checked": 2}
    assert latest(admin_conn, bad)[0] == "FAIL"
    assert latest(admin_conn, good)[0] == "OK"
    assert latest(admin_conn, off) is None
    api.post(JOB, headers=TOKEN)
    assert [m[0] for m in mails(admin_conn)] == ["own01@example.com"]
    api.post(JOB, headers=TOKEN)
    assert len(mails(admin_conn)) == 1


def test_the_tab_shows_recent_results_worst_first_and_sample_registrations(api, admin_conn):
    s, bad = setup_reg(api, admin_conn)
    p = _a1[0][0]
    evt1 = add_revision(api, p, "EVT1")
    good = register(
        api, s["id"], p, evt1["id"], changes=[{"inputKey": "spec_path", "values": ["good"]}]
    )["id"]
    evt2 = add_revision(api, p, "EVT2")
    unchecked = register(api, s["id"], p, evt2["id"])["id"]
    run(api, good)
    run(api, bad)
    run(api, bad)
    body = api.get(f"{V1}/admin/systems/{s['id']}/health-query", headers=ADMIN).json()
    assert {k: body["recent"][k] for k in ("ok", "warn", "fail")} == {"ok": 1, "warn": 0, "fail": 1}
    assert body["recent"]["lastCheckedAt"]
    assert [
        (i["registrationId"], i["label"], i["status"], i["message"], i["streak"])
        for i in body["items"]
    ] == [
        (bad, "A one/EVT0", "FAIL", "A1/EVT0:bad", 2),
        (good, "A one/EVT1", "OK", "A1/EVT1:good", 0),
    ]
    assert [(x["registrationId"], x["label"]) for x in body["samples"]] == [
        (bad, "A one/EVT0"),
        (good, "A one/EVT1"),
        (unchecked, "A one/EVT2"),
    ]


def test_the_job_needs_the_token(api):
    assert api.post(JOB).status_code == 401


def test_history_is_newest_first_with_a_cursor(api, admin_conn):
    _, reg_id = setup_reg(api, admin_conn)
    for _ in range(3):
        run(api, reg_id)
    r = api.get(f"{V1}/health/{reg_id}/history?limit=2", headers=PM)
    assert r.status_code == 200, r.json()
    first = r.json()
    assert [e["status"] for e in first["entries"]] == ["FAIL", "FAIL"]
    assert first["entries"][0]["message"] == "A1/EVT0:bad"
    at = [e["checkedAt"] for e in first["entries"]]
    assert at == sorted(at, reverse=True)
    rest = api.get(
        f"{V1}/health/{reg_id}/history?limit=2&cursor={first['nextCursor']}", headers=PM
    ).json()
    assert (len(rest["entries"]), rest["nextCursor"]) == (1, None)
    assert api.get(f"{V1}/health/999999/history", headers=PM).status_code == 404
    assert api.get(f"{V1}/health/{reg_id}/history?cursor=zz", headers=PM).status_code == 400


def add_old_hist(conn, reg_id: int, days_ago: int) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_HEALTH_HIST (REG_ID, STATUS, MESSAGE, CHECKED_AT)"
            " VALUES (:r, 'OK', 'old', CAST(SYSTIMESTAMP AS TIMESTAMP) - :d)",
            r=reg_id,
            d=days_ago,
        )
        cur.execute(
            "INSERT INTO R_JOB_RUN (JOB_TYPE, STATUS, STARTED_AT, FINISHED_AT)"
            " VALUES ('HEALTH_ALL', 'DONE', CAST(SYSTIMESTAMP AS TIMESTAMP) - :d,"
            " CAST(SYSTIMESTAMP AS TIMESTAMP) - :d)",
            d=days_ago,
        )
    conn.commit()


def table_count(conn, table: str) -> int:
    with conn.cursor() as cur:
        cur.execute(f"SELECT COUNT(*) FROM {table}")
        return cur.fetchone()[0]


def test_purge_history_drops_results_and_jobs_older_than_90_days(api, admin_conn):
    _, reg_id = setup_reg(api, admin_conn)
    add_old_hist(admin_conn, reg_id, 91)
    add_old_hist(admin_conn, reg_id, 89)
    r = api.post("/internal/jobs/purge-history", headers=TOKEN)
    assert r.status_code == 200, r.json()
    assert r.json() == {"healthHist": 1, "jobRuns": 1}
    counts = (table_count(admin_conn, "R_HEALTH_HIST"), table_count(admin_conn, "R_JOB_RUN"))
    assert counts == (1, 1)
    clock.set_fixed(clock.today() + timedelta(days=2))  # "today" from the clock module only
    try:
        assert api.post("/internal/jobs/purge-history", headers=TOKEN).json() == {
            "healthHist": 1,
            "jobRuns": 1,
        }
    finally:
        clock.set_fixed(None)


def test_query_test_with_a_sample_registration_judges_without_saving(api, admin_conn):
    _, reg_id = setup_reg(api, admin_conn)
    r = api.post(
        f"{V1}/admin/queries/test",
        json={"purpose": "HEALTH", "sqlText": SPEC_SQL, "sampleRegId": reg_id},
        headers=ADMIN,
    )
    assert r.status_code == 200, r.json()
    assert r.json()["rows"] == [["FAIL", "A1/EVT0:bad"]]
    assert r.json()["health"] == {"status": "FAIL", "message": "A1/EVT0:bad"}
    assert latest(admin_conn, reg_id) is None
    bad = api.post(
        f"{V1}/admin/queries/test",
        json={"purpose": "HEALTH", "sqlText": "SELECT 'OK' STATUS, :in_nope MESSAGE FROM DUAL",
              "sampleRegId": reg_id},
        headers=ADMIN,
    )  # fmt: skip
    assert bad.status_code == 422
    missing = {"purpose": "HEALTH", "sqlText": SPEC_SQL, "sampleRegId": 999999}
    assert api.post(f"{V1}/admin/queries/test", json=missing, headers=ADMIN).status_code == 404


def test_deleting_a_registration_drops_its_results(api, admin_conn):
    _, reg_id = setup_reg(api, admin_conn)
    run(api, reg_id)
    r = api.delete(f"{V1}/registrations/{reg_id}", headers=ADMIN)
    assert r.status_code in (200, 204), r.json()
    assert latest(admin_conn, reg_id) is None and hist_count(admin_conn, reg_id) == 0
