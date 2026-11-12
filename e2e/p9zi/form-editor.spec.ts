import { expect, test } from "@playwright/test";
import {
  admin,
  commonSection,
  createSystem,
  ensureBlockType,
  textInput,
  unique,
} from "../helpers/api";
import { showMode } from "../helpers/s8";
import { shell } from "../helpers/shell";

test("S8 preserves unsaved definitions across preview and opens compact settings on demand", async ({
  page,
  request,
}) => {
  const block = await ensureBlockType(request);
  const { id } = await createSystem(request, unique("FORM"), "PR");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [
      commonSection(textInput("url", "Project URL"), {
        ...textInput("jira", "Jira Key"),
        inputGroup: "Environment",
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
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(shell("adm01", `/admin/systems/${id}?tab=inputs`));
  const app = page.frameLocator("#app");
  const canvas = app.getByRole("region", { name: "폼 구성 영역" });
  const settings = app.getByRole("region", { name: "설정 영역" });
  await expect(
    canvas.getByRole("button", { name: "Project URL", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(settings.getByLabel("Input 이름")).toHaveValue("Project URL");
  await app
    .getByRole("navigation", { name: "Group 바로가기" })
    .getByRole("button", { name: "Block별 Input 1개" })
    .click();
  await expect(
    settings.getByText("Item별 Input Group · Item마다 입력"),
  ).toBeVisible();
  await expect(settings.getByLabel("Section Key")).toHaveValue("blocks");
  await canvas
    .getByRole("button", { name: "Config Path", exact: true })
    .click();
  // Long enough to overflow a row, within the existing 200-byte LABEL limit.
  const longLabel = `Config Path ${"긴이름".repeat(20)}`;
  await settings.getByLabel("Input 이름").fill(longLabel);
  await showMode(app, "미리보기");
  const preview = app.getByRole("region", { name: "미리보기", exact: true });
  await expect(preview.getByText(longLabel, { exact: true })).toBeVisible();
  await expect(settings).toBeHidden();
  await expect(
    preview.getByRole("button", { name: /위로|아래로|Input 추가/ }),
  ).toHaveCount(0);
  await showMode(app, "폼 구성");
  await expect(
    canvas.getByRole("button", { name: longLabel, exact: true }),
  ).toHaveAttribute("aria-pressed", "true");

  for (const width of [1440, 1100, 820]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect
      .poll(() =>
        app.locator("html").evaluate((e) => e.scrollWidth <= window.innerWidth),
      )
      .toBe(true);
    if (width > 850) {
      await expect(settings).toBeVisible();
      await expect(settings.getByLabel("Input 이름")).toHaveValue(longLabel);
    } else {
      await expect(settings).toHaveCount(0);
      await expect(app.getByRole("dialog")).toHaveCount(0);
      const input = canvas.getByRole("button", {
        name: longLabel,
        exact: true,
      });
      await input.click();
      const drawer = app.getByRole("dialog", { name: `${longLabel} 설정` });
      await expect(drawer.getByLabel("Input 이름")).toHaveValue(longLabel);
      await drawer.getByLabel("Input 이름").press("Escape");
      await expect(drawer).toBeHidden();
      await expect(input).toBeFocused();
      await expect(input).toHaveAttribute("aria-pressed", "true");
    }
  }
  await app.getByRole("button", { name: "저장", exact: true }).click();
  await expect(app.getByText("저장됨", { exact: true })).toBeVisible();
  await page.reload();
  await expect(
    canvas.getByRole("button", { name: longLabel, exact: true }),
  ).toBeVisible();
  const draft = await admin.get<{
    sections: { inputs: { inputKey: string; label: string }[] }[];
  }>(request, `/admin/systems/${id}/draft`);
  expect(
    draft.sections.flatMap((s) => s.inputs).find((i) => i.inputKey === "path")
      ?.label,
  ).toBe(longLabel);
  expect(errors).toEqual([]);
});
