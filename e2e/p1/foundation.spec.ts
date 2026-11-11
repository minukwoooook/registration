import { expect, test, type FrameLocator } from "@playwright/test";
import { shell } from "../helpers/shell";

// P1 통합 테스트: 권한 경계, ADMIN Query 실행기, 기준 정보(S11).

const API = "http://localhost:8000/api/v1";
const BLOCK_SQL =
  "SELECT BLOCK_NAME VALUE, BLOCK_DESC LABEL FROM DEV_BLOCK" +
  " WHERE PROJECT_CODE = 'PRJ1' AND REVISION = 'EVT0' ORDER BY 1";

async function openSettings(
  page: import("@playwright/test").Page,
  user: string,
  tab = "subcat",
) {
  await page.goto(shell(user, `/admin/settings?tab=${tab}`));
  return page.frameLocator("#app");
}

async function openNewTypeDialog(app: FrameLocator) {
  await app.getByRole("button", { name: "타입 추가" }).click();
  return app.getByRole("dialog");
}

test("ADMIN creates a Block type and its list query shows the stub Block list", async ({
  page,
}) => {
  const code = `BLOCK_${Date.now()}`;
  const app = await openSettings(page, "adm01");
  const dialog = await openNewTypeDialog(app);
  await dialog.getByLabel("타입 코드").fill(code);
  await dialog.getByLabel("이름").fill(`Block ${code}`); // type names are unique (seed has "Block")
  await dialog.getByLabel("Revision 필요").check();
  await dialog.getByLabel("SQL").fill(BLOCK_SQL);
  await dialog.getByRole("button", { name: "테스트 실행" }).click();

  await expect(dialog.getByText("3행")).toBeVisible();
  await expect(dialog.locator("tbody tr td:first-child")).toHaveText([
    "CPU",
    "GPU",
    "NPU",
  ]);

  await dialog.getByRole("button", { name: "저장" }).click();
  await expect(dialog).toBeHidden();
  const row = app.getByRole("row").filter({ hasText: code });
  await expect(row.getByText("목록 쿼리")).toBeVisible();
  await expect(row.getByText("Revision 필요")).toBeVisible();
});

test("DELETE statements and :foo binds are rejected with the reason @smoke", async ({
  page,
}) => {
  const app = await openSettings(page, "adm01");
  const dialog = await openNewTypeDialog(app);
  const sql = dialog.getByLabel("SQL");
  const run = dialog.getByRole("button", { name: "테스트 실행" });

  await sql.fill("DELETE FROM DEV_BLOCK");
  await run.click();
  await expect(
    dialog.getByText("SELECT 또는 WITH 문만 쓸 수 있습니다"),
  ).toBeVisible();
  await expect(dialog.getByText("허용되지 않는 키워드: DELETE")).toBeVisible();

  await sql.fill(
    "SELECT BLOCK_NAME VALUE FROM DEV_BLOCK WHERE PROJECT_CODE = :foo",
  );
  await run.click();
  await expect(
    dialog.getByText("허용되지 않는 바인드 변수: :foo"),
  ).toBeVisible();
});

test("a PM sees the no-permission screen and the API answers 403", async ({
  page,
  request,
}) => {
  const app = await openSettings(page, "pm01");
  await expect(app.getByText("권한이 없습니다")).toBeVisible();
  await expect(app.getByRole("tab", { name: "코드" })).toHaveCount(0);

  const r = await request.get(`${API}/admin/codes`, {
    headers: { "X-User-Id": "pm01" },
  });
  expect(r.status()).toBe(403);
  expect((await r.json()).code).toBe("FORBIDDEN");
});

test("SYSTEM_YN codes are read-only on screen and 409 through the API", async ({
  page,
  request,
}) => {
  const app = await openSettings(page, "adm01", "codes");
  await app.getByRole("menuitem", { name: /^SCOPE/ }).click();
  await expect(app.getByText(/시스템 코드 · 읽기 전용/)).toBeVisible();
  await expect(
    app.getByRole("cell", { name: "Project · Revision" }),
  ).toBeVisible();
  await expect(app.getByRole("button", { name: "저장" })).toHaveCount(0);

  const r = await request.put(`${API}/admin/codes/SCOPE`, {
    headers: { "X-User-Id": "adm01" },
    data: { codes: [] },
  });
  expect(r.status()).toBe(409);
  expect((await r.json()).code).toBe("RULE_VIOLATION");
});
