import { expect, test } from "@playwright/test";
import { query } from "../helpers/db";

// P0 통합 테스트: DB · Backend · Frontend가 연결되고, dev-shell로 사용자를 고를 수 있다.

test("migrations are recorded in R_SCHEMA_VERSION", async () => {
  const rows = await query<[string]>(
    "SELECT VERSION FROM R_SCHEMA_VERSION ORDER BY VERSION",
  );
  expect(rows.map((r) => r[0])).toContain("V001");
});

test("a PM sees their name and team and no ADMIN menu", async ({ page }) => {
  await page.goto("/dev-shell/?user=pm01");
  const app = page.frameLocator("#app");
  await expect(app.getByText("김하늘")).toBeVisible();
  await expect(app.getByText("SoC개발팀")).toBeVisible();
  await expect(app.getByRole("menuitem", { name: "등록 현황" })).toBeVisible();
  await expect(app.getByText("ADMIN ▾", { exact: true })).toHaveCount(0);
});

test("an ADMIN sees the ADMIN menu", async ({ page }) => {
  await page.goto("/dev-shell/?user=pm01");
  await page.getByTestId("user-select").selectOption("adm01");
  const app = page.frameLocator("#app");
  await expect(app.getByText("박서연")).toBeVisible();
  await expect(app.getByText("ADMIN ▾", { exact: true })).toBeVisible();
});

test("the app reports route changes to the portal", async ({ page }) => {
  await page.goto("/dev-shell/?user=pm01");
  const app = page.frameLocator("#app");
  await expect(page.getByTestId("route")).toContainText("/overview");
  await app.getByRole("menuitem", { name: "시스템 현황" }).click();
  await expect(page.getByTestId("route")).toHaveText("/health");
});

test("an unknown user gets the notice screen", async ({ page }) => {
  // The layout handles this error itself, so the global error toast must never appear.
  // Record every toast from the first paint on; a point-in-time check can miss it.
  await page.addInitScript(() => {
    const w = window as unknown as { toasts: string[] };
    w.toasts = [];
    new MutationObserver(() => {
      document
        .querySelectorAll(".ant-message-notice")
        .forEach((e) => w.toasts.push(e.textContent ?? ""));
    }).observe(document, { subtree: true, childList: true });
  });
  await page.goto("/overview?userId=ghost");
  await expect(page.locator(".ant-result-title")).toHaveText(
    "사용자 정보를 확인할 수 없습니다",
  );
  await page.waitForTimeout(1000);
  expect(
    await page.evaluate(
      () => (window as unknown as { toasts: string[] }).toasts,
    ),
  ).toEqual([]);
});
