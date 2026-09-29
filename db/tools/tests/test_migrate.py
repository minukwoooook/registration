from migrate import split_statements


def test_splits_plain_statements_on_semicolon():
    sql = """
    CREATE TABLE A (X NUMBER);
    INSERT INTO A VALUES (1);
    """
    assert split_statements(sql) == [
        "CREATE TABLE A (X NUMBER)",
        "INSERT INTO A VALUES (1)",
    ]


def test_ignores_semicolons_inside_string_literals():
    sql = "INSERT INTO A VALUES ('a;b');"
    assert split_statements(sql) == ["INSERT INTO A VALUES ('a;b')"]


def test_handles_escaped_quotes_in_string_literals():
    sql = "INSERT INTO A VALUES ('it''s; ok');"
    assert split_statements(sql) == ["INSERT INTO A VALUES ('it''s; ok')"]


def test_drops_line_and_block_comments():
    sql = """
    -- leading comment; with semicolon
    CREATE TABLE A (X NUMBER); /* trailing; comment */
    /* block
       comment; */
    """
    assert split_statements(sql) == ["CREATE TABLE A (X NUMBER)"]


def test_keeps_comment_markers_inside_strings():
    sql = "INSERT INTO A VALUES ('-- not a comment /* nor this */');"
    assert split_statements(sql) == ["INSERT INTO A VALUES ('-- not a comment /* nor this */')"]


def test_plsql_block_ends_at_slash_line_and_keeps_inner_semicolons():
    sql = """
    BEGIN
      EXECUTE IMMEDIATE 'DROP TABLE A';
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
    /
    CREATE TABLE A (X NUMBER);
    """
    stmts = split_statements(sql)
    assert len(stmts) == 2
    assert stmts[0].startswith("BEGIN")
    assert stmts[0].endswith("END;")
    assert "EXECUTE IMMEDIATE 'DROP TABLE A';" in stmts[0]
    assert stmts[1] == "CREATE TABLE A (X NUMBER)"


def test_create_or_replace_trigger_is_plsql():
    sql = """
    CREATE OR REPLACE TRIGGER T BEFORE INSERT ON A FOR EACH ROW
    BEGIN
      :NEW.X := 1;
    END;
    /
    """
    stmts = split_statements(sql)
    assert len(stmts) == 1
    assert stmts[0].endswith("END;")


def test_empty_input_gives_no_statements():
    assert split_statements("  -- only a comment\n") == []
