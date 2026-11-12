import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import {
  admin,
  commonSection,
  createSystem,
  ensureBlockType,
  textInput,
  unique,
} from "../helpers/api";
import { addInput, addItemGroup, editSql, openArea } from "../helpers/s8";
import { shell } from "../helpers/shell";

// P2 통합 테스트: System 정의와 버전 (ADMIN).

async function openSystem(page: Page, id: number, tab = "inputs") {
  await page.goto(shell("adm01", `/admin/systems/${id}?tab=${tab}`));
  return page.frameLocator("#app");
}

/** The option source switch of the selected Dropdown or Button. */
async function source(app: FrameLocator, name: string) {
  await app
    .getByRole("region", { name: "설정 영역" })
    .getByText(name, { exact: true })
    .click();
}

async function pick(app: FrameLocator, label: string, option: string) {
  await app.getByLabel(label, { exact: true }).click();
  await app.getByTitle(option, { exact: true }).last().click();
}

async function save(app: FrameLocator) {
  // Match the visible text: after a save, Ant Design can leave its (invisible) loading icon in
  // the button, which makes the accessible name "loading 저장".
  await app
    .getByRole("button")
    .filter({ hasText: /^저장$/ })
    .click();
}

test("ADMIN defines a PR System with all four input types and the Draft survives a reload", async ({
  page,
  request,
}) => {
  const block = await ensureBlockType(request);
  const code = unique("PRSYS");
  await page.goto(shell("adm01", "/admin/systems"));
  const app = page.frameLocator("#app");
  await app.getByRole("button", { name: "+ System" }).click();
  const d = app.getByRole("dialog");
  await d.getByLabel("System Group").fill("E2E");
  await d.getByLabel("이름").fill(`PR System ${code}`);
  await expect(d.getByLabel("System Code")).toHaveValue(`PR_SYSTEM_${code}`);
  await d.getByLabel("System Code").fill(code);
  await d.getByLabel("Project · Revision (PR)").check();
  await d.getByRole("button", { name: "저장" }).click();

  await addInput(app, "Jira Project Key");
  await openArea(app, "입력 검증");
  await app.getByLabel("입력 검증 · 정규식").fill("^[A-Z]+-[A-Z]$");
  await addInput(app, "Power Domain", { type: "Dropdown" });
  await source(app, "직접 목록 작성");
  await app.getByRole("button", { name: "선택지 추가" }).click();
  await app.getByLabel("선택지 1 저장 값").fill("PD_MAIN");
  await app.getByLabel("선택지 1 표시 이름").fill("Main");
  await openArea(app, "기본값");
  await pick(app, "기본값 출처", "정적 목록");
  await pick(app, "기본값", "Main");

  await addItemGroup(app, "E2E Block");
  const zone = "E2E Block · Item마다 입력";
  await addInput(app, "Owner Modules", { type: "Button", zone });
  await source(app, "쿼리로 가져오기");
  await app.getByLabel("여러 개 선택 허용").click();
  await editSql(app, "SELECT 'm1' VALUE, 'm1' LABEL FROM DUAL");
  await addInput(app, "Permission OK", { type: "Checkbox", zone });

  await save(app);
  await expect(app.getByText("저장됨")).toBeVisible();

  await page.reload();
  const again = page.frameLocator("#app");
  for (const label of [
    "Jira Project Key",
    "Power Domain",
    "Owner Modules",
    "Permission OK",
  ]) {
    await expect(
      again.locator("[data-node]").getByText(label, { exact: true }),
    ).toBeVisible();
  }
  const systems = await admin.get<{ id: number; systemCode: string }[]>(
    request,
    "/admin/systems",
  );
  const id = systems.find((s) => s.systemCode === code)!.id;
  const draft = await admin.get<{
    sections: {
      sectionKey: string;
      subcatType: string | null;
      inputs: { inputKey: string }[];
    }[];
  }>(request, `/admin/systems/${id}/draft`);
  expect(
    draft.sections.map((s) => [
      s.sectionKey,
      s.subcatType,
      s.inputs.map((i) => i.inputKey),
    ]),
  ).toEqual([
    ["common", null, ["jira_project_key", "power_domain"]],
    ["e2e_block", block, ["owner_modules", "permission_ok"]],
  ]);
});

