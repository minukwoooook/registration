import export_snapshot

import migrate

SHORT = "O'Brien; -- not a comment\n/\n한글"
LONG = SHORT + "x" * 5000


def _counts(conn) -> dict[str, int]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT TABLE_NAME FROM USER_TABLES WHERE TABLE_NAME NOT IN"
            " ('R_SCHEMA_VERSION', 'DEV_SCRIPT_LOG') ORDER BY 1"
        )
        counts = {}
        for (t,) in cur.fetchall():
            cur.execute(f'SELECT COUNT(*) FROM "{t}"')
            counts[t] = cur.fetchone()[0]
        return counts


def _reload(conn, db_root, sql: str) -> None:
    migrate.reset(conn, db_root, dev=True)
    with conn.cursor() as cur:
        for stmt in migrate.split_statements(sql):
            cur.execute(stmt)
    conn.commit()


def test_export_then_load_restores_the_same_data(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True, snapshot=True)
    with admin_conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_CODE (CODE_GROUP, CODE, CODE_NAME) VALUES ('SNAP_TEST', 'T', :n)",
            n=SHORT,
        )
        cur.execute(
            "INSERT INTO R_ADMIN_QUERY (PURPOSE, SQL_TEXT) VALUES ('SNAP_TEST', :s)", s=LONG
        )
        cur.execute("SELECT MAX(PROJECT_ID) FROM R_PROJECT")
        max_id = cur.fetchone()[0]
    admin_conn.commit()
    before = _counts(admin_conn)

    sql = export_snapshot.export(admin_conn)
    _reload(admin_conn, db_root, sql)

    assert _counts(admin_conn) == before
    with admin_conn.cursor() as cur:
        cur.execute("SELECT CODE_NAME FROM R_CODE WHERE CODE_GROUP = 'SNAP_TEST'")
        assert cur.fetchone()[0] == SHORT
        # explicit: importing app.db sets the process-wide default fetch_lobs=False
        cur.execute(
            "SELECT SQL_TEXT FROM R_ADMIN_QUERY WHERE PURPOSE = 'SNAP_TEST'", fetch_lobs=False
        )
        assert cur.fetchone()[0] == LONG
        # identity continues after the exported rows, so new rows do not collide
        cur.execute(
            "SELECT s.LAST_NUMBER FROM USER_TAB_IDENTITY_COLS i"
            " JOIN USER_SEQUENCES s ON s.SEQUENCE_NAME = i.SEQUENCE_NAME"
            " WHERE i.TABLE_NAME = 'R_PROJECT'"
        )
        assert cur.fetchone()[0] > max_id
    migrate.reset(admin_conn, db_root, dev=True)


def test_export_excludes_bookkeeping_tables(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True)
    sql = export_snapshot.export(admin_conn)
    assert "R_SCHEMA_VERSION" not in sql
    assert "DEV_SCRIPT_LOG" not in sql
