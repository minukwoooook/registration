"""Sync Query definition: save and history (api.md → /admin/systems/{id}/sync-query,
spec.md → Sync Query → 정의, 문장 검사)."""

from tests.db.helpers import ADMIN, publish_system, section, text_input

V1 = "/api/v1"
MERGE = (
    "MERGE INTO REG_SYNC_T.SYNC_REG t USING (SELECT :project_code P FROM DUAL) s"
    " ON (t.PROJECT_CODE = s.P) WHEN MATCHED THEN UPDATE SET t.SPEC = :in_spec"
    " WHEN NOT MATCHED THEN INSERT (PROJECT_CODE, SPEC) VALUES (s.P, :in_spec)"
)
DELETE_ITEMS = "DELETE FROM REG_SYNC_T.SYNC_ITEM WHERE PROJECT_CODE = :project_code"
INSERT_ITEM = (
    "INSERT INTO REG_SYNC_T.SYNC_ITEM (PROJECT_CODE, ITEM_NAME, SPEC_PATH)"
    " VALUES (:project_code, :item_name, :in_spec_path)"
)


def sync_system(api, code: str = "SY1") -> dict:
    return publish_system(
        api,
        code,
        "P",
        section("common", text_input("spec")),
        section("block", text_input("spec_path"), subcat="USER_DEFINED", name="Block"),
    )


def put_sync(api, system_id: int, statements: list[tuple[str, str | None]], use: bool = True):
    body = {"use": use, "statements": [{"sqlText": s, "sectionKey": k} for s, k in statements]}
    return api.put(f"{V1}/admin/systems/{system_id}/sync-query", json=body, headers=ADMIN)


def get_sync(api, system_id: int) -> dict:
    r = api.get(f"{V1}/admin/systems/{system_id}/sync-query", headers=ADMIN)
    assert r.status_code == 200, r.json()
    return r.json()


def count(conn, sql: str, **binds) -> int:
    with conn.cursor() as cur:
        cur.execute(sql, binds)
        return cur.fetchone()[0]


def test_a_new_system_has_no_sync_query(api):
    s = sync_system(api)
    assert get_sync(api, s["id"]) == {
        "use": False,
        "statements": [],
        "problems": [],
        "stop": None,
        "updatedBy": None,
        "updatedAt": None,
    }


def test_save_replaces_the_statement_list_and_keeps_one_history_entry_per_save(api, admin_conn):
    s = sync_system(api)
    r = put_sync(api, s["id"], [(MERGE, None)])
    assert r.status_code == 200, r.json()

    r = put_sync(api, s["id"], [(DELETE_ITEMS, None), (INSERT_ITEM, "block")])
    assert r.status_code == 200, r.json()
    got = r.json()
    assert got["use"] is True
    assert got["statements"] == [
        {"seq": 1, "sqlText": DELETE_ITEMS, "sectionKey": None, "sectionName": None},
        {"seq": 2, "sqlText": INSERT_ITEM, "sectionKey": "block", "sectionName": "Block"},
    ]
    assert got["updatedBy"] == "adm01"
    assert got["updatedAt"] is not None
    assert get_sync(api, s["id"]) == got

    hist = "SELECT COUNT(*) FROM R_SYNC_DEF_HIST WHERE SYSTEM_ID = :s"
    assert count(admin_conn, hist, s=s["id"]) == 2
    latest_stmts = (
        "SELECT COUNT(*) FROM R_SYNC_DEF_HIST_STMT WHERE HIST_ID ="
        " (SELECT MAX(HIST_ID) FROM R_SYNC_DEF_HIST WHERE SYSTEM_ID = :s)"
    )
    assert count(admin_conn, latest_stmts, s=s["id"]) == 2
    # the replaced statement's query does not linger
    assert count(admin_conn, "SELECT COUNT(*) FROM R_ADMIN_QUERY WHERE PURPOSE = 'SYNC'") == 2


def test_a_table_of_the_app_schema_can_be_saved_as_a_target(api):
    statement = "DELETE FROM DEV_BLOCK WHERE PROJECT_CODE = :project_code"
    assert put_sync(api, sync_system(api)["id"], [(statement, None)]).status_code == 200


