import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  admin,
  commonSection,
  createSystem,
  ensureBlockType,
  textInput,
  unique,
} from "../helpers/api";
import { addInputGroup, fillInputDialog, showMode } from "../helpers/s8";
import { shell } from "../helpers/shell";

async function drag(page: Page, source: Locator, target: Locator) {
  // The form has its own scrollport. Reveal the target after picking up the source;
  // revealing both before the drag can leave the source clipped outside the form.
  await source.evaluate((node) =>
    node.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await expect(source).toBeInViewport();
  const from = await source.boundingBox();
  expect(from).not.toBeNull();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    from!.x + from!.width / 2 + 8,
    from!.y + from!.height / 2,
    { steps: 3 },
  );
  await target.evaluate((node) =>
    node.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await expect(target).toBeInViewport();
  const to = await target.boundingBox();
  expect(to).not.toBeNull();
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, {
    steps: 20,
  });
  await target.hover();
  await target.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await target.hover();
  await page.mouse.up();
}

test("S8 adds, drags and deletes through one dialog and menus, preserving saved order", async ({
  page,
  request,
}) => {
  const block = await ensureBlockType(request);
  const { id } = await createSystem(request, unique("MOVE"), "PR");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [
      commonSection(textInput("url", "Project URL"), {
        ...textInput("reg", "Regression Path"),
        inputGroup: "Regression",
      }),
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
  const group = (name: string) =>
    canvas.getByRole("group", { name, exact: true });
  const order = () =>
    canvas
      .locator('[role="group"] > [data-zone-head]')
      .evaluateAll((heads) =>
        heads.map((head) => head.parentElement!.getAttribute("aria-label")),
      );

  await addInputGroup(app, "Environment");
  await expect(
    group("Environment").getByRole("button", {
      name: "Environment",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await group("Environment")
    .getByRole("button", { name: "이 Group에 Input 추가" })
    .click();
  const input = app.getByRole("dialog", { name: "Input 추가" });
  await expect(input.getByText("Environment", { exact: true })).toBeVisible();
  await fillInputDialog(app, "Owner Email");
  await expect(
    group("Environment").getByRole("button", {
      name: "Owner Email",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");

  for (const width of [1440, 1100, 820]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect
      .poll(() =>
        app
          .locator("html")
          .evaluate((html) => html.scrollWidth <= window.innerWidth),
      )
      .toBe(true);
    const select = group("Environment").getByRole("button", {
      name: "Owner Email",
      exact: true,
    });
    await select.click();
    if (width === 820) {
      const drawer = app.getByRole("dialog", { name: "Owner Email 설정" });
      await expect(drawer).toBeVisible();
      await drawer.getByLabel("Input 이름").press("Escape");
      await expect(drawer).toBeHidden();
      await expect(select).toBeFocused();
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await drag(
    page,
    canvas.getByRole("button", { name: "Project URL 옮기기" }),
    group("Environment").locator("[data-node]"),
  );
  await expect(group("Environment").locator("[data-select-uid]")).toHaveText([
    /Project URL/,
    /Owner Email/,
  ]);
  await drag(
    page,
    canvas.getByRole("button", { name: "Config Path 옮기기" }),
    group("Common").locator("[data-zone-head]"),
  );
  await expect(canvas.getByRole("status", { name: "이동 안내" })).toContainText(
    "Item별 Input은 같은 Group 안에서만 순서를 바꿀 수 있습니다.",
  );
  await expect(
    group("Block별").getByRole("button", { name: "Config Path", exact: true }),
  ).toBeVisible();
  await drag(
    page,
    canvas.getByRole("button", { name: "Environment 옮기기" }),
    group("Regression").locator("[data-zone-head]"),
  );
  await expect
    .poll(order)
    .toEqual(["Common", "Environment", "Regression", "Block별"]);
  await showMode(app, "미리보기");
  const preview = app.getByRole("region", { name: "미리보기", exact: true });
  await expect(preview.getByRole("group")).toHaveCount(3);
  expect(
    await preview
      .getByRole("group")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("aria-label")),
      ),
  ).toEqual(["Environment", "Regression", "Block별"]);
  await expect(
    preview.getByRole("button", { name: /더보기|옮기기|첫 Input 추가/ }),
  ).toHaveCount(0);
  await showMode(app, "폼 구성");
  await group("Environment")
    .getByRole("button", { name: "Environment 더보기" })
    .click();
  await app.getByRole("menuitem", { name: "삭제", exact: true }).click();
  const confirm = app.getByRole("dialog", { name: "Environment 삭제" });
  await expect(confirm).toContainText("Input 2개");
  await expect(confirm).toContainText("Input은 Common으로 이동합니다");
  await confirm.getByRole("button", { name: "취소", exact: true }).click();
  await expect(group("Environment")).toBeVisible();
  await group("Environment")
    .getByRole("button", { name: "Environment 더보기" })
    .click();
  await app.getByRole("menuitem", { name: "삭제", exact: true }).click();
  await app
    .getByRole("dialog", { name: "Environment 삭제" })
    .getByRole("button", { name: "삭제", exact: true })
    .click();
  await expect(group("Environment")).toHaveCount(0);
  await expect(group("Common").locator("[data-select-uid]")).toHaveText([
    /Project URL/,
    /Owner Email/,
  ]);
  await app.getByRole("button", { name: "저장", exact: true }).click();
  await expect(app.getByText("저장됨", { exact: true })).toBeVisible();
  await page.reload();
  await expect(group("Common").locator("[data-select-uid]")).toHaveText([
    /Project URL/,
    /Owner Email/,
  ]);
  const draft = await admin.get<{
    sections: { inputs: { inputKey: string; inputGroup: string | null }[] }[];
  }>(request, `/admin/systems/${id}/draft`);
  expect(
    draft.sections[0].inputs.map((i) => [i.inputKey, i.inputGroup]),
  ).toEqual([
    ["url", null],
    ["owner_email", null],
    ["reg", "Regression"],
  ]);
  expect(errors).toEqual([]);
});
