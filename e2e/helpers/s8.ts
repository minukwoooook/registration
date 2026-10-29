import { expect, type FrameLocator } from "@playwright/test";

// The S8 Input settings fold their details into areas (P9zk): 값 규칙, 선행 연결, 기본값, Input Key.

/** Unfolds a detail area of the selected Input's settings (no-op when it is already open). */
export async function openArea(app: FrameLocator, title: string) {
  const header = app
    .getByRole("region", { name: "설정 영역" })
    .or(app.locator(".ant-drawer-open"))
    .locator(".ant-collapse-header")
    .filter({ hasText: new RegExp(`^${title}`) });
  if ((await header.getAttribute("aria-expanded")) !== "true")
    await header.click();
  await expect(header).toHaveAttribute("aria-expanded", "true");
}

/** Writes the SQL of the selected Input's query in its SQL dialog and closes it. `nth` picks
 * the query when the open areas show more than one. */
export async function editSql(app: FrameLocator, sql: string, nth = 0) {
  await app.getByRole("button", { name: "SQL 편집 · 테스트" }).nth(nth).click();
  const dialog = app.locator(".ant-modal-wrap:visible").last();
  await dialog.getByLabel("SQL").fill(sql);
  // The corner X is also named 닫기; press the footer button.
  await dialog
    .locator(".ant-modal-footer")
    .getByRole("button", { name: "닫기" })
    .click();
  await expect(dialog).toBeHidden();
}
