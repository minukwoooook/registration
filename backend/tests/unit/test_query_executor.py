"""Static validation of ADMIN Queries (ADR-0005). No DB needed."""

import pytest

from app.engine.query_executor import QueryPurpose, QueryRejected, execute, validate

P = QueryPurpose.SUBCAT_LIST


def reasons(sql: str, purpose: QueryPurpose = P) -> list[tuple[str, str | None]]:
    with pytest.raises(QueryRejected) as e:
        validate(sql, purpose)
    return [(f["reason"], f["detail"]) for f in e.value.fields]


def reason_set(sql: str, purpose: QueryPurpose = P) -> set[str]:
    return {r for r, _ in reasons(sql, purpose)}


# --- allowed ---------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT BLOCK_NAME AS VALUE FROM DEV_BLOCK",
        "select 1 value from dual",
        "WITH b AS (SELECT BLOCK_NAME FROM DEV_BLOCK) SELECT BLOCK_NAME VALUE FROM b",
        "  -- a comment first\n  SELECT 1 VALUE FROM DUAL",
        "/* block */ SELECT 1 VALUE FROM DUAL",
        "(SELECT 1 VALUE FROM DUAL)",
        "SELECT 1 VALUE FROM DUAL;",
        "SELECT 1 VALUE FROM DUAL ;  -- trailing comment",
    ],
)
def test_single_select_or_with_is_allowed(sql):
    assert validate(sql, P) == []


def test_returns_the_whitelisted_binds_it_uses_in_lower_case():
    sql = "SELECT x VALUE FROM t WHERE a = :PROJECT_CODE AND b = :revision AND c = :in_jira_key"
    assert validate(sql, P) == ["project_code", "revision", "in_jira_key"]


def test_a_bind_used_twice_is_listed_once():
    assert validate("SELECT :user_id VALUE FROM t WHERE u = :user_id", P) == ["user_id"]


@pytest.mark.parametrize("bind", ["project_code", "revision", "item_name", "user_id", "in_x1"])
def test_every_whitelisted_bind_is_allowed(bind):
    assert validate(f"SELECT 1 VALUE FROM DUAL WHERE :{bind} IS NULL", P) == [bind]


def test_column_names_that_contain_forbidden_words_are_fine():
    sql = "SELECT UPDATED_AT VALUE, DELETED_YN, CREATE_DATE FROM T"
    assert validate(sql, P) == []


def test_keywords_and_colons_inside_strings_are_ignored():
    sql = "SELECT 'DELETE FROM T; :foo' VALUE, TO_CHAR(SYSDATE, 'HH24:MI') FROM DUAL"
    assert validate(sql, P) == []


def test_escaped_quotes_do_not_end_the_string():
    assert validate("SELECT 'it''s ; DROP TABLE T' VALUE FROM DUAL", P) == []


def test_alternative_quoting_hides_nothing():
    assert validate("SELECT q'[it's; DELETE]' VALUE FROM DUAL", P) == []
    assert validate("SELECT nq'{x'; :foo}' VALUE FROM DUAL", P) == []


def test_keywords_inside_comments_are_ignored():
    sql = "SELECT 1 VALUE -- DELETE FROM T; :foo\n FROM DUAL /* DROP TABLE T; */"
    assert validate(sql, P) == []


def test_quoted_identifier_named_like_a_keyword_is_fine():
    assert validate('SELECT "DELETE" VALUE FROM T', P) == []


# --- statement kind --------------------------------------------------------------------------


@pytest.mark.parametrize(
    "sql",
    [
        "DELETE FROM T",
        "UPDATE T SET A = 1",
        "INSERT INTO T VALUES (1)",
        "MERGE INTO T USING S ON (1=1) WHEN MATCHED THEN UPDATE SET A = 1",
        "DROP TABLE T",
        "CREATE TABLE T (A NUMBER)",
        "ALTER TABLE T ADD (B NUMBER)",
        "TRUNCATE TABLE T",
        "GRANT SELECT ON T TO PUBLIC",
        "BEGIN NULL; END;",
        "DECLARE X NUMBER; BEGIN NULL; END;",
        "CALL P()",
        "COMMIT",
        "LOCK TABLE T IN EXCLUSIVE MODE",
        "EXPLAIN PLAN FOR SELECT 1 FROM DUAL",
    ],
)
def test_anything_but_select_or_with_is_rejected(sql):
    assert "NOT_SELECT" in reason_set(sql)


