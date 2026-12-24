import { expect, test } from "@playwright/test";
import { API, unique } from "../helpers/api";
import { shell } from "../helpers/shell";

// P9zzv 통합 테스트: ADMIN이 S13 API Token 관리에서 [Token 발급]으로 토큰을 받아 외부 조회 API를
// 부르면 그 행에 마지막 호출이 보이고, [보기]로 같은 토큰을 다시 보며, [폐기]하면 거부된다.
// PM은 들어갈 수 없다.

test("an ADMIN issues a token in S13, sees its last call and the same text again, and revoking refuses it", async ({
  page,
  request,
}) => {
  const name = unique("Tool ");
  await page.goto(shell("adm01", "/overview"));
  const app = page.frameLocator("#app");
  await app.getByText("ADMIN ▾", { exact: true }).hover();
  await app.getByRole("menuitem", { name: "API Token 관리" }).click();
  await expect(page.getByTestId("route")).toHaveText("/admin/api-tokens");
  await expect(
    app.getByRole("heading", { name: "API Token 관리" }),
  ).toBeVisible();

  await app.getByRole("button", { name: "+ Token 발급" }).click();
  const dialog = app.getByRole("dialog");
  await dialog.getByLabel("시스템 이름").fill(name);
  await dialog.getByLabel("담당자 · Knox ID").fill("pm01");
  await dialog.getByRole("button", { name: "발급" }).click();
  const tokenBox = dialog.getByLabel("발급한 토큰");
  await expect(tokenBox).toHaveValue(/^reg_/);
  const token = await tokenBox.inputValue();
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toBeHidden();

  const bearer = { Authorization: `Bearer ${token}` };
  expect(
    (await request.get(`${API}/ext/systems`, { headers: bearer })).status(),
  ).toBe(200);

  await page.reload();
  const row = page
    .frameLocator("#app")
    .getByRole("row", { name: new RegExp(name) });
  await expect(row).toContainText(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/); // 마지막 호출
  await expect(row).toContainText("김하늘 (pm01)");

  await row.getByRole("button", { name: "보기" }).click();
  await expect(row.getByText(token, { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "숨기기" }).click();

  await row.getByRole("button", { name: "폐기" }).click();
  await page
    .frameLocator("#app")
    .getByRole("dialog")
    .getByRole("button", { name: "폐기" })
    .click();
  await expect(row).toContainText("폐기");
  await expect(row.getByRole("button", { name: "보기" })).toHaveCount(0);
  expect(
    (await request.get(`${API}/ext/systems`, { headers: bearer })).status(),
  ).toBe(401);
});

test("a PM has no API Token 관리 menu and the address shows no permission", async ({
  page,
}) => {
  await page.goto(shell("pm01", "/admin/api-tokens"));
  const app = page.frameLocator("#app");
  await expect(app.getByText("권한이 없습니다")).toBeVisible();
  await expect(app.getByText("ADMIN ▾", { exact: true })).toHaveCount(0);
});
