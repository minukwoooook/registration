import migrate


def _objects(conn) -> list[tuple[str, str]]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT OBJECT_TYPE, OBJECT_NAME FROM USER_OBJECTS"
            " WHERE GENERATED = 'N' ORDER BY 1, 2"
        )
        return cur.fetchall()


def _versions(conn) -> list[str]:
    with conn.cursor() as cur:
        cur.execute("SELECT VERSION FROM SCHEMA_VERSION ORDER BY VERSION")
        return [r[0] for r in cur.fetchall()]


def test_reset_records_v001_in_schema_version(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True)
    assert "V001" in _versions(admin_conn)


def test_reset_twice_gives_the_same_schema(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True)
    first = _objects(admin_conn)
    migrate.reset(admin_conn, db_root, dev=True)
    assert _objects(admin_conn) == first
    assert ("TABLE", "CODE") in first
    assert ("VIEW", "V_HR_USER") in first


def test_apply_after_reset_applies_nothing(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True)
    assert migrate.apply(admin_conn, db_root, dev=True) == []


def test_reset_loads_dev_seed(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True)
    with admin_conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM V_HR_USER")
        assert cur.fetchone()[0] == 4
        cur.execute("SELECT COUNT(*) FROM PRODUCT_TYPE")
        assert cur.fetchone()[0] == 3
        cur.execute("SELECT COUNT(*) FROM CODE WHERE CODE_GROUP = 'ADMIN_TEAM'")
        assert cur.fetchone()[0] >= 1


def test_apply_without_dev_skips_stubs(admin_conn, db_root):
    migrate.drop_all(admin_conn)
    applied = migrate.apply(admin_conn, db_root, dev=False)
    assert applied[0] == "V001"
    assert all(a.startswith("V") for a in applied)
    assert ("VIEW", "V_HR_USER") not in _objects(admin_conn)
    migrate.reset(admin_conn, db_root, dev=True)
