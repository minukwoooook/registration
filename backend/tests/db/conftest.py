"""DB tests run against a dedicated test schema in the local XE (D9).

The schema is reset once per session (migrations + db/dev stubs + seed); each test then starts
from empty tables.
"""

import os
from pathlib import Path

import oracledb
import pytest

import migrate

DB_ROOT = Path(__file__).resolve().parents[3] / "db"

TEST_DB = {
    "dsn": os.environ.get("TEST_DB_DSN", "localhost:1521/XEPDB1"),
    "user": os.environ.get("TEST_DB_USER", "REG_TEST"),
    "password": os.environ.get("TEST_DB_PASSWORD", "reg_test"),
}

# Per-test cleanup keeps what the applier and the migrations own:
# applier record tables and migration-seeded reference data stay; only rows tests add go.
_KEEP = {"R_SCHEMA_VERSION", "DEV_SCRIPT_LOG", "R_INPUT_TYPE_ATTR_DEF"}
_DELETE_WHERE = {
    "R_CODE": "SYSTEM_YN = 'N'",
    "R_SUBCAT_TYPE": "TYPE_CODE <> 'USER_DEFINED'",
    "R_EXT_CLIENT": "CLIENT_TYPE <> 'LEGACY'",  # the migration's shared-key row (V035)
}
# They refuse every DELETE (V024), so they are off while a test's history is cleaned up.
_HISTORY_TRIGGERS = ("R_TRG_SYNC_DEF_HIST_RO", "R_TRG_SYNC_DEF_STMT_RO")


@pytest.fixture(scope="session")
def db_root() -> Path:
    return DB_ROOT


@pytest.fixture(scope="session")
def admin_conn():
    """A raw connection to the test schema, used for setup and assertions."""
    conn = oracledb.connect(**TEST_DB)
    migrate.reset(conn, DB_ROOT, dev=True)
    yield conn
    conn.close()


@pytest.fixture
def api(admin_conn):
    """The whole app against the test schema, with one PM (pm01) and one ADMIN (adm01)."""
    from fastapi.testclient import TestClient

    from app.main import create_app
    from tests.db.helpers import add_user, make_settings

    add_user(admin_conn, "pm01", "SOC_DEV")
    add_user(admin_conn, "adm01", "DESIGN_SYS", admin=True)
    with TestClient(create_app(make_settings())) as client:
        yield client


@pytest.fixture(autouse=True)
def mail_to_example_com():
    """Test users have @example.com addresses; the company domains stay allowed (app.mail)."""
    from app import mail

    mail.configure("", [*mail.DEFAULT_ALLOWED_DOMAINS, "example.com"])
    yield
    mail.configure("", mail.DEFAULT_ALLOWED_DOMAINS)


@pytest.fixture(autouse=True)
def clean_tables(request):
    if "admin_conn" not in request.fixturenames:
        yield
        return
    conn = request.getfixturevalue("admin_conn")
    with conn.cursor() as cur:
        for trigger in _HISTORY_TRIGGERS:
            cur.execute(f"ALTER TRIGGER {trigger} DISABLE")
        cur.execute("SELECT TABLE_NAME FROM USER_TABLES")
        pending = [r[0] for r in cur.fetchall() if r[0] not in _KEEP]
        # Children must go before parents; retry tables blocked by a foreign key.
        while pending:
            blocked = []
            for t in pending:
                where = f" WHERE {_DELETE_WHERE[t]}" if t in _DELETE_WHERE else ""
                try:
                    cur.execute(f'DELETE FROM "{t}"{where}')
                except oracledb.IntegrityError:
                    blocked.append(t)
            if len(blocked) == len(pending):
                raise RuntimeError(f"cannot clean tables: {blocked}")
            pending = blocked
        for trigger in _HISTORY_TRIGGERS:
            cur.execute(f"ALTER TRIGGER {trigger} ENABLE")
        cur.execute("UPDATE R_EXT_CLIENT SET USE_YN = 'Y' WHERE CLIENT_TYPE = 'LEGACY'")
    conn.commit()
    yield
