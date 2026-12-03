import { expect, test } from "@playwright/test";
import {
  admin,
  commonSection,
  createSystem,
  textInput,
  unique,
} from "../helpers/api";
import { headAddInput } from "../helpers/s8";
import { shell } from "../helpers/shell";

// P9zx: a first form from a new System to v1, with the next-step guide, the preview and the
// review before publishing (plan P9zx → 통합 시나리오 1–5, 8).

test("a new System reaches v1 through the next-step guide, preview and review", async ({
  page,
}) => {
  const code = unique("ZX");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(shell("adm01", "/admin/systems"));
  const app = page.frameLocator("#app");
  const guide = app.getByRole("status", { name: "다음 할 일" });

  // 1. [+ 새 System]: a Hangul-only name makes no Code, so the reason shows and saving waits
  await app.getByRole("button", { name: "+ 새 System" }).click();
  const create = app.getByRole("dialog", { name: "새 System" });
  await create.getByLabel("System Group").fill("Core");
  await create.getByLabel("System 이름").fill("회귀 관리");
  await expect(
    create.getByText(
      "이름에 영문이 없어 Code를 자동으로 만들 수 없습니다. 직접 입력하세요.",
    ),
  ).toBeVisible();
  const save = create.getByRole("button", { name: "저장하고 입력 정의로 →" });
  await expect(save).toBeDisabled();
  await create.getByLabel("System Code", { exact: true }).fill(code);
  await create.getByRole("radio", { name: /Revision마다 각각/ }).check();
  await save.click();
  await expect(
    app.getByRole("tab", { name: "입력 정의", selected: true }),
  ).toBeVisible();
  await expect(guide).toContainText(
    "사용자에게 받을 정보를 Input으로 추가하세요.",
  );

  // 2. a Dropdown without options: the guide asks for them; with them, it suggests the preview
  await guide.getByRole("button", { name: "Input 추가" }).click();
  const addInput = app.getByRole("dialog", { name: "Input 추가" });
  await addInput.getByLabel("Input 이름").fill("실행 환경");
  await addInput.getByLabel("Input Key").fill("run_env");
  await addInput.getByRole("radio", { name: /Dropdown/ }).check();
  await addInput.getByRole("button", { name: "추가하고 설정하기" }).click();
  await expect(addInput).toBeHidden();
  // A new Dropdown has no option source yet; then a direct list needs an option.
  await expect(guide).toContainText(
    "실행 환경 · 선택지를 직접 작성할지, 쿼리나 API로 가져올지 고르세요.",
  );
  await expect(
    guide.getByRole("button", { name: "설정 이어하기" }),
  ).toBeVisible();
  const settings = app.getByRole("region", { name: "설정 영역" });
  await settings.getByText("직접 목록 작성", { exact: true }).click();
  await expect(guide).toContainText(
    "실행 환경 · 선택지를 하나 이상 추가하세요.",
  );
  await settings.getByRole("button", { name: "선택지 추가" }).click();
  await settings.getByLabel("선택지 1 표시 이름").fill("개발");
  await settings.getByLabel("선택지 1 저장 값").fill("dev");
  // A Text Input to try in the preview.
  await headAddInput(app).click();
  await addInput.getByLabel("Input 이름").fill("메모");
  await addInput.getByLabel("Input Key").fill("memo");
  await addInput.getByRole("button", { name: "추가하고 설정하기" }).click();
  await expect(addInput).toBeHidden();
  await expect(guide).toContainText(
    "선택지 설정이 끝났어요. 입력 화면에서 직접 입력해 보세요.",
  );

  // 3. the preview: try a value and reset it; opening the review sends nothing
  await guide.getByRole("button", { name: "미리보기" }).click();
  const preview = app.getByRole("region", { name: "미리보기" });
  await expect(
    preview.getByText("입력 화면에서 직접 입력해 보세요"),
  ).toBeVisible();
  await expect(preview.getByLabel("샘플 Project")).toHaveCount(0); // nothing needs a query
  await preview.getByLabel(/메모/).fill("시험");
  await preview.getByRole("button", { name: "시험 값 초기화" }).click();
  await expect(preview.getByLabel(/메모/)).toHaveValue("");
  await expect(guide).toContainText(
    "입력할 폼을 확인했으면 발행 전 검토를 진행하세요.",
  );
  const calls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/")) calls.push(`${r.method()} ${r.url()}`);
  });
  await guide.getByRole("button", { name: "발행 전 검토" }).click();
  const review = app.getByRole("dialog", { name: "발행 전 검토" });
  await expect(review.getByText("첫 버전으로 발행할 수 있어요")).toBeVisible();
  await expect(
    review.getByRole("region", { name: "System 기본 정보" }),
  ).toContainText(code);
  const inputs = review.getByRole("region", {
    name: "Input 2개 · 필수 입력 0개",
  });
  await expect(inputs).toContainText("실행 환경");
  await expect(inputs).toContainText("메모");
  await expect(
    review.getByRole("complementary", { name: "발행하면 달라지는 점" }),
  ).toBeVisible();
  expect(calls).toEqual([]);

  // 4. [설정 ›] goes to that Input; a change made there shows when the review opens again
  await inputs
    .locator("div")
    .filter({ hasText: /^메모/ })
    .getByRole("button", { name: "설정 ›" })
    .click();
  await expect(review).toBeHidden();
  await expect(settings.getByLabel("Input 이름")).toHaveValue("메모");
  await settings.getByLabel("Input 이름").fill("작업 메모");
  await app.getByRole("button", { name: "발행 전 검토 →" }).click();
  await expect(review.getByRole("region", { name: /Input 2개/ })).toContainText(
    "작업 메모",
  );

  // 5. [v1 발행하기]: the Versions tab with the first-publish box; its button shows the form
  await review.getByRole("button", { name: "v1 발행하기" }).click();
  await expect(
    app.getByRole("tab", { name: "버전 · 일괄 적용", selected: true }),
  ).toBeVisible();
  await expect(app.getByText("첫 폼을 v1으로 발행했습니다")).toBeVisible();
  await expect(
    app.getByRole("dialog", { name: "v1를 발행했습니다" }),
  ).toHaveCount(0);
  await app.getByRole("button", { name: "발행한 폼 확인" }).click();
  await expect(
    app.getByRole("tab", { name: "입력 정의", selected: true }),
  ).toBeVisible();
  await expect(preview.getByLabel(/작업 메모/)).toBeVisible();
  await expect(app.getByText("v1 · 발행됨")).toBeVisible();
  expect(errors).toEqual([]);
});

