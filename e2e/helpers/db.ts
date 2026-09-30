import oracledb from "oracledb";

// Direct DB access (app schema in the compose XE): assertions the UI cannot show, and changes
// to the local stubs of external tables (e.g. an ERP value changing).

async function connect() {
  return oracledb.getConnection({
    user: process.env.DB_USER ?? "REG",
    password: process.env.DB_PASSWORD ?? "reg",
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
