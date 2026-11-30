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
import { execute, query } from "../helpers/db";
import { shell } from "../helpers/shell";

// P7 통합 테스트: Default System 자동 등록, 기존 Project에 적용, Milestone 알람 작업, S1 Project System 현황.
// Each test makes its own Product Type, so the defaults it sets touch no other test.

const BASE = API.replace(/\/api\/v1$/, "");
const CLOCK = `${BASE}/internal/dev/clock`;
const JOB = `${BASE}/internal/jobs/milestone-alarm`;
const TOKEN = {
  Authorization: `Bearer ${process.env.INTERNAL_API_TOKEN ?? "local-dev-token"}`,
};
const PM = { "X-User-Id": "pm01" };

test.afterEach(async ({ request }) => {
  await request.post(CLOCK, { data: { date: null } });
});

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

type Sys = { id: number; name: string };

async function system(
  r: APIRequestContext,
  prefix: string,
  scope: "P" | "PR",
  required = false,
): Promise<Sys> {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, scope);
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection({ ...textInput("k", "값"), required })],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, name: `${code} 이름` };
}

/** A Product Type of its own (PRODUCT_TYPE is an external table: the local stub). */
async function productType(prefix: string) {
  const code = unique(prefix);
  const name = `${code}타입`;
  await execute(
    "INSERT INTO PRODUCT_TYPE (PRODUCT_TYPE_CODE, NAME) VALUES (:c, :n)",
    { c: code, n: name },
  );
  return { code, name };
}

/** An ERP Project (stub) with ML2 of EVT1 on `ml2`. */
async function erpProject(pt: string, ml2: string) {
  const code = unique("P7E");
  await execute(
    "INSERT INTO DEV_ERP_PROJECT (PROJECT_CODE, PROJECT_NAME, PRODUCT_TYPE, PLM_CODE)" +
      " VALUES (:c, :n, :t, 'PLM-' || :c)",
    { c: code, n: `${code} 칩`, t: pt },
  );
  await execute(
    "INSERT INTO DEV_ERP_MILESTONE (PROJECT_CODE, REVISION, MS_CODE, MS_DATE)" +
      " VALUES (:c, 'Evt 1', 'ML2', TO_DATE(:d, 'YYYY-MM-DD'))",
    { c: code, d: ml2 },
  );
  return { code, name: `${code} 칩` };
}

async function project(
  r: APIRequestContext,
  productType: string,
  erp?: { code: string; name: string },
) {
  const code = erp?.code ?? unique("P7-");
  const name = erp?.name ?? code;
  const p = await pm<{ id: number }>(
    r,
    "post",
    "/projects",
    projectBody(code, name, { source: erp ? "ERP" : "LOCAL", productType }),
  );
  return { id: p.id, code, name };
}

const addRevision = (r: APIRequestContext, pid: number, name = "EVT1") =>
  pm<{ id: number }>(r, "post", `/projects/${pid}/revisions`, { name });

async function open(
  page: Page,
  path: string,
  user = "pm01",
): Promise<FrameLocator> {
  await page.goto(shell(user, path));
  return page.frameLocator("#app");
}

async function origins(pid: number) {
  return query<[number, string, string | null]>(
    "SELECT SYSTEM_ID, ORIGIN, REVISION_ID FROM R_REGISTRATION WHERE PROJECT_ID = :p ORDER BY SYSTEM_ID",
    { p: pid },
  );
}

/** The Milestone alarm mails of the Project (not the P9p 등록 완료 mails). */
async function mails(projectName: string) {
  return query<[string, string]>(
    "SELECT RECIPIENT, SUBJECT FROM DEV_MAIL_OUTBOX WHERE SUBJECT LIKE :s ORDER BY MAIL_ID",
    { s: `[Action needed]%${projectName}%` },
  );
}

async function runJob(r: APIRequestContext, today: string) {
  await r.post(CLOCK, { data: { date: today } });
  const res = await r.post(JOB, { headers: TOKEN });
  expect(res.ok()).toBeTruthy();
}