test("publishing makes v1 with a change summary; a label fixed on v1 also reaches the Draft @smoke", async ({
  page,
  request,
}) => {
  const s = await createSystem(request, unique("PUB"), "PR");
  await admin.put(request, `/admin/systems/${s.id}/draft`, {
    sections: [commonSection(textInput("jira_key", "Jira Key"))],
  });
  const app = await openSystem(page, s.id);
  await app.getByRole("button", { name: "버전 발행" }).click();
  const done = app.getByRole("dialog", { name: "v1를 발행했습니다" });
  await expect(done).toBeVisible();
  await expect(done.getByText("Input 추가 · common › jira_key")).toBeVisible();
  await done.getByRole("button", { name: "확인" }).click();
  await expect(
    app.getByRole("tab", { name: "버전 · 일괄 적용", selected: true }),
  ).toBeVisible();
  // the version list (P9: a list with registration counts, canvas A8)
  await expect(
    app.getByRole("button", { name: "v1", exact: true }),
  ).toBeVisible();

  await app.getByRole("tab", { name: "입력 정의" }).click();
  await app.getByRole("button", { name: "편집 시작" }).click();
  await expect(app.getByText("저장됨")).toBeVisible();
  await app.getByText("발행 버전 v1").click();
  await app
    .locator("[data-node]")
    .getByText("Jira Key", { exact: true })
    .click();
  await app.getByLabel("Input 이름").fill("Jira Project Key");
  await app.getByRole("button", { name: "표시 정보 저장" }).click();
  await expect(
    app.getByRole("button", { name: "표시 정보 저장" }),
  ).toBeHidden();

  await app.getByText("Draft", { exact: true }).click();
  await expect(
    app.locator("[data-node]").getByText("Jira Project Key", { exact: true }),
  ).toBeVisible();
});

test("discarding a Draft frees the Input Key it added", async ({
  page,
  request,
}) => {
  const s = await createSystem(request, unique("DISC"), "PR");
  await admin.put(request, `/admin/systems/${s.id}/draft`, {
    sections: [commonSection(textInput("a"))],
  });
  await admin.post(request, `/admin/systems/${s.id}/draft/publish`, {});
  await admin.post(request, `/admin/systems/${s.id}/draft`);
  const app = await openSystem(page, s.id);

  await addInput(app, "New X");
  await save(app);
  await expect(app.getByText("저장됨")).toBeVisible();
  await app.getByRole("button", { name: "Draft 폐기" }).click();
  await app.getByRole("button", { name: "폐기", exact: true }).click();
  await expect(app.getByRole("button", { name: "편집 시작" })).toBeVisible();

  await app.getByRole("button", { name: "편집 시작" }).click();
  await addInput(app, "New X", { type: "Checkbox" }); // the key new_x is free again
  await save(app);
  await expect(app.getByText("저장됨")).toBeVisible();
  await expect(
    app
      .getByRole("region", { name: "폼 구성 영역" })
      .getByRole("button", { name: "New X", exact: true }),
  ).toBeVisible();
  await openArea(app, "위치와 Input Key");
  await expect(
    app.getByRole("region", { name: "설정 영역" }).getByLabel("Input Key"),
  ).toHaveValue("new_x");
});

test("a P System cannot take a Block Section or a :revision query", async ({
  page,
  request,
}) => {
  await ensureBlockType(request);
  const s = await createSystem(request, unique("PSYS"), "P");
  const app = await openSystem(page, s.id);

  await app.getByRole("button", { name: "Group 추가", exact: true }).click();
  const d = app.getByRole("dialog", { name: "Input을 Group으로 묶기" });
  await d.getByRole("radio", { name: /Item마다 같은 Input 받기/ }).check();
  await d.getByLabel("Item Type").click();
  const option = app.locator('.ant-select-item[title="E2E Block"]');
  await expect(option).toHaveClass(/ant-select-item-option-disabled/);
  await expect(option.getByText("P System에서 쓸 수 없음")).toBeVisible();
  await d.getByText("어떻게 묶을까요?", { exact: true }).click(); // closes the option list
  await d.getByRole("button", { name: "취소" }).click();
  await expect(d).toBeHidden();

  await addInput(app, "DD", { type: "Dropdown" });
  await source(app, "쿼리로 가져오기");
  await editSql(app, "SELECT :revision VALUE, 1 LABEL FROM DUAL");
  await save(app);
  await expect(
    app.getByText("common › dd: 허용되지 않는 바인드 변수: :revision"),
  ).toBeVisible();
});

// P9zv: moving between tabs keeps the edits and does not ask; leaving the page does.
test("leaving with unsaved changes asks first", async ({ page, request }) => {
  const s = await createSystem(request, unique("LEAVE"), "PR");
  const app = await openSystem(page, s.id);
  await addInput(app, "A");
  await app.getByRole("tab", { name: /^기본 정보/ }).click();
  await expect(
    app.getByRole("tab", { name: /^기본 정보/, selected: true }),
  ).toBeVisible();
  await app.getByText("← System 목록").click();
  const ask = app.getByRole("dialog", {
    name: "저장하지 않은 변경이 있습니다",
  });
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "계속 편집" }).click();
  await app.getByRole("tab", { name: /^입력 정의/ }).click();
  await expect(app.getByText("저장 안 됨")).toBeVisible();
});
