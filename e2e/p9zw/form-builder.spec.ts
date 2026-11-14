import { expect, test, type Locator, type Page } from "@playwright/test";
import { admin, commonSection, createSystem, unique } from "../helpers/api";
import { headAddInput } from "../helpers/s8";
import { shell } from "../helpers/shell";

// P9zw: the form builder of S8 (plan P9zw → 통합 시나리오 1–6).

async function drag(page: Page, source: Locator, target: Locator) {
  // Same pointer steps as p9zj: dnd-kit needs a small move to pick up, then hover frames.
  await source.scrollIntoViewIfNeeded();
  const from = (await source.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 8, from.y + from.height / 2, {
    steps: 3,
  });
  await target.scrollIntoViewIfNeeded();
  const to = (await target.boundingBox())!;
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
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

test("S8 builds a form: add an Input, its options, a Group, and an Input in that Group", async ({
  page,
  request,
}) => {
  const { id } = await createSystem(request, unique("ZWSYS"), "P");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [commonSection()],
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(shell("adm01", `/admin/systems/${id}?tab=inputs`));
  const app = page.frameLocator("#app");
  const canvas = app.getByRole("region", { name: "폼 구성 영역" });
  const settings = app.getByRole("region", { name: "설정 영역" });
  const card = (name: string) =>
    canvas
      .locator("[data-select-uid]")
      .filter({ has: app.getByText(name, { exact: true }) });
  const group = (name: string) =>
    canvas.getByRole("group", { name, exact: true });

  // 1. an empty Draft shows the empty form
  await expect(
    canvas.getByText("사용자에게 어떤 정보를 받을까요?"),
  ).toBeVisible();
  await expect(
    canvas.getByRole("button", { name: "첫 Input 추가" }),
  ).toBeVisible();
  await expect(
    canvas.getByRole("button", { name: "Group 먼저 만들기" }),
  ).toBeVisible();

  // 2. [Input 추가] → Dropdown: no place to pick, the settings scroll to the options
  await headAddInput(app).click();
  const addInput = app.getByRole("dialog", { name: "Input 추가" });
  await addInput.getByLabel("Input 이름").fill("실행 환경");
  // Hangul only: no Key can be made from the name, so its field shows.
  await addInput.getByLabel("Input Key").fill("run_env");
  await addInput.getByRole("radio", { name: /Dropdown/ }).check();
  await expect(addInput.getByText("추가할 위치")).toHaveCount(0);
  await addInput.getByRole("button", { name: "추가하고 설정하기" }).click();
  await expect(addInput).toBeHidden();
  await expect(card("실행 환경")).toContainText("선택지 설정 필요");
  const need = settings.getByText("다음으로, 선택지를 정해 주세요");
  await expect(need).toBeInViewport();

  // 3. two options: the card lists them and the note turns green; reordering follows
  await settings.getByText("직접 목록 작성", { exact: true }).click();
  for (const [n, label, value] of [
    [1, "개발", "dev"],
    [2, "운영", "prd"],
  ] as const) {
    await settings.getByRole("button", { name: "선택지 추가" }).click();
    await settings.getByLabel(`선택지 ${n} 표시 이름`).fill(label);
    await settings.getByLabel(`선택지 ${n} 저장 값`).fill(value);
  }
  await expect(card("실행 환경")).toContainText("개발 · 운영");
  await expect(settings.getByText("선택지가 준비되었어요")).toBeVisible();
  await expect(need).toHaveCount(0);
  // dnd-kit measures between keys: wait for the pick-up, then its announcement.
  const handle = settings.getByRole("button", { name: "선택지 2 이동" });
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowUp");
  await expect(
    app.locator("[id^=DndLiveRegion]").filter({ hasText: "droppable area 0" }),
  ).toHaveCount(1);
  await page.keyboard.press("Space");
  await expect(card("실행 환경")).toContainText("운영 · 개발");

  // 4. [Group 추가]: an empty Group box, and no Input dialog after it
  await app.getByRole("button", { name: "Group 추가", exact: true }).click();
  const addGroup = app.getByRole("dialog", { name: "Input을 Group으로 묶기" });
  await addGroup
    .getByRole("radio", { name: /관련된 Input을 한곳에 모으기/ })
    .check();
  await addGroup.getByLabel("Group 이름").fill("실행 설정");
  await addGroup.getByRole("button", { name: "Group 만들기" }).click();
  await expect(addGroup).toBeHidden();
  await expect(group("실행 설정")).toContainText("아직 Input이 없습니다");
  await expect(app.getByRole("dialog", { name: "Input 추가" })).toHaveCount(0);

  // 5. drag the card into the empty Group box
  await drag(
    page,
    canvas.getByRole("button", { name: "실행 환경 옮기기" }),
    group("실행 설정").locator("[data-zone-head]"),
  );
  await expect(group("실행 설정").locator("[data-select-uid]")).toHaveText([
    /실행 환경/,
  ]);
  await expect(canvas.getByRole("status", { name: "이동 안내" })).toHaveText(
    "실행 환경 · 실행 설정의 1번째로 이동했어요.",
  );

  // 6. "이 Group에 Input 추가": the Group is fixed, and the Input goes to its end
  await group("실행 설정")
    .getByRole("button", { name: "이 Group에 Input 추가" })
    .click();
  await expect(
    addInput.getByText("이 Group의 Input으로 추가합니다."),
  ).toBeVisible();
  await expect(addInput.getByText("추가할 위치")).toHaveCount(0);
  await addInput.getByLabel("Input 이름").fill("실행 모드");
  await addInput.getByLabel("Input Key").fill("run_mode");
  await addInput.getByRole("button", { name: "추가하고 설정하기" }).click();
  await expect(group("실행 설정").locator("[data-select-uid]")).toHaveText([
    /실행 환경/,
    /실행 모드/,
  ]);

  await app.getByRole("button", { name: "Draft 저장", exact: true }).click();
  await expect(app.getByText("Draft 저장됨")).toBeVisible();
  const draft = await admin.get<{
    sections: {
      inputs: {
        inputKey: string;
        inputGroup: string | null;
        options: { value: string }[];
      }[];
    }[];
  }>(request, `/admin/systems/${id}/draft`);
  expect(
    draft.sections[0].inputs.map((i) => [
      i.inputKey,
      i.inputGroup,
      i.options.map((o) => o.value),
    ]),
  ).toEqual([
    ["run_env", "실행 설정", ["prd", "dev"]],
    ["run_mode", "실행 설정", []],
  ]);
  expect(errors).toEqual([]);
});