test("S10: a new Project registers its P defaults, a new Revision its PR defaults", async ({
  page,
  request,
}) => {
  const pt = await productType("PTA");
  const jira = await system(request, "E2EJIRA", "P");
  const dvfs = await system(request, "E2EDVFS", "PR");

  const app = await open(page, `/admin/defaults?ptype=${pt.code}`, "adm01");
  await expect(
    app.getByRole("tab", { name: `${pt.name} · 0` }),
  ).toHaveAttribute("aria-selected", "true");
  for (const s of [jira, dvfs]) {
    // The option list is virtual: narrow it down first (other stages leave many Systems).
    await app.getByLabel("추가할 System").fill(s.name);
    await app.getByTitle(s.name).click();
    await app.getByRole("button", { name: "추가", exact: true }).click();
    await expect(app.getByRole("cell", { name: s.name })).toBeVisible();
  }
  await expect(app.getByRole("tab", { name: `${pt.name} · 2` })).toBeVisible();

  const prj = await project(request, pt.code);
  expect(await origins(prj.id)).toEqual([[jira.id, "DEFAULT_SYS", null]]);
  const rev = await addRevision(request, prj.id);
  expect(await origins(prj.id)).toEqual([
    [jira.id, "DEFAULT_SYS", null],
    [dvfs.id, "DEFAULT_SYS", rev.id],
  ]);

  // one table row each (the 작업 cell's button names the System too, so match the row)
  const hub = await open(page, `/projects/${prj.id}`);
  const row = (name: string) =>
    hub.getByRole("row").filter({ has: hub.getByText(name, { exact: true }) });
  await expect(row(jira.name)).toHaveCount(1);
  await expect(row(dvfs.name)).toHaveCount(1);
});

test("S8: a default added later reaches existing Projects only through [적용]", async ({
  page,
  request,
}) => {
  const pt = await productType("PTB");
  const prj = await project(request, pt.code);
  const lib = await system(request, "E2ELIB", "P");

  const app = await open(
    page,
    `/admin/systems/${lib.id}?tab=defaults`,
    "adm01",
  );
  // The box turns checked once the save answers, so wait for it instead of check().
  await app.getByRole("checkbox", { name: pt.name }).click();
  await expect(app.getByRole("checkbox", { name: pt.name })).toBeChecked();
  await expect
    .poll(() =>
      query("SELECT 1 FROM R_PTYPE_DEFAULT_SYS WHERE PRODUCT_TYPE_CODE = :c", {
        c: pt.code,
      }),
    )
    .toHaveLength(1);
  expect(await origins(prj.id)).toEqual([]); // not applied by itself

  await app
    .getByRole("button", { name: "기존 진행 중 Project에 적용…" })
    .click();
  const dialog = app.getByRole("dialog");
  await expect(dialog.getByRole("cell", { name: prj.name })).toBeVisible();
  await dialog.getByRole("button", { name: "1건 등록" }).click();
  await expect(dialog).toBeHidden();
  expect(await origins(prj.id)).toEqual([[lib.id, "DEFAULT_SYS", null]]);
});

test("milestone-alarm: one D-14 mail for all recipients, once, and none after IN_PROGRESS", async ({
  page,
  request,
}) => {
  const pt = await productType("PTC");
  const erp = await erpProject(pt.code, "2026-11-20");
  const perf = await system(request, "E2EPERF", "PR", true);
  await admin.put(request, `/admin/systems/${perf.id}/owners`, {
    userIds: ["adm02"],
  });

  const app = await open(
    page,
    `/admin/systems/${perf.id}?tab=defaults`,
    "adm01",
  );
  await app.getByRole("button", { name: "+ 규칙" }).click();
  const dialog = app.getByRole("dialog");
  await dialog.getByLabel("Product Type").click();
  await app.getByTitle(pt.name).click();
  await dialog.getByLabel("Milestone").click();
  await app.getByTitle("ML2").click();
  await dialog.getByLabel("사전 알림 일수").fill("30, 14, 7");
  await dialog.getByRole("button", { name: "저장" }).click();
  await expect(app.getByText("D-14")).toBeVisible();

  const prj = await project(request, pt.code, erp);
  const rev = await addRevision(request, prj.id);
  await runJob(request, "2026-11-10"); // 10 days left: the D-14 step
  let sent = await mails(prj.name);
  expect(sent.map((m) => m[0])).toEqual([
    "adm02@example.com, pm01@example.com",
  ]);
  expect(sent.every((m) => m[1].includes("D-14"))).toBe(true);
  await runJob(request, "2026-11-10");
  expect(await mails(prj.name)).toHaveLength(1);

  await pm(request, "post", "/registrations", {
    systemId: perf.id,
    projectId: prj.id,
    revisionId: rev.id,
    changes: [{ inputKey: "k", item: null, values: ["v"] }],
  });
  await runJob(request, "2026-11-15"); // the D-7 step, but registered: no mail
  sent = await mails(prj.name);
  expect(sent).toHaveLength(1);
});

