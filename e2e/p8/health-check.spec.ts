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
import { query } from "../helpers/db";
import { shell } from "../helpers/shell";

// P8 통합 테스트: Health Check 쿼리(S8), health-check 작업과 FAIL 연속 2회 메일, 타임아웃,
// S6 히트맵(칸 우선순위, 체크 없음), [지금 체크] 진행률.

const BASE = API.replace(/\/api\/v1$/, "");
const JOB = `${BASE}/internal/jobs/health-check`;
const TOKEN = {
  Authorization: `Bearer ${process.env.INTERNAL_API_TOKEN ?? "local-dev-token"}`,
};
const PM = { "X-User-Id": "pm01" };
// FAIL while the Registration's k is 'bad'; no row (OK) otherwise.
const SPEC_SQL =
  "SELECT 'FAIL' STATUS, 'spec 없음: ' || :project_code MESSAGE FROM DUAL WHERE :in_k = 'bad'";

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
): Promise<Sys> {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, scope);
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection(textInput("k", "값"))],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  await admin.put(r, `/admin/systems/${id}/owners`, { userIds: ["adm02"] });
  return { id, name: `${code} 이름` };
}

async function project(r: APIRequestContext) {
  const code = unique("P8-");
  const p = await pm<{ id: number }>(
    r,
    "post",
    "/projects",
    projectBody(code, `${code} 칩`),
  );
  return { id: p.id, code, name: `${code} 칩` };
}

const addRevision = (r: APIRequestContext, pid: number, name: string) =>
  pm<{ id: number }>(r, "post", `/projects/${pid}/revisions`, { name });

const register = (
  r: APIRequestContext,
  systemId: number,
  projectId: number,
  revisionId: number | null,
  k: string,
) =>
  pm<{ id: number; status: string }>(r, "post", "/registrations", {
    systemId,
    projectId,
    revisionId,
    changes: [{ inputKey: "k", item: null, values: [k] }],
  });

async function open(
  page: Page,
  path: string,
  user = "pm01",
): Promise<FrameLocator> {
  await page.goto(shell(user, path));
  return page.frameLocator("#app");
}

async function latest(regId: number) {
  const rows = await query<[string, string, number]>(
    "SELECT STATUS, MESSAGE, FAIL_COUNT FROM R_HEALTH_LATEST WHERE REG_ID = :r",
    { r: regId },
  );
  return rows[0] ?? null;
}

/** The mails of the Project, named `<Project Code> (<NickName>)` (ADR-0048). */
async function mails(prj: { code: string; name: string }) {
  return query<[string, string]>(
    "SELECT RECIPIENT, SUBJECT FROM DEV_MAIL_OUTBOX WHERE SUBJECT LIKE :s ORDER BY MAIL_ID",
    { s: `[상태 체크 오류] ${prj.code} (${prj.name})%` },
  );
}

async function runJob(r: APIRequestContext) {
  const res = await r.post(JOB, { headers: TOKEN });
  expect(res.ok()).toBeTruthy();
}

test("S8 → health-check: two FAILs in a row mail the Owner once; an OK resets the count", async ({
  page,
  request,
}) => {
  const dvfs = await system(request, "E2EHC", "PR");
  const prj = await project(request);
  const evt0 = await addRevision(request, prj.id, "EVT0");
  const reg = await register(request, dvfs.id, prj.id, evt0.id, "bad");
  expect(reg.status).toBe("IN_PROGRESS");

  const app = await open(page, `/admin/systems/${dvfs.id}?tab=health`, "adm01");
  // Turning it on with no query writes an example that cannot be saved as is.
  await app.getByText("사용", { exact: true }).click();
  await expect(app.getByLabel("SQL")).toHaveValue(
    /<STATUS_COLUMN> AS STATUS, <MESSAGE_COLUMN> AS MESSAGE\nFROM <YOUR_STATUS_TABLE>/,
  );
  await expect(app.getByRole("button", { name: "저장" })).toBeDisabled();
  await app.getByLabel("SQL").fill(SPEC_SQL);
  const run = app.getByRole("button", { name: "테스트 실행" });
  await expect(run).toBeDisabled(); // the sample is required
  await app.getByLabel("샘플 Project").fill(prj.code);
  await app.getByTitle(`${prj.code} · ${prj.name}`).click();
  await app.getByLabel("샘플 Revision").click();
  await app.getByTitle("EVT0", { exact: true }).click();
  // This System's Registration there fills :in_k with its saved value.
  await expect(app.getByLabel(":in_k 값")).toHaveValue("bad");
  await expect(app.getByTestId("sql-preview")).toContainText(
    `'spec 없음: ' || '${prj.code}' MESSAGE FROM DUAL WHERE 'bad' = 'bad'`,
  );
  await run.click();
  await expect(app.getByTestId("verdict")).toHaveText("FAIL");
  expect(await latest(reg.id)).toBeNull(); // a test run stores nothing
  await app.getByRole("button", { name: "저장" }).click();
  await expect(
    app.getByRole("radio", { name: "사용", exact: true }),
  ).toBeChecked();
  await expect
    .poll(
      async () =>
        (
          await admin.get<{ healthCheck: boolean }>(
            request,
            `/admin/systems/${dvfs.id}`,
          )
        ).healthCheck,
    )
    .toBe(true);

  await runJob(request);
  expect(await latest(reg.id)).toEqual(["FAIL", `spec 없음: ${prj.code}`, 1]);
  expect(await mails(prj)).toEqual([]);
  await runJob(request);
  expect(await mails(prj)).toEqual([
    [
      "adm02@example.com",
      `[상태 체크 오류] ${prj.code} (${prj.name})/EVT0 · ${dvfs.name}`,
    ],
  ]);
  await runJob(request);
  expect((await latest(reg.id))?.[2]).toBe(3);
  expect(await mails(prj)).toHaveLength(1);

  await pm(request, "patch", `/registrations/${reg.id}/values`, {
    changes: [{ inputKey: "k", item: null, values: ["good"] }],
  });
  await runJob(request);
  expect(await latest(reg.id)).toEqual(["OK", "No issues", 0]);

  const basicTab = app.getByRole("tab", { name: "기본 정보" });
  const healthTab = app.getByRole("tab", { name: "상태 체크" });
  await basicTab.click();
  // Wait for the route-backed tab change before clicking the previously active tab.
  await expect(basicTab).toHaveAttribute("aria-selected", "true");
  await healthTab.click();
  await expect(healthTab).toHaveAttribute("aria-selected", "true");
  await expect(app.getByTestId("recent-item")).toContainText(
    `${prj.name}/EVT0`,
  );
});

