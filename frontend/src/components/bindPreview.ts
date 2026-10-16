// S8 상태 체크 "실행될 쿼리": the SQL with the sample's values in place of its binds, for
// reading only. The server still runs it with binds; values never go into the SQL it runs.
// String literals and comments are kept as they are.
const TOKEN = /'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\/|:([A-Za-z_][A-Za-z0-9_]*)/g;

/** The bind names the SQL uses (lower-cased), not counting those in literals or comments. */
export function usedBinds(sql: string): Set<string> {
  const names = new Set<string>();
  for (const m of sql.matchAll(TOKEN)) if (m[1]) names.add(m[1].toLowerCase());
  return names;
}

export function fillBinds(sql: string, values: Record<string, string | null>): string {
  return sql.replace(TOKEN, (token, name?: string) => {
    if (!name) return token;
    const key = name.toLowerCase();
    if (!(key in values)) return token;
    const v = values[key];
    return v == null ? "NULL" : `'${v.replace(/'/g, "''")}'`;
  });
}
