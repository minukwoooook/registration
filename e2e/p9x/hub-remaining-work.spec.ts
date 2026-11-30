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

// P9x 통합 테스트: 허브 남은 일은 입력 필요 줄과 추가 필요 줄을 한 목록에 두고(3개까지는 다 보임),
// 알람이 지난 선행 누락 칸은 한 줄에 두 사유를 쓴다 (spec.md → 3. Project 허브, ADR-0039).

const PM = { "X-User-Id": "pm01" };
const CLOCK = `${API.replace(/\/api\/v1$/, "")}/internal/dev/clock`;

test.afterEach(async ({ request }) => {
  await request.post(CLOCK, { data: { date: null } });
});

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(shell("pm01", path));
  return page.frameLocator("#app");
}

async function pm<T>(r: APIRequestContext, path: string, data: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()) as T;
}

/** A published P System; `required` gives it one required Input, so a Registration is 입력 필요. */
async function publish(r: APIRequestContext, prefix: string, required = false) {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, "P", "P9x");
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection({ ...textInput("k", "값"), required })],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, name: `${code} 이름` };
}

test("an overdue missing predecessor shows both reasons without a click, and 추가하기 opens S4", async ({
  page,
  request,
}) => {
  // Product Type and ERP Project are external tables: the local stubs. EVT1 ML2 on 11-20.
  const pt = unique("PTX");
  await execute(
    "INSERT INTO PRODUCT_TYPE (PRODUCT_TYPE_CODE, NAME) VALUES (:c, :n)",
    { c: pt, n: `${pt}타입` },
  );
  const code = unique("P9XPRJ");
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
  // BASE has an alarm (ML2, 14 days) and is the predecessor of SUCC, which is registered
  const base = await publish(request, "P9XBASE");
  await admin.post(request, `/admin/systems/${base.id}/alarm-rules`, {
    productType: pt,
    milestone: "ML2",
    days: [14],
  });
  const succ = await publish(request, "P9XSUCC", true);
  await admin.put(request, `/admin/systems/${succ.id}/predecessors`, {
    systemIds: [base.id],
  });
  const prj = await pm<{ id: number }>(
    request,
    "/projects",
    projectBody(code, `${code} 칩`, { source: "ERP", productType: pt }),
  );
  await pm(request, `/projects/${prj.id}/revisions`, { name: "EVT1" });
  await pm(request, "/registrations", {
    systemId: succ.id,
    projectId: prj.id,
    changes: [],
    itemsAdded: [],
  }); // 입력 필요 1
  await request.post(CLOCK, { data: { date: "2026-11-23" } }); // ML2 passed 3 days ago

  const app = await open(page, `/projects/${prj.id}`);
  const panel = app.getByRole("region", { name: "To-do" });
  await expect(panel.getByRole("group", { name: "To-do counts" })).toHaveText(
    "Needs input1Needs adding1",
  );
  await expect(panel.getByRole("listitem").first()).toContainText(
    "1 required field left",
  );
  // no click: the 추가 필요 line is there, alarm first, then the predecessor reason
  await expect(panel.getByRole("button")).toHaveCount(0);
  await expect(
    panel.getByText(
      `Add by ML2 (26-11-20) · D+3 · Required by ${succ.name}`,
      { exact: true },
    ),
  ).toHaveAttribute("data-due", "overdue");

  await panel.getByRole("link", { name: `Add ${base.name}` }).click();
  await expect(page.getByTestId("route")).toContainText(
    `/projects/${prj.id}/systems/new?system=${base.id}`,
  );
});