test("S7 opens an unpublished System at its inputs, a published one at its basic info", async ({
  page,
  request,
}) => {
  const draft = await createSystem(request, unique("ZXD"), "P");
  const published = await createSystem(request, unique("ZXP"), "P");
  await admin.put(request, `/admin/systems/${published.id}/draft`, {
    sections: [commonSection(textInput("memo", "메모"))],
  });
  await admin.post(request, `/admin/systems/${published.id}/draft/publish`, {});
  const list = await admin.get<{ id: number; systemName: string }[]>(
    request,
    "/admin/systems",
  );
  const name = (id: number) => list.find((s) => s.id === id)!.systemName;

  await page.goto(shell("adm01", "/admin/systems"));
  const app = page.frameLocator("#app");
  const row = (id: number) =>
    app.getByRole("row").filter({ hasText: name(id) });
  await expect(row(draft.id)).toContainText("미발행 · Draft");
  await row(draft.id)
    .getByRole("link", { name: name(draft.id) })
    .click();
  await expect(
    app.getByRole("tab", { name: "입력 정의", selected: true }),
  ).toBeVisible();

  await page.goto(shell("adm01", "/admin/systems"));
  await expect(row(published.id)).toContainText("발행 v1");
  await row(published.id)
    .getByRole("link", { name: name(published.id) })
    .click();
  await expect(
    app.getByRole("tab", { name: "기본 정보", selected: true }),
  ).toBeVisible();
});
