import {
  expect,
  test,
  type APIRequestContext,
  type FrameLocator,
  type Page,
} from "@playwright/test";
import {
  admin,
  API,
  commonSection,
  createSystem,
  projectBody,
  textInput,
  unique,
} from "../helpers/api";
import { query, queryAsOwner } from "../helpers/db";
import { publishDraft } from "../helpers/s8";
import { shell } from "../helpers/shell";

// P9 통합 테스트: 버전 일괄 적용(S8, RETIRED, IN_VERSION_YN), S12 값 비교, 담당자 계정의
// PIVOT SQL, recompute-status(DONE, 이벤트 DATE).

const BASE = API.replace(/\/api\/v1$/, "");
const CLOCK = `${BASE}/internal/dev/clock`;
const RECOMPUTE = `${BASE}/internal/jobs/recompute-status`;
const TOKEN = {
  Authorization: `Bearer ${process.env.INTERNAL_API_TOKEN ?? "local-dev-token"}`,
};
const PM = { "X-User-Id": "pm01" };

async function pm<T>(
  r: APIRequestContext,
  method: "post" | "patch",
  path: string,
  data?: unknown,
): Promise<T> {
  const res = await r[method](`${API}${path}`, { headers: PM, data });
  if (!res.ok())
    throw new Error(`${method} ${path} → ${res.status()} ${await res.text()}`);
  return (await res.json()) as T;
}

const required = (key: string, label: string, extra = {}) => ({
  ...textInput(key, label),
  required: true,
  ...extra,
});

const withDefault = (key: string, label: string, value: string) =>
  required(key, label, {
    attrs: [
      { key: "default_source", values: ["STATIC"] },
      { key: "default_value", values: [value] },
    ],
  });

const parts = (...inputs: unknown[]) => ({
  sectionKey: "parts",
  name: "Parts",
  subcatType: "USER_DEFINED",
  minItems: 0,
  inputs,
});

async function publish(
  r: APIRequestContext,
  prefix: string,
  scope: "P" | "PR",
  ...sections: unknown[]
) {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, scope);
  await admin.put(r, `/admin/systems/${id}/draft`, { sections });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, code, name: `${code} 이름` };
}

async function project(r: APIRequestContext, revisions: string[], praDate?: string) {
  const code = unique("P9-");
  const p = await pm<{ id: number }>(
    r,
    "post",
    "/projects",
    projectBody(code, `${code} 칩`, praDate ? { praDate } : {}),
  );
  const revs = [];
  for (const name of revisions)
    revs.push(await pm<{ id: number }>(r, "post", `/projects/${p.id}/revisions`, { name }));
  return { id: p.id, code, name: `${code} 칩`, revs: revs.map((x) => x.id) };
}

const register = (
  r: APIRequestContext,
  systemId: number,
  projectId: number,
  revisionId: number | null,
  changes: unknown[] = [],
  itemsAdded: unknown[] = [],
) =>
  pm<{ id: number; status: string }>(r, "post", "/registrations", {
    systemId,
    projectId,
    revisionId,
    changes,
    itemsAdded,
  });

const cell = (inputKey: string, values: string[], item: string | null = null) => ({
  inputKey,
  item,
  values,
});

async function open(page: Page, path: string, user = "pm01"): Promise<FrameLocator> {
  await page.goto(shell(user, path));
  return page.frameLocator("#app");
}

