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
import { execute } from "../helpers/db";
import { shell } from "../helpers/shell";

// P9b 통합 테스트: 허브(S3)의 등록 표(System Group → System → 상태). P9e에서 허브의 추천 System
// 카드를 없앴다: 알람이 도래한 추천은 남은 일 패널에, 나머지 추천은 S4 [추천]에만 나온다.

const PM = { "X-User-Id": "pm01" };
const ADMIN = { "X-User-Id": "adm01" };
const CLOCK = `${API.replace(/\/api\/v1$/, "")}/internal/dev/clock`;

test.afterEach(async ({ request }) => {
  await request.post(CLOCK, { data: { date: null } });
});

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(shell("pm01", path));
  return page.frameLocator("#app");
}

async function publish(
  r: APIRequestContext,
  prefix: string,
  scope: "P" | "PR",
  group: string,
) {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, scope, group);
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection(textInput("x"))],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, code, name: `${code} 이름` };
}

async function pm<T>(r: APIRequestContext, path: string, data: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()) as T;
}

const register = (
  r: APIRequestContext,
  systemId: number,
  projectId: number,
  revisionId: number | null = null,
) =>
  pm(r, "/registrations", {
    systemId,
    projectId,
    revisionId,
    changes: [],
    itemsAdded: [],
  });

test("registered Systems sit in Group → System tables; the hub shows no recommendation card", async ({
  page,
  request,
}) => {
  // base (P, group A) → succ (PR, group A); loose (P) is 미분류.
  const group = unique("Hub");
  const base = await publish(request, "HUBBASE", "P", group);
  const loose = await publish(request, "HUBLOOSE", "P", group);
  const succ = await publish(request, "HUBSUCC", "PR", group);
  const res = await request.patch(`${API}/admin/systems/${base.id}`, {
    headers: ADMIN,
    data: { description: "기준 정보 연동" },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  await execute(
    "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = NULL WHERE SYSTEM_ID = :id",
    { id: loose.id },
  );
  await admin.put(request, `/admin/systems/${succ.id}/predecessors`, {
    systemIds: [base.id],
  });
  const code = unique("HUBP");
  const prj = await pm<{ id: number }>(
    request,
    "/projects",
    projectBody(code, `${code} 칩`),
  );
  const evt0 = await pm<{ id: number }>(
    request,
    `/projects/${prj.id}/revisions`,
    { name: "EVT0" },
  );
  const evt1 = await pm<{ id: number }>(
    request,
    `/projects/${prj.id}/revisions`,
    { name: "EVT1" },
  );
  await register(request, loose.id, prj.id);
  await register(request, base.id, prj.id);

  let app = await open(page, `/projects/${prj.id}`);
  const card = (title: string) =>
    app.locator(".ant-card").filter({ hasText: title });

  // Project 공통: Group, then System with its description; 미분류 last
  const common = card("Project 공통 System");
  await expect(common.getByRole("columnheader")).toHaveText([
    "System Group",
    "System",
    "상태",
  ]);
  const rows = common.getByRole("row");
  await expect(rows.nth(1)).toContainText(group);
  await expect(rows.nth(1)).toContainText(base.name);
  await expect(rows.nth(1)).toContainText("기준 정보 연동");
  await expect(rows.nth(1)).toContainText("입력 완료");
  await expect(rows.nth(2)).toContainText("미분류");
  await expect(rows.nth(2)).toContainText(loose.name);

  // the successor is only recommended: not in the Revision별 table, and no card lists it
  const matrix = card("Revision별 System");
  await expect(matrix.getByText(succ.name)).toHaveCount(0);
  await expect(app.getByText("추천 System · 아직 등록되지 않음")).toHaveCount(
    0,
  );
  await expect(app.getByText(`${base.name}(선행시스템) 등록됨`)).toHaveCount(0);
  await expect(app.getByText(succ.name)).toHaveCount(0);

  // registered in EVT0: a row in the Revision별 table, EVT1 a grey + 추가
  await register(request, succ.id, prj.id, evt0.id);
  app = await open(page, `/projects/${prj.id}`);
  await expect(card("Revision별 System").getByText(succ.name)).toBeVisible();
  await expect(
    card("Revision별 System").getByRole("link", {
      name: `${succ.name} EVT1 + 추가`,
    }),
  ).toHaveAttribute(
    "href",
    `/projects/${prj.id}/systems/new?revision=${evt1.id}&system=${succ.id}`,
  );
  await expect(app.getByText("추천 System · 아직 등록되지 않음")).toHaveCount(
    0,
  );
});

test("a due alarm is a dated sentence in the 남은 일 panel and on S4", async ({
  page,
  request,
}) => {
  // Product Type and ERP Project are external tables: the local stubs. EVT1 ML2 on 11-20.
  const pt = unique("PTH");
  await execute(
    "INSERT INTO PRODUCT_TYPE (PRODUCT_TYPE_CODE, NAME) VALUES (:c, :n)",
    { c: pt, n: `${pt}타입` },
  );
  const code = unique("HUBA");
  await execute(
    "INSERT INTO DEV_ERP_PROJECT (PROJECT_CODE, PROJECT_NAME, PRODUCT_TYPE, PLM_CODE)" +
      " VALUES (:c, :n, :t, 'PLM-' || :c)",
    { c: code, n: `${code} 칩`, t: pt },
  );
  await execute(
    "INSERT INTO DEV_ERP_MILESTONE (PROJECT_CODE, REVISION, MS_CODE, MS_DATE)" +
      " VALUES (:c, 'Evt 1', 'ML2', TO_DATE('2026-11-20', 'YYYY-MM-DD'))",
    { c: code },
  );
  const perf = await publish(request, "HUBPERF", "PR", "Perf");
  await admin.post(request, `/admin/systems/${perf.id}/alarm-rules`, {
    productType: pt,
    milestone: "ML2",
    days: [14],
  });
  const prj = await pm<{ id: number }>(
    request,
    "/projects",
    projectBody(code, `${code} 칩`, { source: "ERP", productType: pt }),
  );
  const evt1 = await pm<{ id: number }>(
    request,
    `/projects/${prj.id}/revisions`,
    { name: "EVT1" },
  );
  await request.post(CLOCK, { data: { date: "2026-11-10" } });

  const sentence = "ML2(26-11-20)까지 추가 필요 · 10일 남음";
  const app = await open(page, `/projects/${prj.id}`);
  // the panel names the target in its own chip, so the sentence has no Revision in it
  const panel = app.getByRole("region", { name: "남은 일" });
  await panel.getByRole("button", { name: /^추가 필요/ }).click(); // folded at start (P9t)
  await expect(panel.getByText(sentence, { exact: true })).toHaveAttribute(
    "data-due",
    "soon",
  );
  await expect(
    panel.getByRole("link", { name: `${perf.name} EVT1 추가하기` }),
  ).toHaveAttribute(
    "href",
    `/projects/${prj.id}/systems/new?revision=${evt1.id}&system=${perf.id}`,
  );
  await expect(app.getByText("추천 System · 아직 등록되지 않음")).toHaveCount(
    0,
  );

  // S4 for that Revision: the same sentence, without the Revision name
  const s4 = await open(
    page,
    `/projects/${prj.id}/systems/new?revision=${evt1.id}`,
  );
  // the cards start folded (P9q, screens.md → S4 추천 카드)
  await s4.getByRole("button", { name: /^추천 System \d/ }).click();
  const cards = s4.getByRole("region", { name: "추천 System" });
  await expect(cards.getByText(sentence, { exact: true })).toBeVisible();
});
