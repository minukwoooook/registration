import oracledb from "oracledb";

// Direct DB access (the E2E schema REG_E2E in the compose XE, P9zy): assertions the UI cannot
// show, and changes to the local stubs of external tables (e.g. an ERP value changing).
// Not DB_USER: .env sets that to REG for the app, and E2E must never touch REG.
export const E2E_DB_USER = process.env.E2E_DB_USER ?? "REG_E2E";
export const E2E_DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? "reg_e2e";

async function connect() {
  return oracledb.getConnection({
    user: E2E_DB_USER,
    password: E2E_DB_PASSWORD,
    connectString: process.env.E2E_DB_DSN ?? "localhost:1521/XEPDB1",
  });
}

export async function query<T = unknown[]>(
  sql: string,
  binds: oracledb.BindParameters = {},
) {
  const conn = await connect();
  try {
    const result = await conn.execute<T>(sql, binds);
    return result.rows ?? [];
  } finally {
    await conn.close();
  }
}

/** Run a DML statement and commit (stub tables only: never app tables behind the API). */
export async function execute(
  sql: string,
  binds: oracledb.BindParameters = {},
) {
  const conn = await connect();
  try {
    await conn.execute(sql, binds, { autoCommit: true });
  } finally {
    await conn.close();
  }
}

/** Run a query as the local System owner account (REG_OWNER, db/docker-init): it sees only
 * the owner views it was granted (db/dev/stub/003_owner_grants.sql). */
export async function queryAsOwner(sql: string) {
  const conn = await oracledb.getConnection({
    user: "REG_OWNER",
    password: "reg_owner",
    connectString: process.env.E2E_DB_DSN ?? "localhost:1521/XEPDB1",
  });
  try {
    await conn.execute(
      `ALTER SESSION SET CURRENT_SCHEMA = ${E2E_DB_USER}`,
    );
    const result = await conn.execute(sql);
    return {
      columns: (result.metaData ?? []).map((m) => m.name),
      rows: result.rows ?? [],
    };
  } finally {
    await conn.close();
  }
}
