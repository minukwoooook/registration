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
  const canvas = app.getByRole("region", { name: "폼 편집 영역" });
  const settings = app.getByRole("region", { name: "설정 영역" });
  const shortcuts = app.getByRole("navigation", { name: "Group 바로가기" });
  await expect(settings.getByLabel("라벨")).toHaveValue("실행 환경");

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
  await app.getByRole("tab", { name: "미리보기" }).click();
  await app.getByRole("tab", { name: "편집", exact: true }).click();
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

  const add = app.getByRole("button", { name: "+ 추가", exact: true });
  await add.click();
  const choices = app.getByRole("dialog", { name: "무엇을 추가할까요?" });
  await expect(choices.getByText("현재 위치: Block별")).toBeVisible();
  await expect(choices.getByRole("button", { name: "취소" })).toHaveCount(0);
  await choices
    .getByRole("button", { name: "Input 추가", exact: true })
    .focus();
  await page.keyboard.press("Tab");
  await expect(
    choices.getByRole("button", { name: "Group 추가", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  const group = app.getByRole("dialog", { name: "Group 추가" });
  await expect(group.getByText("이 정보는 몇 번 입력받나요?")).toBeVisible();
  // Each example box is its name followed by a small input, so match the box's whole text.
  await expect(group.locator(".reg-add-example-box")).toHaveText([
    /^Environment\s*Workspace Path$/,
    /^CPU\s*Config Path$/,
    /^GPU\s*Config Path$/,
  ]);
  await expect(
    group.getByText("Workspace Path", { exact: true }),
  ).toBeVisible();
  await expect(group.getByText("Config Path", { exact: true })).toHaveCount(2);
  await group.getByLabel("이름", { exact: true }).fill("Review");
  await group.getByRole("button", { name: "추가", exact: true }).click();
  const review = canvas.getByRole("button", { name: "Review", exact: true });
  await expect(review).toHaveAttribute("aria-pressed", "true");
  await expect(review).toBeInViewport();
  await add.click();
  await expect(choices.getByText("현재 위치: Review")).toBeVisible();
  await choices.press("Escape");
  await expect(choices).toBeHidden();
  await expect(add).toBeFocused();

  await page.setViewportSize({ width: 820, height: 1000 });
  expect(
    await canvas.evaluate((node) => getComputedStyle(node).overflowY),
  ).toBe("visible");
  await review.click();
  const drawer = app.getByRole("dialog", { name: "Review 설정" });
  await expect(drawer).toBeVisible();
  await drawer.press("Escape");
  await expect(drawer).toBeHidden();
  await add.click();
  await choices
    .getByRole("button", { name: "Group 추가", exact: true })
    .click();
  const once = group
    .getByRole("radio", { name: /한 번 입력받기/ })
    .locator("..")
    .locator("..");
  const item = group
    .getByRole("radio", { name: /Item마다 입력받기/ })
    .locator("..")
    .locator("..");
  const onceBox = await once.boundingBox();
  const itemBox = await item.boundingBox();
  expect(itemBox!.y).toBeGreaterThanOrEqual(onceBox!.y + onceBox!.height);
  expect(
    await app
      .locator("html")
      .evaluate((node) => node.scrollWidth <= innerWidth),
  ).toBe(true);
  expect(errors).toEqual([]);
});
