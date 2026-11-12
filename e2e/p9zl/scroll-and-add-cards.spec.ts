import { expect, test } from "@playwright/test";
import {
  admin,
  commonSection,
  createQuery,
  createSystem,
  ensureBlockType,
  textInput,
  unique,
} from "../helpers/api";
import { showMode } from "../helpers/s8";
import { shell } from "../helpers/shell";

test("S8 scrolls each editor region and restores the form, with accessible add cards", async ({
  page,
  request,
}) => {
  const block = await ensureBlockType(request);
  const queryId = await createQuery(
    request,
    "OPTION",
    "SELECT 'linux' VALUE, 'Linux' LABEL FROM DUAL",
  );
  const { id } = await createSystem(request, unique("SCROLL"), "PR");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [
      commonSection(
        {
          ...textInput("environment", "실행 환경"),
          type: "DROPDOWN",
          attrs: [
            { key: "option_source", values: ["QUERY"] },
            { key: "option_query_id", values: [String(queryId)] },
          ],
        },
        ...["Environment", "Regression"].flatMap((group, at) =>
          Array.from({ length: 8 }, (_, i) => ({
            ...textInput(`path_${at}_${i}`, `${group} Path ${i}`),
            inputGroup: group,
          })),
        ),
      ),
      {
        sectionKey: "blocks",
        name: "Block별",
        subcatType: block,
        minItems: 1,
        inputs: [textInput("path", "Config Path")],
      },
    ],
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(shell("adm01", `/admin/systems/${id}?tab=inputs`));
  const app = page.frameLocator("#app");
  const canvas = app.getByRole("region", { name: "폼 구성 영역" });
  const settings = app.getByRole("region", { name: "설정 영역" });
  const shortcuts = app.getByRole("navigation", { name: "Group 바로가기" });
  await expect(settings.getByLabel("Input 이름")).toHaveValue("실행 환경");

  for (const width of [1440, 1100]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await app
        .locator(".reg-definition-panel")
        .evaluate(
          (node) =>
            node.ownerDocument.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    for (const region of [canvas, settings]) {
      expect(
        await region.evaluate((node) => node.clientHeight),
      ).toBeGreaterThanOrEqual(520);
      expect(
        await region.evaluate((node) => node.scrollHeight > node.clientHeight),
      ).toBe(true);
    }
    await settings.hover();
    await page.mouse.wheel(0, 200);
    await expect
      .poll(() => settings.evaluate((node) => node.scrollTop))
      .toBeGreaterThan(0);
    expect(await canvas.evaluate((node) => node.scrollTop)).toBe(0);
  }
  const pageY = await canvas.evaluate(() => scrollY);
  await shortcuts.getByRole("button", { name: "Block별 Input 1개" }).click();
  await expect
    .poll(() => canvas.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(500);
  const head = canvas
    .getByRole("group", { name: "Block별", exact: true })
    .locator("[data-zone-head]");
  await expect
    .poll(async () => {
      const target = await head.boundingBox();
      const nav = await shortcuts.boundingBox();
      return target!.y >= nav!.y + nav!.height;
    })
    .toBe(true);
  expect(await canvas.evaluate(() => scrollY)).toBe(pageY);
  // Let the smooth scroll finish, or its last frames move the canvas past 400.
  let last = -1;
  await expect
    .poll(async () => {
      const now = await canvas.evaluate((node) => node.scrollTop);
      const settled = now === last;
      last = now;
      return settled;
    })
    .toBe(true);
  await canvas.evaluate((node) =>
    node.scrollTo({ top: 400, behavior: "instant" }),
  );
  // The sticky shortcuts sit flush with the canvas top, with no gap the form scrolls through.
  expect(
    Math.abs(
      (await shortcuts.boundingBox())!.y - (await canvas.boundingBox())!.y,
    ),
  ).toBeLessThanOrEqual(1);
  await showMode(app, "미리보기");
  await showMode(app, "폼 구성");
  await expect.poll(() => canvas.evaluate((node) => node.scrollTop)).toBe(400);

  const handle = canvas.getByRole("button", {
    name: "Environment Path 0 옮기기",
  });
  await handle.scrollIntoViewIfNeeded();
  const beforeDrag = await canvas.evaluate((node) => node.scrollTop);
  const source = await handle.boundingBox();
  const bounds = await canvas.boundingBox();
  await page.mouse.move(
    source!.x + source!.width / 2,
    source!.y + source!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    source!.x + source!.width / 2 + 10,
    source!.y + source!.height / 2,
    { steps: 3 },
  );
  await page.mouse.move(bounds!.x + 60, bounds!.y + bounds!.height - 8, {
    steps: 12,
  });
  await expect
    .poll(() => canvas.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(beforeDrag + 80);
  await page.mouse.up();
  expect(await canvas.evaluate(() => scrollY)).toBe(pageY);

  // The head row opens each dialog directly (P9zw); the Group's kinds are radio cards.
  const addGroup = app.getByRole("button", { name: "Group 추가", exact: true });
  const addInput = app.getByRole("button", { name: "Input 추가", exact: true });
  await addGroup.focus();
  await page.keyboard.press("Enter");
  const group = app.getByRole("dialog", { name: "Input을 Group으로 묶기" });
  await expect(group.getByText("어떻게 묶을까요?")).toBeVisible();
  await group.getByLabel("Group 이름").fill("Review");
  await group.getByRole("button", { name: "Group 만들기" }).click();
  const review = canvas.getByRole("button", { name: "Review", exact: true });
  await expect(review).toHaveAttribute("aria-pressed", "true");
  await expect(review).toBeInViewport();
  await addInput.click();
  const input = app.getByRole("dialog", { name: "Input 추가" });
  await expect(input.locator(".ant-select")).toContainText("Review");
  await input.press("Escape");
  await expect(input).toBeHidden();
  await expect(addInput).toBeFocused();

  await page.setViewportSize({ width: 820, height: 1000 });
  expect(
    await canvas.evaluate((node) => getComputedStyle(node).overflowY),
  ).toBe("visible");
  await review.click();
  const drawer = app.getByRole("dialog", { name: "Review 설정" });
  await expect(drawer).toBeVisible();
  await drawer.press("Escape");
  await expect(drawer).toBeHidden();
  await addGroup.click();
  const once = group
    .getByRole("radio", { name: /관련된 Input을 한곳에 모으기/ })
    .locator("..")
    .locator("..");
  const item = group
    .getByRole("radio", { name: /Item마다 같은 Input 받기/ })
    .locator("..")
    .locator("..");
  // The dialog zooms in as it opens; measure until the cards stack once it has settled.
  await expect
    .poll(async () => {
      const onceBox = await once.boundingBox();
      const itemBox = await item.boundingBox();
      return itemBox!.y >= onceBox!.y + onceBox!.height;
    })
    .toBe(true);
  expect(
    await app
      .locator("html")
      .evaluate((node) => node.scrollWidth <= innerWidth),
  ).toBe(true);
  expect(errors).toEqual([]);
});