def test_empty_sql_is_rejected():
    assert "NOT_SELECT" in reason_set("  -- nothing\n")


def test_two_statements_are_rejected():
    assert "MULTIPLE_STATEMENTS" in reason_set("SELECT 1 VALUE FROM DUAL; SELECT 2 FROM DUAL")


def test_statement_smuggled_after_a_select_is_rejected():
    got = reason_set("SELECT 1 VALUE FROM DUAL; DELETE FROM T")
    assert {"MULTIPLE_STATEMENTS", "FORBIDDEN_KEYWORD"} <= got


@pytest.mark.parametrize(
    ("sql", "keyword"),
    [
        ("WITH FUNCTION f RETURN NUMBER IS BEGIN RETURN 1; END; SELECT f VALUE FROM DUAL", "BEGIN"),
        ("SELECT 1 VALUE FROM T FOR UPDATE", "UPDATE"),
        ("WITH d AS (DELETE FROM T) SELECT 1 VALUE FROM DUAL", "DELETE"),
        ("SELECT 1 VALUE FROM DUAL WHERE EXISTS (SELECT 1 FROM T) EXECUTE", "EXECUTE"),
    ],
)
def test_dml_ddl_plsql_keywords_inside_a_select_are_rejected(sql, keyword):
    assert ("FORBIDDEN_KEYWORD", keyword) in reasons(sql)


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT 1 VALUE FROM DUAL WHERE A = 'x; DELETE FROM T",
        "SELECT 1 VALUE FROM DUAL WHERE A = q'[x; DELETE FROM T",
        'SELECT "x; DELETE FROM T',
        "SELECT 1 VALUE FROM DUAL /* ; DELETE FROM T",
    ],
)
def test_unterminated_literal_or_comment_is_rejected(sql):
    # Whatever follows an unclosed quote/comment is never checked, so reject it outright.
    assert ("SQL_ERROR", "unterminated literal or comment") in reasons(sql)


# --- binds -----------------------------------------------------------------------------------


@pytest.mark.parametrize("bind", [":foo", ":1", ':"project_code"', ":in_", ":projectcode"])
def test_binds_outside_the_whitelist_are_rejected(bind):
    got = reasons(f"SELECT 1 VALUE FROM DUAL WHERE A = {bind}")
    assert got and all(r == "BIND_NOT_ALLOWED" for r, _ in got)


def test_rejected_bind_is_named_in_detail():
    assert ("BIND_NOT_ALLOWED", "foo") in reasons("SELECT 1 VALUE FROM DUAL WHERE A = :foo")


def test_health_check_query_cannot_use_user_id():
    sql = "SELECT 'OK' STATUS, 'x' MESSAGE FROM DUAL WHERE :user_id IS NOT NULL"
    assert ("BIND_NOT_ALLOWED", "user_id") in reasons(sql, QueryPurpose.HEALTH)


def test_other_purposes_may_use_user_id():
    sql = "SELECT 'OK' STATUS, 'x' MESSAGE FROM DUAL WHERE :user_id IS NOT NULL"
    assert validate(sql, QueryPurpose.ACTION) == ["user_id"]


def test_all_violations_are_reported_together():
    got = reason_set("DELETE FROM T WHERE A = :foo")
    assert {"NOT_SELECT", "FORBIDDEN_KEYWORD", "BIND_NOT_ALLOWED"} <= got


def test_a_rejected_run_is_logged_with_its_purpose_and_reasons(caplog):
    """Callers often turn a rejection into an empty list or a FAIL; the log keeps the reason."""
    with pytest.raises(QueryRejected):
        execute(None, "DELETE FROM T", P, {})  # rejected before the connection is used
    (rec,) = [r for r in caplog.records if r.name == "app.engine.query_executor"]
    assert rec.levelname == "WARNING"
    assert rec.getMessage().startswith("SUBCAT_LIST query rejected: ")
    assert "NOT_SELECT" in rec.getMessage()
    assert "DELETE FROM T" not in rec.getMessage()  # the SQL itself is not logged
