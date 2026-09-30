import oracledb from "oracledb";

// Direct DB access for assertions the UI cannot show (app schema in the compose XE).
export async function query<T = unknown[]>(
  sql: string,
  binds: oracledb.BindParameters = {},
) {
  const conn = await oracledb.getConnection({
    user: process.env.DB_USER ?? "REG",
    password: process.env.DB_PASSWORD ?? "reg",
    connectString: process.env.E2E_DB_DSN ?? "localhost:1521/XEPDB1",
  });
  try {
    const result = await conn.execute<T>(sql, binds);
    return result.rows ?? [];
  } finally {
    await conn.close();
  }
}
