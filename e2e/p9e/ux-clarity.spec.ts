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

// P9e 통합 테스트: S5 저장 결과 배너와 "저장됨 ✓", S4 안내와 S4 → S5 배너, S3 남은 일 패널과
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
  await expect(app.getByRole("button", { name: "저장됨 ✓" })).toBeDisabled();
  await expect(app.getByText(/저장했습니다/)).toHaveCount(0);
  await expect(app.locator("ol")).toHaveCount(0);

  // one of two required cells: the screen stays, says what is left and can jump to it
  await app.getByLabel(/A 값/).fill("x");
  await app.getByRole("button", { name: "저장", exact: true }).click();
  await expect(
    banner("저장했습니다 · 필수 항목 1개가 남았습니다"),
  ).toBeVisible();
  await expect(route).toContainText(`/registrations/${reg.id}`);
  await expect(app.getByRole("button", { name: "저장됨 ✓" })).toBeDisabled();
  await app.getByRole("button", { name: "첫 빈 칸으로 이동" }).click();
  await expect(app.locator('[data-input][data-focused="true"]')).toContainText(
    "B 값",
  );

  // editing again drops the banner; the last required cell completes it
  await app.getByLabel(/B 값/).fill("y");
  await expect(app.getByText(/저장했습니다/)).toHaveCount(0);
  await app.getByRole("button", { name: "저장", exact: true }).click();
  await expect(banner("✓ 저장했습니다 · 등록 완료 상태입니다")).toBeVisible();
  await expect(
    app.getByRole("button", { name: "첫 빈 칸으로 이동" }),
  ).toHaveCount(0);
  await app.getByRole("button", { name: "Project로 돌아가기" }).click();
  await expect(route).toContainText(`/projects/${prj.id}`);
});

test("S4: the page says how it works; the last step opens S5 with the save result", async ({
  page,
  request,
}) => {
  const sys = await publish(request, "UXADD", "P", ["a", "b"]);
  const prj = await localProject(request);

  const app = await open(page, `/projects/${prj.id}`);
  await app.getByRole("link", { name: "+ System 추가" }).click();
  await expect(
    app.getByText(
      "추가할 System을 고르세요. Revision별 System은 Revision도 고릅니다. [정보 입력으로]를 누르면 입력 화면이 열리고, 저장해야 추가됩니다.",
    ),
  ).toBeVisible();

  // before a pick: no settings and no button; the pick opens them right under its row
  await expect(
    app.getByRole("button", { name: "정보 입력으로 →" }),
  ).toHaveCount(0);

  await app.getByLabel("System 이름 검색").fill(sys.code);
  await app.getByRole("radio", { name: `${sys.name} 선택` }).check();
  const panel = app.getByRole("region", { name: `${sys.name} 추가 설정` });
  await panel.getByRole("button", { name: "정보 입력으로 →" }).click();

  // nothing is registered yet: the input step says so, and saving registers it
  await expect(
    app.getByText("아직 저장 전입니다. 저장해야 추가됩니다"),
  ).toBeVisible();
  await app.getByRole("button", { name: "저장하고 추가" }).click();
  await expect(page.getByTestId("route")).toContainText("/registrations/");
  await expect(
    app.getByText("저장했습니다 · 필수 항목 2개가 남았습니다", { exact: true }),
  ).toBeVisible();
  await expect(app.getByRole("button", { name: "저장됨 ✓" })).toBeDisabled();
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
  const panel = app.getByRole("region", { name: "남은 일" });
  const add = panel.getByRole("link", { name: `${perf.name} EVT1 추가하기` });

  // counts: 입력 필요 left, 추가 필요 right; one list, 입력 필요 line first (ADR-0039).
  // Two lines: nothing folds
  await expect(panel.getByRole("group", { name: "남은 일 집계" })).toHaveText(
    "입력 필요1추가 필요1",
  );
  const lines = panel.getByRole("listitem");
  await expect(lines).toHaveCount(2);
  await expect(lines.first()).toContainText(`${bus.name}필수 1개 입력 필요`);
  await expect(
    panel.getByText("ML2(26-11-20)까지 추가 필요 · 10일 남음", { exact: true }),
  ).toBeVisible();
  await expect(panel.getByRole("button")).toHaveCount(0);

  // the table's 입력 필요 cell is a badge with 필수 N개 and a [수정] beside it; no 입력하기
  // button, no recommendation card, no Project → Revision → System steps
  const common = app
    .locator(".ant-card")
    .filter({ hasText: "Project 공통 System" });
  await expect(
    common.getByRole("link", { name: `${bus.name} Project 공통 수정` }),
  ).toHaveAttribute("href", `/registrations/${busReg.id}`);
  await expect(common.getByText("필수 1개", { exact: true })).toBeVisible();
  await expect(app.getByText(/입력하기/)).toHaveCount(0);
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
    .getByRole("region", { name: "남은 일" })
    .getByRole("link", { name: `${bus.name} 수정` })
    .click();
  await expect(route).toContainText(`/registrations/${busReg.id}`);
  again = await open(page, `/projects/${prj.id}`);
  await again
    .locator(".ant-card")
    .filter({ hasText: "Project 공통 System" })
    .getByRole("link", { name: `${bus.name} Project 공통 수정` })
    .click();
  await expect(route).toContainText(`/registrations/${busReg.id}`);

  // S1 lists the same 남은 일 as the hub, as cards in the row (ADR-0038): no count columns
  const s1 = await open(page, `/overview?status=all&q=${code}`);
  const row = s1.getByRole("row").filter({ hasText: code });
  await expect(row).toBeVisible();
  await expect(s1.getByRole("columnheader", { name: "남은 일" })).toBeVisible();
  await expect(s1.getByRole("columnheader", { name: "추가 추천" })).toHaveCount(
    0,
  );
  await expect(
    row.getByRole("link", { name: `${perf.name} EVT1 추가하기` }),
  ).toContainText("ML2(26-11-20)까지 추가 필요 · 10일 남음");
  await expect(row.getByRole("link", { name: /정보 입력$/ })).toHaveCount(1);
  await expect(
    s1.getByText(
      "Project를 찾고, 필요한 System을 추가하거나 정보를 입력하세요.",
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
  const panel = app.getByRole("region", { name: "남은 일" });
  await expect(panel.getByText("현재 입력·추가 요청이 없습니다")).toBeVisible();
  await expect(panel.getByRole("group", { name: "남은 일 집계" })).toHaveText(
    "입력 필요0",
  );
  await expect(panel.getByText(/끝났|완료/)).toHaveCount(0);
  await expect(panel.getByRole("button")).toHaveCount(0);
});
