import { expect, type FrameLocator } from "@playwright/test";

// The S8 Input settings (P9zw): 선택지 설정 / 체크할 때의 동작 stay open; 선행 연결, 기본값,
// 입력 검증 and 위치와 Input Key fold into areas.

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
 * the query when the open areas show more than one. The option query's button is
 * 조회 쿼리 작성/편집; the others are SQL 편집 · 테스트. */
export async function editSql(app: FrameLocator, sql: string, nth = 0) {
  await app
    .getByRole("button", {
      name: /^(SQL 편집 · 테스트|조회 쿼리 (작성|편집))$/,
    })
    .nth(nth)
    .click();
  const dialog = app.locator(".ant-modal-wrap:visible").last();
  await dialog.getByLabel("SQL").fill(sql);
  await dialog.getByRole("button", { name: "작성 내용 적용" }).click();
  await expect(dialog).toBeHidden();
}

/** The head row's [Input 추가] (the next-step guide of a first form has one too, P9zx). */
export const headAddInput = (app: FrameLocator) =>
  app
    .locator(".reg-def-head-actions")
    .getByRole("button", { name: "Input 추가", exact: true });

/** Publishes the Draft through the review (P9zx): [발행 전 검토 →] → [vN 발행하기]. There is
 * no result dialog; the page moves to the Versions tab. */
export async function publishDraft(app: FrameLocator, version: string) {
  await app.getByRole("button", { name: "발행 전 검토 →" }).click();
  const review = app.getByRole("dialog", { name: "발행 전 검토" });
  await review.getByRole("button", { name: `${version} 발행하기` }).click();
  await expect(
    app.getByRole("tab", { name: "버전 · 일괄 적용", selected: true }),
  ).toBeVisible();
}

/** The head row's [Input 추가]. `zone` picks 추가할 위치 (shown only with two or more zones):
 * "Common · 별도 Group 없음", a Group name, or "<이름> · Item마다 입력". `key` fills the
 * Input Key field, which shows only when no Key can be made from the name. */
export async function addInput(
  app: FrameLocator,
  name: string,
  opts: { type?: string; zone?: string; key?: string } = {},
) {
  await headAddInput(app).click();
  const d = app.getByRole("dialog", { name: "Input 추가" });
  await fillInputDialog(app, name, opts);
  await expect(d).toBeHidden();
}

/** Fills and confirms the open Input 추가 dialog. */
export async function fillInputDialog(
  app: FrameLocator,
  name: string,
  opts: { type?: string; zone?: string; key?: string } = {},
) {
  const d = app.getByRole("dialog", { name: "Input 추가" });
  await d.getByLabel("Input 이름").fill(name);
  if (opts.zone) {
    await d.getByLabel("추가할 위치").click();
    await app.locator(`.ant-select-item[title="${opts.zone}"]`).click();
  }
  if (opts.type && opts.type !== "Text")
    await d.getByRole("radio", { name: new RegExp(`^${opts.type}`) }).check();
  if (opts.key) await d.getByLabel("Input Key").fill(opts.key);
  await d.getByRole("button", { name: "추가하고 설정하기" }).click();
}

/** The head row's [Group 추가]: an Input Group named `name`. */
export async function addInputGroup(app: FrameLocator, name: string) {
  await app.getByRole("button", { name: "Group 추가", exact: true }).click();
  const d = app.getByRole("dialog", { name: "Input을 Group으로 묶기" });
  await expect(
    d.getByRole("radio", { name: /관련된 Input을 한곳에 모으기/ }),
  ).toBeChecked();
  await d.getByLabel("Group 이름").fill(name);
  await d.getByRole("button", { name: "Group 만들기" }).click();
  await expect(d).toBeHidden();
}

/** The head row's [Group 추가]: an Item별 Input Group of a listed Item Type. */
export async function addItemGroup(app: FrameLocator, subcat: string) {
  await app.getByRole("button", { name: "Group 추가", exact: true }).click();
  const d = app.getByRole("dialog", { name: "Input을 Group으로 묶기" });
  await d.getByRole("radio", { name: /Item마다 같은 Input 받기/ }).check();
  const field = d.getByLabel("Item Type");
  const select = d.locator(".ant-select");
  // A click during popup motion can finish without selecting. Wait for the selected
  // value and repeat only the selection if needed, before moving to the button.
  await expect(async () => {
    if (!(await select.textContent())?.includes(subcat)) {
      if ((await field.getAttribute("aria-expanded")) !== "true")
        await field.click();
      await app.getByTitle(subcat, { exact: true }).click({ timeout: 1500 });
    }
    await expect(select).toContainText(subcat, { timeout: 500 });
  }).toPass({ timeout: 6000 });
  await d.getByRole("button", { name: "Group 만들기" }).click();
  await expect(d).toBeHidden();
}

/** Switches the editor between 폼 구성 and 미리보기 (a Segmented, not tabs, since P9zw). */
export async function showMode(
  app: FrameLocator,
  mode: "폼 구성" | "미리보기",
) {
  await app
    .locator(".reg-def-head .ant-segmented")
    .getByText(mode, { exact: true })
    .click();
}
