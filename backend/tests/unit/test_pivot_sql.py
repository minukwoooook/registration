from app.engine.pivot_sql import PivotSpec, build, build_long


def _spec(**kw) -> PivotSpec:
    base = dict(
        system_code="DVFS",
        scope="PR",
        section_key="common",
        item_section=False,
        input_keys=["jira_key", "result_path"],
        active_only=False,
    )
    return PivotSpec(**{**base, **kw})


def test_common_section_pivots_each_input_into_a_quoted_column():
    sql = build(_spec())
    assert "PIVOT (MAX(VALUE_TEXT) FOR INPUT_KEY IN (" in sql
    assert "'jira_key' AS \"jira_key\", 'result_path' AS \"result_path\"" in sql
    assert "s.SYSTEM_CODE = 'DVFS'" in sql
    assert "v.SECTION_KEY = 'common'" in sql
    assert "ITEM_NAME" not in sql
    assert "STATUS" not in sql


def test_pr_system_keeps_the_revision_and_p_system_drops_it():
    assert "s.REVISION_NAME" in build(_spec())
    assert "REVISION_NAME" not in build(_spec(scope="P")).split("JOIN R_V_REG_VALUE")[0]


def test_item_section_adds_the_item_name():
    sql = build(_spec(section_key="block", item_section=True))
    assert "v.ITEM_NAME" in sql
    assert sql.rstrip().endswith("ORDER BY PROJECT_CODE, PROJECT_ID, REVISION_NAME, ITEM_NAME")


def test_active_only_keeps_in_progress_registrations():
    assert "AND s.STATUS = 'IN_PROGRESS'" in build(_spec(active_only=True))


def test_multiple_values_are_joined_in_value_order():
    sql = build(_spec())
    assert "LISTAGG(v.VALUE_TEXT, ', ' ON OVERFLOW TRUNCATE)" in sql
    assert "WITHIN GROUP (ORDER BY v.VALUE_SEQ)" in sql


def test_section_without_inputs_lists_only_the_registrations():
    sql = build(_spec(input_keys=[]))
    assert "PIVOT" not in sql
    assert "FROM R_V_REG_SUMMARY s" in sql


def test_quotes_in_literals_are_doubled():
    assert "s.SYSTEM_CODE = 'A''B'" in build(_spec(system_code="A'B"))


# --- long format (P9zzf) ---------------------------------------------------------------------


def test_long_sql_reads_the_value_view_with_input_data_and_current_inputs_only():
    sql = build_long("DVFS", "PR", active_only=False)
    assert "FROM R_V_REG_VALUE v" in sql
    assert "R_V_REG_SUMMARY" not in sql
    assert "v.VALUE_TEXT AS INPUT_DATA" in sql
    assert "v.SECTION_KEY, v.INPUT_GROUP_NAME, v.ITEM_NAME" in sql  # P9zzs, ordered as before
    assert "INPUT_GROUP_NAME" not in sql.split("ORDER BY")[1]
    assert "v.SYSTEM_CODE = 'DVFS'" in sql
    assert "v.IN_VERSION_YN = 'Y'" in sql
    assert "SECTION_KEY =" not in sql
    assert "LISTAGG" not in sql and "PIVOT" not in sql
    assert "STATUS" not in sql


def test_long_sql_revision_column_only_for_pr_systems():
    assert "v.REVISION_NAME" in build_long("DVFS", "PR", active_only=False)
    assert "REVISION_NAME" not in build_long("DVFS", "P", active_only=False)


def test_long_sql_active_only_and_quoting():
    assert "AND v.STATUS = 'IN_PROGRESS'" in build_long("DVFS", "P", active_only=True)
    assert "v.SYSTEM_CODE = 'A''B'" in build_long("A'B", "P", active_only=False)


def test_registrations_are_matched_by_project_id_not_the_shared_code():
    """A Project Code may repeat across products (ADR-0044)."""
    sql = build(_spec())
    assert "AND v.PROJECT_ID = s.PROJECT_ID" in sql
    assert "v.PROJECT_CODE = s.PROJECT_CODE" not in sql
    assert "s.PROJECT_CODE, s.PROJECT_ID, s.REVISION_NAME" in sql
    assert "v.PROJECT_CODE, v.PROJECT_ID, v.REVISION_NAME" in build_long("DVFS", "PR", False)
