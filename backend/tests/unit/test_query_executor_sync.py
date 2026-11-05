"""Static validation of Sync Query statements (spec.md → Sync Query → 문장 검사). No DB needed.
The DB dictionary check of the target is in tests/db/test_query_executor_sync_db.py."""

import pytest

from app.engine.query_executor import QueryRejected, validate_sync


def reasons(sql: str) -> list[tuple[str, str | None]]:
    with pytest.raises(QueryRejected) as e:
        validate_sync(sql)
    return [(f["reason"], f["detail"]) for f in e.value.fields]


def reason_set(sql: str) -> set[str]:
    return {r for r, _ in reasons(sql)}


# --- allowed ---------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("sql", "target"),
    [
        ("INSERT INTO SYNC_ITEM (A) VALUES (:project_code)", "SYNC_ITEM"),
        ("insert into reg_sync_t.sync_item (a) values (1)", "REG_SYNC_T.SYNC_ITEM"),
        ("INSERT INTO SYNC_ITEM t (A) SELECT 1 FROM DUAL", "SYNC_ITEM"),
        ("UPDATE SYNC_ITEM SET A = 1 WHERE B = :project_code", "SYNC_ITEM"),
        ("UPDATE REG_SYNC_T.SYNC_ITEM t SET t.A = 1", "REG_SYNC_T.SYNC_ITEM"),
        ("DELETE FROM SYNC_ITEM WHERE B = :project_code", "SYNC_ITEM"),
        ("DELETE FROM SYNC_ITEM t WHERE t.B = 1", "SYNC_ITEM"),
        (
            "MERGE INTO SYNC_ITEM t USING (SELECT :project_code P FROM DUAL) s ON (t.P = s.P) "
            "WHEN MATCHED THEN UPDATE SET t.A = 1 DELETE WHERE t.A = 2 "
            "WHEN NOT MATCHED THEN INSERT (P, A) VALUES (s.P, 1)",
            "SYNC_ITEM",
        ),
        ("  -- note\n  INSERT /*+ APPEND */ INTO SYNC_ITEM (A) VALUES (1)", "SYNC_ITEM"),
    ],
)
def test_the_four_dml_forms_are_allowed_and_give_their_target(sql, target):
    assert validate_sync(sql).target == target


def test_returns_the_binds_it_uses_in_lower_case():
    sql = "UPDATE T SET A = :IN_SPEC, B = :item_name WHERE P = :project_code AND R = :revision"
    assert validate_sync(sql).binds == ["in_spec", "item_name", "project_code", "revision"]


def test_reading_side_is_not_restricted():
    sql = "INSERT INTO T (A) SELECT X FROM OTHER_SCHEMA.SRC@REMOTE WHERE Y = 'DROP;'"
    assert validate_sync(sql).target == "T"


# --- rejected --------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT 1 FROM DUAL",
        "WITH x AS (SELECT 1 A FROM DUAL) SELECT A FROM x",
        "DELETE SYNC_ITEM WHERE A = 1",  # FROM is required
        "UPDATE SET A = 1",
        '"INSERT" INTO T VALUES (1)',
        'INSERT INTO "SYNC_ITEM" (A) VALUES (1)',  # quoted identifiers are not accepted
        "(INSERT INTO T VALUES (1))",
    ],
)
def test_anything_but_the_allowed_forms_is_not_dml(sql):
    assert "NOT_DML" in reason_set(sql)


@pytest.mark.parametrize(
    "sql",
    [
        "INSERT ALL INTO A VALUES (1) INTO B VALUES (2) SELECT * FROM DUAL",
        "insert first when 1 = 1 then into A values (1) select * from dual",
    ],
)
def test_multi_table_insert_is_rejected(sql):
    assert reason_set(sql) == {"MULTI_TABLE_INSERT"}


@pytest.mark.parametrize(
    "sql",
    [
        "INSERT INTO (SELECT A FROM T) VALUES (1)",
        "UPDATE (SELECT A FROM T) SET A = 1",
        "DELETE FROM (SELECT A FROM T)",
        "MERGE INTO (SELECT A FROM T) t USING DUAL ON (1 = 1) WHEN MATCHED THEN UPDATE SET A = 1",
        "INSERT INTO T@REMOTE (A) VALUES (1)",
        "UPDATE S.T @ REMOTE SET A = 1",
    ],
)
def test_subquery_and_db_link_targets_are_rejected(sql):
    assert reason_set(sql) == {"TARGET_NOT_TABLE"}


@pytest.mark.parametrize(
    "kw",
    ["DROP", "CREATE", "ALTER", "TRUNCATE", "GRANT", "REVOKE", "BEGIN", "DECLARE", "EXECUTE",
     "CALL", "COMMIT", "ROLLBACK", "SAVEPOINT", "LOCK"],
)  # fmt: skip
def test_ddl_plsql_and_transaction_control_keywords_are_rejected(kw):
    assert ("FORBIDDEN_KEYWORD", kw) in reasons(f"UPDATE T SET A = 1 WHERE {kw} = 1")


def test_a_plsql_block_is_rejected():
    assert {"NOT_DML", "FORBIDDEN_KEYWORD"} <= reason_set("BEGIN UPDATE T SET A = 1; END;")


@pytest.mark.parametrize(
    "sql",
    ["UPDATE T SET A = 1;", "UPDATE T SET A = 1 ;  -- end", "UPDATE T SET A = 1; DELETE FROM T"],
)
def test_a_semicolon_is_rejected_even_at_the_end(sql):
    assert "MULTIPLE_STATEMENTS" in reason_set(sql)


def test_keywords_and_semicolons_inside_strings_and_comments_are_ignored():
    sql = "UPDATE T SET A = 'COMMIT; DROP' /* ROLLBACK; */ WHERE B = 'x:y' -- GRANT;"
    assert validate_sync(sql).binds == []


def test_user_id_and_non_whitelisted_binds_are_rejected():
    sql = "UPDATE T SET A = :user_id, B = :other, C = :in_ok"
    assert reasons(sql) == [("BIND_NOT_ALLOWED", "user_id"), ("BIND_NOT_ALLOWED", "other")]


def test_unterminated_literal_is_rejected():
    assert reasons("UPDATE T SET A = 'x") == [("SQL_ERROR", "unterminated literal or comment")]