test("S1: a row's 남은 일 cards lead to the right screen; the hub returns to the same list @smoke", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1280, height: 560 });
  const pt = await productType("PTD");
  const erp = await erpProject(pt.code, "2026-11-20");
  const perf = await system(request, "E2EPERF", "PR");
  await admin.post(request, `/admin/systems/${perf.id}/alarm-rules`, {
    productType: pt.code,
    milestone: "ML2",
    days: [14],
  });
  const bus = await system(request, "E2EBUS", "P", true);
  const prj = await project(request, pt.code, erp);
  const rev = await addRevision(request, prj.id);
  await pm(request, "post", "/registrations", {
    systemId: bus.id,
    projectId: prj.id,
  });
  await request.post(CLOCK, { data: { date: "2026-11-10" } });

  let app = await open(page, `/overview?q=${prj.code}`);
  const row = app.getByRole("row").filter({ hasText: prj.code });
  // no alert bar; the row lists both: PERF's due cell first, then BUS's 입력 필요 (ADR-0038)
  await expect(app.getByText("Project 알림", { exact: true })).toHaveCount(0);
  const due = row.getByRole("link", { name: `Add ${perf.name} EVT1` });
  await expect(due).toContainText("Add by ML2 (26-11-20) · D-10");
  const input = row.getByRole("link", {
    name: `Enter details for ${bus.name} Per Project`,
  });
  await expect(input).toContainText("1 required field left");
  await expect(row.getByText("EVT1", { exact: true })).toBeVisible(); // the Revision column

  await due.click(); // → S4 with the System and Revision picked: the input step
  await expect(page.getByTestId("route")).toContainText(
    `/projects/${prj.id}/systems/new?revision=${rev.id}&system=${perf.id}`,
  );
  await expect(app.getByText(perf.name).first()).toBeVisible();

  // Filters, openings and scroll come back through the hub's [Project System 현황으로].
  // Enough rows to scroll:
  for (let i = 0; i < 15; i++) await project(request, pt.code);
  app = await open(page, "/overview?status=all&adv=1");
  const target = app.getByRole("row").filter({ hasText: prj.code });
  await expect(target).toBeVisible();
  const root = app.locator("[data-scroll-root]");
  await root.evaluate((el) => (el.scrollTop = 120));
  const top = await root.evaluate((el) => el.scrollTop);
  await expect(page.getByTestId("route")).toContainText(`scroll=${top}`);
  await target.getByRole("link").first().dispatchEvent("click");
  await expect(page.getByTestId("route")).toContainText(`/projects/${prj.id}`);
  await app.getByRole("link", { name: "Go to Project Systems" }).click();
  await expect(page.getByTestId("route")).toContainText("status=all");
  await expect(page.getByTestId("route")).toContainText("adv=1");
  await expect(app.getByLabel("System filter")).toBeVisible();
  await expect(
    app.getByRole("row").filter({ hasText: prj.code }),
  ).toBeVisible();
  await expect.poll(() => root.evaluate((el) => el.scrollTop)).toBe(top);
});

test("a closed Project gets no recommendation and no alarm", async ({
  page,
  request,
}) => {
  const pt = await productType("PTE");
  const erp = await erpProject(pt.code, "2026-11-20");
  const perf = await system(request, "E2EPERF", "PR");
  await admin.post(request, `/admin/systems/${perf.id}/alarm-rules`, {
    productType: pt.code,
    milestone: "ML2",
    days: [14],
  });
  const prj = await project(request, pt.code, erp);
  await addRevision(request, prj.id);
  await pm(request, "patch", `/projects/${prj.id}`, { status: "CLOSED" });

  await runJob(request, "2026-11-10");
  expect(await mails(prj.name)).toHaveLength(0);

  const app = await open(page, `/overview?status=all&q=${prj.code}`);
  const row = app.getByRole("row").filter({ hasText: prj.code });
  await expect(row).toBeVisible();
  await expect(row.getByText("Closed", { exact: true })).toBeVisible();
  // no 추가 필요 card for PERF's due alarm
  await expect(row.getByRole("link", { name: /추가하기|^Add .+ (EVT\d+|Per Project)$/ })).toHaveCount(0);

  const hub = await open(page, `/projects/${prj.id}`);
  await expect(hub.getByText("EVT1", { exact: true })).toBeVisible();
  // no alarm in the 남은 일 panel either (P9e: the hub has no recommendation card)
  const panel = hub.getByRole("region", { name: "To-do" });
  await expect(panel).toBeVisible();
  await expect(panel.getByText(/추가 필요|Needs adding|Add by/)).toHaveCount(0);
});
