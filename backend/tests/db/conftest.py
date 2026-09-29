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

# Tables the applier owns; they must survive the per-test cleanup.
_KEEP = {"SCHEMA_VERSION", "DEV_SCRIPT_LOG"}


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


@pytest.fixture(autouse=True)
def clean_tables(request):
    if "admin_conn" not in request.fixturenames:
        yield
        return
    conn = request.getfixturevalue("admin_conn")
    with conn.cursor() as cur:
        cur.execute("SELECT TABLE_NAME FROM USER_TABLES")
        tables = [r[0] for r in cur.fetchall() if r[0] not in _KEEP]
        for t in tables:
            cur.execute(f'DELETE FROM "{t}"')
    conn.commit()
    yield