test("a check query that times out is a FAIL with its reason", async ({
  request,
}) => {
  test.setTimeout(60_000);
  const slow = await system(request, "E2ESLOW", "P");
  const prj = await project(request);
  const reg = await register(request, slow.id, prj.id, null, "x");
  await admin.put(request, `/admin/systems/${slow.id}/health-query`, {
    sqlText:
      "SELECT 'OK' STATUS, TO_CHAR(COUNT(*)) MESSAGE FROM ALL_OBJECTS a, ALL_OBJECTS b, ALL_OBJECTS c",
    use: true,
  });
  try {
    const res = await request.post(`${API}/health/${reg.id}/run`, {
      headers: PM,
    });
    expect(res.ok()).toBeTruthy();
    expect(await latest(reg.id)).toEqual([
      "FAIL",
      "Check query failed: TIMEOUT 5000 ms",
      1,
    ]);
  } finally {
    // Keep later health-check runs fast: this System stops being a target.
    await admin.put(request, `/admin/systems/${slow.id}/health-query`, {
      sqlText: null,
      use: false,
    });
  }
});

test("S6: a PR cell shows its worst Revision, no query is green; [지금 체크] refreshes @smoke", async ({
  page,
  request,
}) => {
  const perf = await system(request, "E2EHP", "PR");
  const jira = await system(request, "E2EHJ", "P");
  await admin.put(request, `/admin/systems/${perf.id}/health-query`, {
    sqlText: SPEC_SQL,
    use: true,
  });
  const prj = await project(request);
  const evt0 = await addRevision(request, prj.id, "EVT0");
  const evt1 = await addRevision(request, prj.id, "EVT1");
  const bad = await register(request, perf.id, prj.id, evt0.id, "bad");
  await register(request, perf.id, prj.id, evt1.id, "good");
  await register(request, jira.id, prj.id, null, "x");

  const app = await open(page, `/health?projectIds=${prj.id}`);
  const row = app.getByRole("row", { name: new RegExp(prj.name) });
  // Nothing checked yet: a checked System shows OK until its first check.
  await expect(row.getByLabel(`${perf.name}: Healthy`)).toBeVisible();

  await app.getByRole("button", { name: "Check now" }).click();
  await expect(row.getByLabel(`${perf.name}: Error`)).toBeVisible({
    timeout: 15_000,
  });
  expect((await latest(bad.id))?.[0]).toBe("FAIL");
  await expect(row.getByLabel(`${jira.name}: Healthy`)).toBeVisible();

  await row.getByLabel(`${jira.name}: Healthy`).hover();
  await expect(app.getByRole("tooltip")).toContainText("No check");
  await row.getByLabel(`${perf.name}: Error`).hover();
  const tip = app.getByRole("tooltip").filter({ hasText: perf.name });
  await expect(tip).toContainText("EVT0Error1 in a row");
  await expect(tip).toContainText("EVT1Healthy");

  await app.getByText("By Revision").click();
  await expect(
    app.getByRole("row", { name: /EVT1/ }).getByLabel(`${perf.name}: Healthy`),
  ).toBeVisible();
  await expect(
    app.getByRole("row", { name: /EVT0/ }).getByLabel(`${perf.name}: Error`),
  ).toBeVisible();

  await app
    .getByRole("row", { name: /EVT0/ })
    .getByLabel(`${perf.name}: Error`)
    .click();
  const drawer = app.getByRole("dialog");
  await drawer.getByRole("button", { name: "Check history" }).click();
  await expect(
    drawer.getByText(`spec 없음: ${prj.code}`).first(),
  ).toBeVisible();
  await drawer.getByRole("link", { name: "Open form" }).click();
  await expect(app.getByText(perf.name).first()).toBeVisible();
});