test("publish v2 → bulk apply preview → apply: defaults filled, dropped values kept, v1 retired @smoke", async ({
  page,
  request,
}) => {
  const s = await publish(
    request,
    "E2EVA",
    "PR",
    commonSection(required("a", "A 값"), textInput("old", "옛 값")),
  );
  const prj = await project(request, ["EVT0", "EVT1"]);
  const r0 = await register(request, s.id, prj.id, prj.revs[0], [
    cell("a", ["x"]),
    cell("old", ["keep"]),
  ]);
  const r1 = await register(request, s.id, prj.id, prj.revs[1], [cell("a", ["y"])]);
  // v2 adds a required Input with a default and drops `old`
  await admin.post(request, `/admin/systems/${s.id}/draft`);
  await admin.put(request, `/admin/systems/${s.id}/draft`, {
    sections: [commonSection(required("a", "A 값"), withDefault("pd", "Power", "PD_MAIN"))],
  });

  const app = await open(page, `/admin/systems/${s.id}?tab=inputs`, "adm01");
  await publishDraft(app, "v2");
  await expect(app.getByText("v1 → v2 일괄 적용 미리보기")).toBeVisible();
  await expect(app.getByText("v1 → v2 변경 요약")).toBeVisible();
  await expect(app.getByText("Input 추가 · common › pd")).toBeVisible();
  const row0 = app.getByRole("row", { name: new RegExp(`${prj.name}/EVT0`) });
  await expect(row0.getByRole("checkbox")).toBeChecked();
  await expect(row0.getByText("pd 기본값 PD_MAIN")).toBeVisible();
  await expect(app.getByTestId("kpi-incomplete")).toHaveText("0");

  await app.getByRole("button", { name: "선택 2건을 v2로 적용" }).click();
  await app.getByRole("button", { name: "적용", exact: true }).click();
  await expect(app.getByText("2건을 v2로 적용했습니다 · v1 종료")).toBeVisible();
  await expect(app.getByText("적용할 옛 버전의 등록이 없습니다")).toBeVisible();

  const versions = await query<[number, number]>(
    "SELECT r.REG_ID, v.VERSION_NO FROM R_REGISTRATION r" +
      " JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = r.SYS_VERSION_ID" +
      " WHERE r.REG_ID IN (:a, :b) ORDER BY r.REG_ID",
    { a: r0.id, b: r1.id },
  );
  expect(versions).toEqual([
    [r0.id, 2],
    [r1.id, 2],
  ]);
  const kept = await query<[string, string, string, string]>(
    "SELECT INPUT_KEY, VALUE_TEXT, VALUE_SOURCE, IN_VERSION_YN FROM R_V_REG_VALUE" +
      " WHERE SYSTEM_CODE = :s AND REVISION_NAME = 'EVT0' ORDER BY INPUT_KEY",
    { s: s.code },
  );
  expect(kept).toEqual([
    ["a", "x", "USER", "Y"],
    ["old", "keep", "USER", "N"],
    ["pd", "PD_MAIN", "DEFAULT", "Y"],
  ]);
  const states = await admin.get<{ versionNo: number | null; state: string }[]>(
    request,
    `/admin/systems/${s.id}/versions`,
  );
  expect(states.map((v) => [v.versionNo, v.state])).toEqual([
    [2, "PUBLISHED"],
    [1, "RETIRED"],
  ]);
});

test("S12: compare three Projects' values — differences marked, a missing Item shown", async ({
  page,
  request,
}) => {
  const s = await publish(
    request,
    "E2ECMP",
    "PR",
    commonSection(textInput("jira", "Jira Key")),
    parts(textInput("spec", "Spec 경로")),
  );
  const projects = [];
  for (const [jira, items] of [
    ["J-A", ["CPU"]],
    ["J-A", ["CPU"]],
    ["J-C", ["CPU", "NPU"]],
  ] as const) {
    const prj = await project(request, ["EVT0"]);
    await register(
      request,
      s.id,
      prj.id,
      prj.revs[0],
      [cell("jira", [jira]), ...items.map((it) => cell("spec", [`/${it}`], it))],
      items.map((name) => ({ sectionKey: "parts", name })),
    );
    projects.push(prj);
  }

  const app = await open(page, `/systems/${s.id}`);
  await expect(app.getByRole("heading", { name: s.name })).toBeVisible();
  for (const prj of projects)
    await app
      .getByRole("row", { name: new RegExp(prj.name) })
      .getByRole("checkbox")
      .check();
  await app.getByRole("button", { name: "Compare 3 selected" }).click();
  await expect(app.getByRole("tab", { name: "Compare values", selected: true })).toBeVisible();

  const jira = app.getByRole("row", { name: /^Jira Key/ });
  await expect(jira.locator("td[data-base]")).toHaveText("J-A");
  await expect(jira.locator("td[data-diff]")).toHaveCount(1);
  await expect(jira.locator("td[data-diff]")).toHaveText("J-C");
  await expect(app.getByText("NPU", { exact: true })).toBeVisible();
  await expect(app.getByText("No Items")).toHaveCount(2);
  await expect(app.getByText("2 different values · 1 Items on one side only")).toBeVisible();

  await app.getByRole("checkbox", { name: "Differences only" }).check();
  await expect(app.getByRole("row", { name: /^Spec 경로/ })).toHaveCount(1); // NPU only
});

