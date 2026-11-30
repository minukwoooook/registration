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

// P9e 통합 테스트: S5 저장 결과 배너와 "Saved ✓", S4 안내와 S4 → S5 배너, S3 남은 일 패널과
// 표의 [수정] 버튼(ADR-0039), S1 "추가 추천" 열 없음. 단계 표시(Project → Revision → System)는 어디에도 없다.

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

/** A published System whose common Section has the given required Text Inputs ("a" → "A 값"). */
async function publish(
  r: APIRequestContext,
  prefix: string,
  scope: "P" | "PR",
  required: string[],
) {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, scope, "Clarity");
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [
      commonSection(
        ...required.map((k) => ({
          ...textInput(k, `${k.toUpperCase()} 값`),
          required: true,
        })),
      ),
    ],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, code, name: `${code} 이름` };
}

async function localProject(r: APIRequestContext) {
  const code = unique("UXP");
  const { id } = await pm<{ id: number }>(
    r,
    "/projects",
    projectBody(code, `${code} 칩`),
  );
  return { id, code, name: `${code} 칩` };
}

const register = (
  r: APIRequestContext,
  systemId: number,
  projectId: number,
  revisionId: number | null = null,
) =>
  pm<{ id: number }>(r, "/registrations", {
    systemId,
    projectId,
    revisionId,
    changes: [],
    itemsAdded: [],
  });

test("S5: a save is answered in place: 남은 필수 N, 첫 빈 칸으로 이동, 등록 완료, 저장됨 ✓", async ({
  page,
  request,
}) => {
  const sys = await publish(request, "UXSAVE", "P", ["a", "b"]);
  const prj = await localProject(request);
  const reg = await register(request, sys.id, prj.id); // 입력 필요 2

  const app = await open(page, `/registrations/${reg.id}`);
  const route = page.getByTestId("route");
  const banner = (text: string) => app.getByText(text, { exact: true });

  // nothing changed: a disabled 저장됨 ✓ instead of a dead 저장, and no banner, no step indicator
  await expect(app.getByRole("button", { name: "Saved ✓" })).toBeDisabled();
  await expect(app.getByText(/^(✓ )?Saved( ·|$)/)).toHaveCount(0);
  await expect(app.locator("ol")).toHaveCount(0);

  // one of two required cells: the screen stays, says what is left and can jump to it
  await app.getByLabel(/A 값/).fill("x");
  await app.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    banner("Saved · 1 required field left"),
  ).toBeVisible();
  await expect(route).toContainText(`/registrations/${reg.id}`);
  await expect(app.getByRole("button", { name: "Saved ✓" })).toBeDisabled();
  await app.getByRole("button", { name: "Go to first empty field" }).click();
  await expect(app.locator('[data-input][data-focused="true"]')).toContainText(
    "B 값",
  );

  // editing again drops the banner; the last required cell completes it
  await app.getByLabel(/B 값/).fill("y");
  await expect(app.getByText(/^(✓ )?Saved( ·|$)/)).toHaveCount(0);
  await app.getByRole("button", { name: "Save", exact: true }).click();
  await expect(banner("✓ Saved · Registered")).toBeVisible();
  await expect(
    app.getByRole("button", { name: "Go to first empty field" }),
  ).toHaveCount(0);
  await app.getByRole("button", { name: "Back to Project page" }).click();
  await expect(route).toContainText(`/projects/${prj.id}`);
});

test("S4: the page says how it works; the last step opens S5 with the save result", async ({
  page,
  request,
}) => {
  const sys = await publish(request, "UXADD", "P", ["a", "b"]);
  const prj = await localProject(request);

  const app = await open(page, `/projects/${prj.id}`);
  await app.getByRole("link", { name: "+ Add System" }).click();
  await expect(
    app.getByText(
      "Choose a System to add, and a Revision for per-Revision Systems. [Enter details] opens the form; the System is added when you save.",
    ),
  ).toBeVisible();

  // before a pick: no settings and no button; the pick opens them right under its row
  await expect(
    app.getByRole("button", { name: "Enter details →" }),
  ).toHaveCount(0);

  await app.getByLabel("Search System name").fill(sys.code);
  await app.getByRole("radio", { name: `Select ${sys.name}` }).check();
  const panel = app.getByRole("region", { name: `Settings for adding ${sys.name}` });
  await panel.getByRole("button", { name: "Enter details →" }).click();

  // nothing is registered yet: the input step says so, and saving registers it
  await expect(
    app.getByText("Not saved yet. The System is added when you save."),
  ).toBeVisible();
  await app.getByRole("button", { name: "Save and add" }).click();
  await expect(page.getByTestId("route")).toContainText("/registrations/");
  await expect(
    app.getByText("Saved · 2 required fields left", { exact: true }),
  ).toBeVisible();
  await expect(app.getByRole("button", { name: "Saved ✓" })).toBeDisabled();
});