def test_saving_as_not_used_keeps_the_statements(api):
    s = sync_system(api)
    r = put_sync(api, s["id"], [(MERGE, None)], use=False)
    assert r.status_code == 200, r.json()
    assert (r.json()["use"], len(r.json()["statements"])) == (False, 1)


def test_a_rejected_statement_is_422_with_its_seq_and_changes_nothing(api, admin_conn):
    s = sync_system(api)
    assert put_sync(api, s["id"], [(MERGE, None)]).status_code == 200
    before = get_sync(api, s["id"])

    r = put_sync(
        api,
        s["id"],
        [(MERGE, None), ("UPDATE REG_SYNC_T.SYNC_REG_V SET SPEC = :item_name", None)],
    )
    assert r.status_code == 422, r.json()
    assert r.json()["code"] == "QUERY_REJECTED"
    fields = {(f["seq"], f["reason"]) for f in r.json()["fields"]}
    assert fields == {(2, "SYNC_UNIT_MISMATCH"), (2, "TARGET_NOT_TABLE")}
    assert get_sync(api, s["id"]) == before
    assert (
        count(admin_conn, "SELECT COUNT(*) FROM R_SYNC_DEF_HIST WHERE SYSTEM_ID = :s", s=s["id"])
        == 1
    )


def test_a_static_violation_skips_the_dictionary_check(api):
    s = sync_system(api)
    r = put_sync(api, s["id"], [("UPDATE NOPE SET A = 1;", None)])
    assert r.status_code == 422
    assert [(f["seq"], f["reason"]) for f in r.json()["fields"]] == [(1, "MULTIPLE_STATEMENTS")]


def test_a_section_that_is_not_an_item_section_of_the_latest_definition_is_400(api):
    s = sync_system(api)
    for key in ("nope", "common"):
        r = put_sync(api, s["id"], [(INSERT_ITEM, key)])
        assert r.status_code == 400, (key, r.json())
        assert r.json()["fields"][0]["field"] == "statements[0].sectionKey"


def test_use_without_statements_is_400(api):
    s = sync_system(api)
    r = put_sync(api, s["id"], [])
    assert r.status_code == 400
    assert put_sync(api, s["id"], [], use=False).status_code == 200


def test_saving_clears_a_sync_stop(api, admin_conn):
    s = sync_system(api)
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYNC_STOP_AT = SYSTIMESTAMP, SYNC_STOP_RUN_ID = 1"
            " WHERE SYSTEM_ID = :s",
            s=s["id"],
        )
    admin_conn.commit()
    assert put_sync(api, s["id"], [(MERGE, None)]).status_code == 200
    stopped = "SELECT COUNT(*) FROM R_SYS_SYSTEM WHERE SYSTEM_ID = :s AND SYNC_STOP_AT IS NOT NULL"
    assert count(admin_conn, stopped, s=s["id"]) == 0


def test_sync_statements_are_not_admin_queries_of_the_query_screen(api, admin_conn):
    s = sync_system(api)
    assert put_sync(api, s["id"], [(MERGE, None)]).status_code == 200
    query_id = count(admin_conn, "SELECT MAX(QUERY_ID) FROM R_ADMIN_QUERY WHERE PURPOSE = 'SYNC'")
    listed = api.get(f"{V1}/admin/queries", headers=ADMIN).json()
    assert query_id not in [q["id"] for q in listed]
    assert api.get(f"{V1}/admin/queries/{query_id}", headers=ADMIN).status_code == 404
    body = {"sqlText": "DELETE FROM REG_SYNC_T.SYNC_REG"}
    r = api.patch(f"{V1}/admin/queries/{query_id}", json=body, headers=ADMIN)
    assert r.status_code == 404
    assert api.delete(f"{V1}/admin/queries/{query_id}", headers=ADMIN).status_code == 404


def test_a_system_with_a_sync_query_can_still_be_deleted(api, admin_conn):
    s = sync_system(api)
    assert put_sync(api, s["id"], [(MERGE, None)]).status_code == 200
    r = api.delete(f"{V1}/admin/systems/{s['id']}", headers=ADMIN)
    assert r.status_code == 204
    assert count(admin_conn, "SELECT COUNT(*) FROM R_ADMIN_QUERY WHERE PURPOSE = 'SYNC'") == 0
