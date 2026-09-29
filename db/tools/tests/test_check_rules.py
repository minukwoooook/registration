from check_rules import check_sql


def test_clean_sql_has_no_violations():
    sql = "CREATE TABLE CODE (CODE_GROUP VARCHAR2(30) NOT NULL);"
    assert check_sql(sql) == []


def test_identifier_longer_than_30_chars_is_reported():
    name = "A" * 31
    violations = check_sql(f"CREATE TABLE {name} (X NUMBER);")
    assert len(violations) == 1
    assert name in violations[0]


def test_identifier_of_exactly_30_chars_is_allowed():
    assert check_sql(f"CREATE TABLE {'A' * 30} (X NUMBER);") == []


def test_quoted_identifier_longer_than_30_chars_is_reported():
    assert check_sql(f'CREATE TABLE "{"b" * 31}" (X NUMBER);') != []


def test_long_text_inside_string_literal_is_not_an_identifier():
    assert check_sql(f"INSERT INTO T VALUES ('{'x' * 50}');") == []


def test_long_word_inside_comment_is_ignored():
    assert check_sql(f"-- {'x' * 50}\nCREATE TABLE T (X NUMBER);") == []


def test_json_data_type_is_forbidden():
    violations = check_sql("CREATE TABLE T (DOC JSON);")
    assert any("JSON" in v for v in violations)


def test_json_functions_are_not_the_json_type():
    assert check_sql("SELECT JSON_VALUE(X, '$.a') FROM T;") == []


def test_sql_macro_is_forbidden():
    sql = "CREATE FUNCTION F RETURN VARCHAR2 SQL_MACRO IS BEGIN RETURN 'x'; END;\n/\n"
    assert any("SQL_MACRO" in v for v in check_sql(sql))


def test_blockchain_and_immutable_tables_are_forbidden():
    assert check_sql("CREATE BLOCKCHAIN TABLE T (X NUMBER);") != []
    assert check_sql("CREATE IMMUTABLE TABLE T (X NUMBER);") != []


def test_except_set_operator_is_forbidden():
    assert check_sql("SELECT 1 FROM DUAL EXCEPT SELECT 2 FROM DUAL;") != []


def test_forbidden_word_inside_string_is_ignored():
    assert check_sql("INSERT INTO T VALUES ('JSON');") == []
