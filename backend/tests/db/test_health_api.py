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


def test_the_example_query_cannot_be_saved_or_tested_until_its_placeholders_are_filled_in(api):
    s = create_system(api, "HC1", "P")
    sql = (
        "SELECT <status_column> AS STATUS, <MESSAGE_COLUMN> AS MESSAGE\n"
        "FROM <your_status_table>\nWHERE PROJECT = :project_code"
    )
    rejected = [
        {"reason": "TEMPLATE_PLACEHOLDER", "detail": d}
        for d in ("<STATUS_COLUMN>", "<MESSAGE_COLUMN>", "<YOUR_STATUS_TABLE>")
    ]
    for use in (True, False):
        r = put_health(api, s["id"], sql, use=use)
        assert (r.status_code, r.json()["fields"]) == (422, rejected), use
    p = create_project(api)
    body = {"purpose": "HEALTH", "sqlText": sql, "systemId": s["id"], "sampleProjectId": p["id"]}
    r = api.post(f"{V1}/admin/queries/test", json=body, headers=ADMIN)
    assert (r.status_code, r.json()["fields"]) == (422, rejected)
    # Only the placeholders left are named.
    body["sqlText"] = sql.replace("<status_column>", "RESULT").replace("<your_status_table>", "T")
    r = api.post(f"{V1}/admin/queries/test", json=body, headers=ADMIN)
    assert (r.status_code, r.json()["fields"]) == (422, [rejected[1]])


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
    """The Health Check mails (the input-complete mails of the setup are not counted)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT RECIPIENT, SUBJECT, BODY FROM DEV_MAIL_OUTBOX"
            " WHERE SUBJECT LIKE '[상태 체크 오류]%' ORDER BY MAIL_ID"
        )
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


def test_a_status_table_with_its_own_columns_and_words_is_mapped_by_aliases(api, admin_conn):
    # A status table whose columns are not STATUS/MESSAGE and whose words are success/fail.
    sql = (
        "WITH RUN_LOG AS (SELECT :project_code PRJ,"
        " CASE WHEN :in_spec_path = 'bad' THEN 'fail' ELSE 'success' END RESULT,"
        " 'log ' || :in_spec_path LOG_MSG FROM DUAL)"
        " SELECT CASE WHEN RESULT = 'success' THEN 'ok' ELSE 'FAIL' END AS STATUS,"
        " LOG_MSG AS MESSAGE FROM RUN_LOG WHERE PRJ = :project_code"
    )
    _, reg_id = setup_reg(api, admin_conn, sql, spec="good")
    r = run(api, reg_id).json()
    assert (r["status"], r["message"]) == ("OK", "log good")  # 'ok' in any case is OK
    api.patch(
        f"{V1}/registrations/{reg_id}/values",
        json={"changes": [{"inputKey": "spec_path", "values": ["bad"]}]},
        headers=PM,
    )
    r = run(api, reg_id).json()
    assert (r["status"], r["message"]) == ("FAIL", "log bad")


def test_two_fails_in_a_row_mail_the_owner_once(api, admin_conn):
    _, reg_id = setup_reg(api, admin_conn)
    assert run(api, reg_id).json()["streak"] == 1
    assert mails(admin_conn) == []
    assert run(api, reg_id).json()["streak"] == 2
    (to, subject, body), *rest = mails(admin_conn)
    assert rest == []
    assert to == "own01@example.com"
    assert subject == "[상태 체크 오류] A1 (A one)/EVT0 · HC1 name"
    assert "A1/EVT0:bad" in body and "연속 2회" in body
    assert f"/registrations/{reg_id}" in body  # the deep link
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
    assert message.startswith("Check query failed: SQL_ERROR")


def test_a_timeout_is_a_fail(api, admin_conn):
    slow = (
        "SELECT 'OK' STATUS, TO_CHAR(COUNT(*)) MESSAGE"
        " FROM ALL_OBJECTS a, ALL_OBJECTS b, ALL_OBJECTS c"
    )
    _, reg_id = setup_reg(api, admin_conn, slow)
    status, message, _ = latest_after_run(api, admin_conn, reg_id)
    assert (status, message) == ("FAIL", "Check query failed: TIMEOUT 5000 ms")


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


def test_all_owners_share_one_mail_and_an_outside_address_is_dropped(api, admin_conn):
    s, reg_id = setup_reg(api, admin_conn)
    add_user(admin_conn, "own02", "SOC_DEV")
    add_user(admin_conn, "own03", "SOC_DEV")
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE DEV_HR_USER SET EMAIL = 'own03@naver.com' WHERE USER_ID = 'own03'")
    admin_conn.commit()
    owners = ["own01", "own02", "own03"]
    r = api.put(f"{V1}/admin/systems/{s['id']}/owners", json={"userIds": owners}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    run(api, reg_id)
    run(api, reg_id)
    assert [m[0] for m in mails(admin_conn)] == ["own01@example.com, own02@example.com"]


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


def test_the_tab_shows_recent_results_worst_first(api, admin_conn):
    s, bad = setup_reg(api, admin_conn)
    p = _a1[0][0]
    evt1 = add_revision(api, p, "EVT1")
    good = register(
        api, s["id"], p, evt1["id"], changes=[{"inputKey": "spec_path", "values": ["good"]}]
    )["id"]
    evt2 = add_revision(api, p, "EVT2")
    register(api, s["id"], p, evt2["id"])  # not checked yet: not in items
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
    assert "samples" not in body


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
    assert r.json() == {"healthHist": 1, "jobRuns": 1, "syncRuns": 0, "syncStates": 0}
    counts = (table_count(admin_conn, "R_HEALTH_HIST"), table_count(admin_conn, "R_JOB_RUN"))
    assert counts == (1, 1)
    clock.set_fixed(clock.today() + timedelta(days=2))  # "today" from the clock module only
    try:
        assert api.post("/internal/jobs/purge-history", headers=TOKEN).json() == {
            "healthHist": 1,
            "jobRuns": 1,
            "syncRuns": 0,
            "syncStates": 0,
        }
    finally:
        clock.set_fixed(None)


def health_test(api, system_id: int | None, sql: str = SPEC_SQL, **body):
    return api.post(
        f"{V1}/admin/queries/test",
        json={"purpose": "HEALTH", "sqlText": sql, "systemId": system_id, **body},
        headers=ADMIN,
    )


def test_query_test_binds_the_sample_project_and_the_values_given_without_saving(api, admin_conn):
    s, reg_id = setup_reg(api, admin_conn)
    project_id, revision_id = _a1[0]
    r = health_test(
        api,
        s["id"],
        sampleProjectId=project_id,
        sampleRevisionId=revision_id,
        binds={"in_spec_path": "bad"},
    )
    assert r.status_code == 200, r.json()
    assert r.json()["rows"] == [["FAIL", "A1/EVT0:bad"]]
    assert r.json()["health"] == {"status": "FAIL", "message": "A1/EVT0:bad"}
    assert latest(admin_conn, reg_id) is None


def test_query_test_runs_on_a_project_without_this_systems_registration(api, admin_conn):
    s = publish_system(api, "HC1", "PR", section("common", text_input("spec_path")))
    p = create_project(api, "A1", "A one")
    evt0 = add_revision(api, p["id"], "EVT0")
    r = health_test(api, s["id"], sampleProjectId=p["id"], sampleRevisionId=evt0["id"])
    assert r.status_code == 200, r.json()
    assert r.json()["health"] == {"status": "OK", "message": "A1/EVT0:"}


def test_query_test_checks_the_binds_against_the_system(api):
    s = publish_system(api, "HC1", "P", section("common", text_input("spec_path")))
    for bad in (":revision", ":in_nope", ":item_name"):
        r = health_test(api, s["id"], f"SELECT 'OK' STATUS, {bad} MESSAGE FROM DUAL")
        assert r.status_code == 422, bad
        assert r.json()["fields"] == [{"reason": "BIND_NOT_ALLOWED", "detail": bad[1:]}]
    assert health_test(api, None).status_code == 400
    assert health_test(api, 999999).status_code == 404


# --- GET /admin/systems/{id}/health-query/binds ----------------------------------------------


def binds_of(api, system_id: int, query: str = ""):
    return api.get(f"{V1}/admin/systems/{system_id}/health-query/binds{query}", headers=ADMIN)


def test_binds_without_a_sample_name_what_the_query_may_use(api):
    multi = {
        "inputKey": "tags",
        "type": "BUTTON",
        "label": "Tags",
        "attrs": [
            {"key": "option_source", "values": ["STATIC"]},
            {"key": "multi_yn", "values": ["Y"]},
        ],
        "options": [{"value": "a", "label": "a"}],
    }
    s = publish_system(
        api,
        "HC1",
        "PR",
        section("common", text_input("spec_path", label="Spec 경로"), multi),
        item_section("blk", text_input("blk_path")),
    )
    r = binds_of(api, s["id"])
    assert r.status_code == 200, r.json()
    assert r.json() == {
        "registrationId": None,
        "binds": [
            {"name": "project_code", "label": "Project 코드", "value": None, "editable": False},
            {"name": "revision", "label": "Revision", "value": None, "editable": False},
            {"name": "in_spec_path", "label": "Spec 경로", "value": None, "editable": True},
        ],
    }
    p = publish_system(api, "HC2", "P", section("common", text_input("note")))
    assert [b["name"] for b in binds_of(api, p["id"]).json()["binds"]] == [
        "project_code",
        "in_note",
    ]


def test_binds_of_a_sample_fill_its_codes_and_this_systems_saved_values(api, admin_conn):
    s, reg_id = setup_reg(api, admin_conn, spec="saved")
    project_id, revision_id = _a1[0]
    got = binds_of(api, s["id"], f"?projectId={project_id}&revisionId={revision_id}").json()
    assert got["registrationId"] == reg_id
    assert [(b["name"], b["value"]) for b in got["binds"]] == [
        ("project_code", "A1"),
        ("revision", "EVT0"),
        ("in_spec_path", "saved"),
    ]
    evt1 = add_revision(api, project_id, "EVT1")
    got = binds_of(api, s["id"], f"?projectId={project_id}&revisionId={evt1['id']}").json()
    assert got["registrationId"] is None
    assert [(b["name"], b["value"]) for b in got["binds"]] == [
        ("project_code", "A1"),
        ("revision", "EVT1"),
        ("in_spec_path", None),
    ]


def test_binds_of_a_missing_sample_are_rejected(api, admin_conn):
    s, _ = setup_reg(api, admin_conn)
    other = create_project(api, "B1", "B one")
    evt = add_revision(api, other["id"], "EVT0")
    project_id, _ = _a1[0]
    assert binds_of(api, s["id"], "?projectId=999999").status_code == 404
    bad = binds_of(api, s["id"], f"?projectId={project_id}&revisionId={evt['id']}")
    assert bad.status_code == 400
    assert binds_of(api, 999999).status_code == 404


def test_deleting_a_registration_drops_its_results(api, admin_conn):
    _, reg_id = setup_reg(api, admin_conn)
    run(api, reg_id)
    r = api.delete(f"{V1}/registrations/{reg_id}", headers=ADMIN)
    assert r.status_code in (200, 204), r.json()
    assert latest(admin_conn, reg_id) is None and hist_count(admin_conn, reg_id) == 0
