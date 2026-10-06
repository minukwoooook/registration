from check_rules import check_prefix, check_sql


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


# ADR-0021: objects created by migrations start with R_.


def test_prefixed_objects_have_no_prefix_violations():
    sql = (
        "CREATE TABLE R_CODE (CODE VARCHAR2(50),"
        " CONSTRAINT R_PK_CODE PRIMARY KEY (CODE));\n"
        "CREATE UNIQUE INDEX R_UX_CODE ON R_CODE (UPPER(CODE));\n"
        "CREATE OR REPLACE VIEW R_V_CODE AS SELECT CODE FROM R_CODE;\n"
        "ALTER TABLE R_CODE ADD CONSTRAINT R_UK_CODE UNIQUE (CODE);"
    )
    assert check_prefix(sql) == []


def test_table_without_prefix_is_reported():
    violations = check_prefix("CREATE TABLE CODE (X NUMBER);")
    assert len(violations) == 1
    assert "CODE" in violations[0]


def test_view_index_and_constraint_without_prefix_are_reported():
    sql = (
        "CREATE OR REPLACE VIEW V_REG AS SELECT 1 X FROM DUAL;\n"
        "CREATE INDEX IX_A ON R_A (X);\n"
        "CREATE UNIQUE INDEX UX_A ON R_A (X);\n"
        "CREATE TABLE R_A (X NUMBER, CONSTRAINT PK_A PRIMARY KEY (X));\n"
        "ALTER TABLE R_A ADD CONSTRAINT FK_A FOREIGN KEY (X) REFERENCES R_B (X);"
    )
    names = " ".join(check_prefix(sql))
    for name in ("V_REG", "IX_A", "UX_A", "PK_A", "FK_A"):
        assert name in names


def test_references_to_unprefixed_external_objects_are_allowed():
    sql = "CREATE OR REPLACE VIEW R_V_X AS SELECT NAME FROM PRODUCT_TYPE;"
    assert check_prefix(sql) == []


def test_create_inside_string_or_comment_is_ignored():
    sql = "-- CREATE TABLE A\nINSERT INTO R_Q (SQL_TEXT) VALUES ('CREATE TABLE B');"
    assert check_prefix(sql) == []
