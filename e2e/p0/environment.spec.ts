import { expect, test } from "@playwright/test";
import { query } from "../helpers/db";
import { shell } from "../helpers/shell";

// P0 통합 테스트: DB · Backend · Frontend가 연결되고, dev-shell로 사용자를 고를 수 있다.

test("migrations are recorded in R_SCHEMA_VERSION", async () => {
  const rows = await query<[string]>(
    "SELECT VERSION FROM R_SCHEMA_VERSION ORDER BY VERSION",
  );
  expect(rows.map((r) => r[0])).toContain("V001");
});

test("a PM sees their name and team and no ADMIN menu @smoke", async ({ page }) => {
  await page.goto(shell("pm01"));
  const app = page.frameLocator("#app");
  await expect(app.getByText("김하늘")).toBeVisible();
  await expect(app.getByText("SoC개발팀")).toBeVisible();
  await expect(
    app.getByRole("menuitem", { name: "Project Systems" }),
  ).toBeVisible();
  await expect(app.getByText("ADMIN ▾", { exact: true })).toHaveCount(0);
});

test("an ADMIN sees the ADMIN menu", async ({ page }) => {
  await page.goto(shell("pm01"));
  await page.getByTestId("user-select").selectOption("adm01");
  const app = page.frameLocator("#app");
  // Switching the user reloads the whole app in the iframe, and nothing awaits that load (goto
  // only awaited the first one): a cold boot on the Vite dev server took up to ~5 s, past the
  // default 5 s expect timeout (2 of 10 runs failed).
  await expect(app.getByText("박서연")).toBeVisible({ timeout: 15_000 });
  await expect(app.getByText("ADMIN ▾", { exact: true })).toBeVisible();
});

test("the app reports route changes to the portal", async ({ page }) => {
  await page.goto(shell("pm01"));
  const app = page.frameLocator("#app");
  await expect(page.getByTestId("route")).toContainText("/overview");
  await app.getByRole("menuitem", { name: "System Health" }).click();
  await expect(page.getByTestId("route")).toHaveText("/health");
});

// Portal contract (ADR-0022), with the dev-shell standing in for the portal.
test("a portal address opens that app path, and the address follows the app @smoke", async ({
  page,
}) => {
  await page.goto(shell("pm01", "/health?x=1"));
  const app = page.frameLocator("#app");
  await expect(app.getByText("김하늘")).toBeVisible();
  const frame = (await page.locator("#app").elementHandle())!.contentFrame();
  // The app keeps the user in memory only: neither address shows it.
  await expect.poll(async () => (await frame)!.url()).toMatch(/\/health\?x=1$/);
  await expect(page).toHaveURL(/\/dev-shell\/reg\/health\?x=1$/);

  await app.getByRole("menuitem", { name: "Project Systems" }).click();
  await expect(page).toHaveURL(/\/dev-shell\/reg\/overview$/);
  await page.reload(); // the address alone brings back the screen and the user
  await expect(page.frameLocator("#app").getByText("김하늘")).toBeVisible();
  await expect(page.getByTestId("route")).toHaveText("/overview");
});

test("a userId in the portal address is replaced by the signed-in user", async ({
  page,
}) => {
  await page.goto("/dev-shell/reg/overview?userId=adm01&devUser=pm01");
  const app = page.frameLocator("#app");
  await expect(app.getByText("김하늘")).toBeVisible();
  await expect(app.getByText("박서연")).toHaveCount(0);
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
    "We couldn't identify you",
  );
  await page.waitForTimeout(1000);
  expect(
    await page.evaluate(
      () => (window as unknown as { toasts: string[] }).toasts,
    ),
  ).toEqual([]);
});