test("the copied PIVOT SQL gives one wide row per Registration to the owner account", async ({
  page,
  context,
  request,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const s = await publish(
    request,
    "E2EPIV",
    "PR",
    commonSection(textInput("jira", "Jira Key"), textInput("path", "경로")),
  );
  const prj = await project(request, ["EVT0", "EVT1"]);
  await register(request, s.id, prj.id, prj.revs[0], [
    cell("jira", ["J-1"]),
    cell("path", ["/p"]),
  ]);
  await register(request, s.id, prj.id, prj.revs[1], [cell("jira", ["J-2"])]);

  const app = await open(page, `/admin/systems/${s.id}?tab=pivot`, "adm01");
  await expect(app.locator("pre").filter({ hasText: "PIVOT (" })).toContainText(
    "PIVOT (MAX(VALUE_TEXT)",
  );
  await app.getByRole("button", { name: "PIVOT SQL 복사" }).click();
  const sql = await page.evaluate(() => navigator.clipboard.readText());
  expect(sql).toContain(`s.SYSTEM_CODE = '${s.code}'`);

  const { columns, rows } = await queryAsOwner(sql);
  // PROJECT_ID tells apart Projects sharing a code (P9zzm, ADR-0044)
  expect(columns).toEqual(["PROJECT_CODE", "PROJECT_ID", "REVISION_NAME", "jira", "path"]);
  expect(rows).toEqual([
    [prj.code, prj.id, "EVT0", "J-1", "/p"],
    [prj.code, prj.id, "EVT1", "J-2", null],
  ]);

  // the long-format SQL: one row per value as INPUT_DATA (P9zzf)
  await app.getByRole("button", { name: "값 목록 SQL 복사" }).click();
  const longSql = await page.evaluate(() => navigator.clipboard.readText());
  const long = await queryAsOwner(longSql);
  expect(long.columns.at(-1)).toBe("INPUT_DATA");
  // by name: P9zzs put INPUT_GROUP_NAME beside SECTION_KEY and shifted the positions
  const col = (name: string) => long.columns.indexOf(name);
  const [rev, key, data] = [col("REVISION_NAME"), col("INPUT_KEY"), col("INPUT_DATA")];
  expect(long.rows.map((r) => [r[rev], r[key], r[data]])).toEqual([
    ["EVT0", "jira", "J-1"],
    ["EVT0", "path", "/p"],
    ["EVT1", "jira", "J-2"],
  ]);
});

test("moving today past the support end and running recompute-status makes it DONE", async ({
  request,
}) => {
  await request.post(CLOCK, { data: { date: "2027-01-10" } });
  try {
    const s = await publish(request, "E2EDONE", "PR", commonSection(textInput("a", "A")));
    const prj = await project(request, ["EVT0"], "2027-02-28");
    const reg = await register(request, s.id, prj.id, prj.revs[0]);
    expect(reg.status).toBe("IN_PROGRESS");

    await request.post(CLOCK, { data: { date: "2027-03-01" } });
    const res = await request.post(RECOMPUTE, { headers: TOKEN });
    expect(res.ok()).toBeTruthy();
    expect((await res.json()).changed).toBeGreaterThanOrEqual(1);
    expect(
      await query("SELECT STATUS FROM R_REGISTRATION WHERE REG_ID = :r", { r: reg.id }),
    ).toEqual([["DONE"]]);
    expect(
      await query(
        "SELECT FROM_VALUE, TO_VALUE, CHANGED_BY FROM R_REG_EVENT_HIST" +
          " WHERE REG_ID = :r AND REASON = 'DATE'",
        { r: reg.id },
      ),
    ).toEqual([["IN_PROGRESS", "DONE", "SYSTEM"]]);
  } finally {
    // back to the real date for the other scenarios
    await request.post(CLOCK, { data: { date: null } });
    await request.post(RECOMPUTE, { headers: TOKEN });
  }
});
