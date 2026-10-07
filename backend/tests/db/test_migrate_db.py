import migrate


def _objects(conn) -> list[tuple[str, str]]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT OBJECT_TYPE, OBJECT_NAME FROM USER_OBJECTS WHERE GENERATED = 'N' ORDER BY 1, 2"
        )
        return cur.fetchall()


def _versions(conn) -> list[str]:
    with conn.cursor() as cur:
        cur.execute("SELECT VERSION FROM R_SCHEMA_VERSION ORDER BY VERSION")
        return [r[0] for r in cur.fetchall()]


def test_reset_records_v001_in_schema_version(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True)
    assert "V001" in _versions(admin_conn)


def test_reset_twice_gives_the_same_schema(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True)
    first = _objects(admin_conn)
    migrate.reset(admin_conn, db_root, dev=True)
    assert _objects(admin_conn) == first
    assert ("TABLE", "R_CODE") in first
    assert ("VIEW", "R_V_HR_USER") in first


def test_apply_after_reset_applies_nothing(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True)
    assert migrate.apply(admin_conn, db_root, dev=True) == []


def test_reset_loads_dev_seed(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True)
    with admin_conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_V_HR_USER")
        assert cur.fetchone()[0] == 4
        cur.execute("SELECT COUNT(*) FROM PRODUCT_TYPE")
        assert cur.fetchone()[0] == 3
        cur.execute("SELECT COUNT(*) FROM R_CODE WHERE CODE_GROUP = 'ADMIN_TEAM'")
        assert cur.fetchone()[0] >= 1


def _registrations(conn) -> int:
    with conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_REGISTRATION")
        return cur.fetchone()[0]


def test_reset_does_not_load_snapshot(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True)
    assert _registrations(admin_conn) == 0


def test_reset_with_snapshot_loads_it(admin_conn, db_root):
    migrate.reset(admin_conn, db_root, dev=True, snapshot=True)
    assert _registrations(admin_conn) > 0
    migrate.reset(admin_conn, db_root, dev=True)


def test_apply_without_dev_skips_stubs(admin_conn, db_root):
    migrate.drop_all(admin_conn)
    applied = migrate.apply(admin_conn, db_root, dev=False)
    assert applied[0] == "V001"
    assert all(a.startswith("V") for a in applied)
    assert ("VIEW", "R_V_HR_USER") not in _objects(admin_conn)
    migrate.reset(admin_conn, db_root, dev=True)


def test_v006_gives_systems_without_one_an_empty_common_section(admin_conn, db_root):
    with admin_conn.cursor() as cur:
        sid = cur.var(int)
        cur.execute(
            "INSERT INTO R_SYS_SYSTEM (SYSTEM_CODE, SYSTEM_NAME, SCOPE) VALUES ('OLD', 'Old', 'PR')"
            " RETURNING SYSTEM_ID INTO :sid",
            sid=sid,
        )
        sid = sid.getvalue()[0]
        cur.execute(
            "INSERT INTO R_SYS_VERSION (SYSTEM_ID, VERSION_NO, STATE) VALUES (:s, 1, 'PUBLISHED')",
            s=sid,
        )
        cur.execute("INSERT INTO R_SYS_VERSION (SYSTEM_ID, STATE) VALUES (:s, 'DRAFT')", s=sid)
        cur.execute(
            "INSERT INTO R_SYS_SECTION (SYSTEM_ID, SECTION_KEY, SUBCAT_TYPE_ID) SELECT :s, 'items',"
            " SUBCAT_TYPE_ID FROM R_SUBCAT_TYPE WHERE TYPE_CODE = 'USER_DEFINED'",
            s=sid,
        )
        sql = (db_root / "migrations" / "V006__input_definition.sql").read_text()
        for _ in range(2):  # running it again changes nothing
            for stmt in migrate.split_statements(sql):
                cur.execute(stmt)
        cur.execute(
            "SELECT v.STATE, s.SECTION_KEY, sv.SECTION_NAME, sv.MIN_ITEMS FROM R_SYS_SECTION_VER sv"
            " JOIN R_SYS_SECTION s ON s.SECTION_ID = sv.SECTION_ID"
            " JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = sv.SYS_VERSION_ID"
            " WHERE s.SYSTEM_ID = :s ORDER BY v.STATE",
            s=sid,
        )
        assert cur.fetchall() == [
            ("DRAFT", "common", "Common", 0),
            ("PUBLISHED", "common", "Common", 0),
        ]
        cur.execute("SELECT COUNT(*) FROM R_SUBCAT_TYPE WHERE TYPE_CODE = 'USER_DEFINED'")
        assert cur.fetchone()[0] == 1
    admin_conn.commit()
