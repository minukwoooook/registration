import type { APIRequestContext } from "@playwright/test";

// Test-data setup through the backend API (docs/implementation-plan.md → 테스트 데이터).
// backend-e2e (compose profile e2e, schema REG_E2E, P9zy).
export const API = process.env.E2E_API_URL ?? "http://localhost:8001/api/v1";
const ADMIN = { "X-User-Id": "adm01" };

async function call<T>(
  request: APIRequestContext,
  method: "get" | "post" | "put" | "patch" | "delete",
  path: string,
  data?: unknown,
): Promise<T> {
  const r = await request[method](`${API}${path}`, { headers: ADMIN, data });
  if (!r.ok())
    throw new Error(
      `${method.toUpperCase()} ${path} → ${r.status()} ${await r.text()}`,
    );
  return r.status() === 204 ? (undefined as T) : ((await r.json()) as T);
}

export const admin = {
  get: <T>(r: APIRequestContext, path: string) => call<T>(r, "get", path),
  post: <T>(r: APIRequestContext, path: string, data?: unknown) =>
    call<T>(r, "post", path, data),
  put: <T>(r: APIRequestContext, path: string, data?: unknown) =>
    call<T>(r, "put", path, data),
};

export const unique = (prefix: string) => `${prefix}${Date.now() % 1_000_000}`;

/** A POST /projects body: all six fields are required (P9m, P9n). An ERP row a test inserts
 *  for `code` must carry PLM_CODE `PLM-<code>`; its empty PLM values take the ones here. The
 *  PRA Date (the default support end) is far ahead unless a test sets it. */
export const projectBody = (
  code: string,
  name: string,
  extra: {
    source?: "LOCAL" | "ERP";
    productType?: string;
    praDate?: string;
  } = {},
) => ({
  code,
  name,
  source: "LOCAL",
  productType: "SOC",
  plmCode: `PLM-${code}`,
  plmName: `${name} PLM`,
  praDate: "2099-12-31",
  ...extra,
});

export async function createQuery(
  r: APIRequestContext,
  purpose: string,
  sqlText: string,
) {
  return (
    await admin.post<{ id: number }>(r, "/admin/queries", { purpose, sqlText })
  ).id;
}

/** A Block-like Sub Category type (Revision needed) with a list query. */
export async function ensureBlockType(
  r: APIRequestContext,
  typeCode = "E2E_BLOCK",
) {
  const types = await admin.get<{ typeCode: string }[]>(
    r,
    "/admin/subcat-types",
  );
  if (types.some((t) => t.typeCode === typeCode)) return typeCode;
  const listQueryId = await createQuery(
    r,
    "SUBCAT_LIST",
    "SELECT BLOCK_NAME VALUE FROM DEV_BLOCK",
  );
  await admin.post(r, "/admin/subcat-types", {
    typeCode,
    typeName: "E2E Block",
    listQueryId,
    needRevision: true,
  });
  return typeCode;
}

export async function createSystem(
  r: APIRequestContext,
  code: string,
  scope: "P" | "PR",
  group = "Core",
) {
  return admin.post<{ id: number }>(r, "/admin/systems", {
    systemCode: code,
    systemName: `${code} 이름`,
    scope,
    systemGroup: group,
  });
}

export const textInput = (inputKey: string, label = inputKey) => ({
  inputKey,
  type: "TEXT",
  label,
  required: false,
  attrs: [],
  options: [],
});

export const commonSection = (...inputs: unknown[]) => ({
  sectionKey: "common",
  name: "공통",
  subcatType: null,
  minItems: 0,
  inputs,
});