test("S3: the 남은 일 panel counts 입력 필요 first and 추가 필요 next, and leads to S5 / S4", async ({
  page,
  request,
}) => {
  // Product Type and ERP Project are external tables: the local stubs. EVT1 ML2 on 11-20.
  const pt = unique("PTX");
  await execute(
    "INSERT INTO PRODUCT_TYPE (PRODUCT_TYPE_CODE, NAME) VALUES (:c, :n)",
    { c: pt, n: `${pt}타입` },
  );
  const code = unique("UXE");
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
  const perf = await publish(request, "UXPERF", "PR", []);
  await admin.post(request, `/admin/systems/${perf.id}/alarm-rules`, {
    productType: pt,
    milestone: "ML2",
    days: [14],
  });
  const bus = await publish(request, "UXBUS", "P", ["a"]);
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
  const busReg = await register(request, bus.id, prj.id); // 입력 필요 1
  await request.post(CLOCK, { data: { date: "2026-11-10" } });

  const app = await open(page, `/projects/${prj.id}`);
  const route = page.getByTestId("route");
  const panel = app.getByRole("region", { name: "To-do" });
  const add = panel.getByRole("link", { name: `Add ${perf.name} EVT1` });

  // counts: 입력 필요 left, 추가 필요 right; one list, 입력 필요 line first (ADR-0039).
  // Two lines: nothing folds
  await expect(panel.getByRole("group", { name: "To-do counts" })).toHaveText(
    "Needs input1Needs adding1",
  );
  const lines = panel.getByRole("listitem");
  await expect(lines).toHaveCount(2);
  await expect(lines.first()).toContainText(`${bus.name}1 required field left`);
  await expect(
    panel.getByText("Add by ML2 (26-11-20) · D-10", { exact: true }),
  ).toBeVisible();
  await expect(panel.getByRole("button")).toHaveCount(0);

  // the table's 입력 필요 cell is a badge with 필수 N개 and a [수정] beside it; no 입력하기
  // button, no recommendation card, no Project → Revision → System steps
  const common = app
    .locator(".ant-card")
    .filter({ hasText: "Per-Project Systems" });
  await expect(
    common.getByRole("link", { name: `Edit ${bus.name} Per Project` }),
  ).toHaveAttribute("href", `/registrations/${busReg.id}`);
  await expect(common.getByText("1 required", { exact: true })).toBeVisible();
  await expect(app.getByText(/입력하기|Enter details/)).toHaveCount(0);
  await expect(app.getByText("추천 System · 아직 등록되지 않음")).toHaveCount(
    0,
  );
  await expect(app.locator("ol")).toHaveCount(0);

  // 추가하기 opens S4 with the System and Revision chosen
  await add.click();
  await expect(route).toContainText(
    `/projects/${prj.id}/systems/new?revision=${evt1.id}&system=${perf.id}`,
  );

  // the panel's [수정] and the table's [수정] open that Registration
  let again = await open(page, `/projects/${prj.id}`);
  await again
    .getByRole("region", { name: "To-do" })
    .getByRole("link", { name: `Edit ${bus.name}` })
    .click();
  await expect(route).toContainText(`/registrations/${busReg.id}`);
  again = await open(page, `/projects/${prj.id}`);
  await again
    .locator(".ant-card")
    .filter({ hasText: "Per-Project Systems" })
    .getByRole("link", { name: `Edit ${bus.name} Per Project` })
    .click();
  await expect(route).toContainText(`/registrations/${busReg.id}`);

  // S1 lists the same 남은 일 as the hub, as cards in the row (ADR-0038): no count columns
  const s1 = await open(page, `/overview?status=all&q=${code}`);
  const row = s1.getByRole("row").filter({ hasText: code });
  await expect(row).toBeVisible();
  await expect(s1.getByRole("columnheader", { name: "To-do" })).toBeVisible();
  await expect(s1.getByRole("columnheader", { name: "추가 추천" })).toHaveCount(
    0,
  );
  await expect(
    row.getByRole("link", { name: `Add ${perf.name} EVT1` }),
  ).toContainText("Add by ML2 (26-11-20) · D-10");
  await expect(row.getByRole("link", { name: /^Enter details for / })).toHaveCount(1);
  await expect(
    s1.getByText(
      "Find a Project, then add the Systems it needs or enter their details.",
    ),
  ).toBeVisible();
});

test("S3: a Project with nothing to input says so, without calling anything finished", async ({
  page,
  request,
}) => {
  const sys = await publish(request, "UXDONE", "P", []); // no required Input: 등록 완료 at once
  const prj = await localProject(request);
  await register(request, sys.id, prj.id);

  const app = await open(page, `/projects/${prj.id}`);
  const panel = app.getByRole("region", { name: "To-do" });
  await expect(panel.getByText("Nothing to enter or add right now")).toBeVisible();
  await expect(panel.getByRole("group", { name: "To-do counts" })).toHaveText(
    "Needs input0",
  );
  await expect(panel.getByText(/끝났|완료|all done|complete/i)).toHaveCount(0);
  await expect(panel.getByRole("button")).toHaveCount(0);
});
