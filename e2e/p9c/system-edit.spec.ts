import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import {
  admin,
  commonSection,
  createSystem,
  textInput,
  unique,
} from "../helpers/api";
import { shell } from "../helpers/shell";

// P9c 통합 테스트: S7 새 System이 기본 정보 전체(설명·담당자 Knox ID)를 받고,
// S8 플러그인 인자에 [Input 값 넣기]로 {{in.<key>}}를 넣는다.

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(shell("adm01", path));
  return page.frameLocator("#app");
}

test("a new System takes its description and owners typed as Knox IDs", async ({
  page,
}) => {
  const name = unique("Owner Sys ");
  const knox = unique("knox_");
  const app = await open(page, "/admin/systems");

  await app.getByRole("button", { name: "+ 새 System" }).click();
  const d = app.getByRole("dialog");
  await d.getByLabel("System Group").fill("Core");
  await d.getByLabel("System 이름").fill(name);
  await d.getByRole("radio", { name: /Project마다 한 번/ }).check();
  await d.getByLabel("설명").fill("담당자 확인용");
  // pm01 is in HR (shown with the name), the other ID is not (shown as typed).
  await d.getByLabel("담당자 · Knox ID").fill(`pm01 ${knox}`);
  await d.getByLabel("담당자 · Knox ID").press("Enter");
  await d.getByRole("button", { name: "저장하고 입력 정의로 →" }).click();
  await expect(
    app.getByRole("tab", { name: "입력 정의", selected: true }),
  ).toBeVisible();

  await page.goto(shell("adm01", "/admin/systems"));
  const row = app.getByRole("row").filter({ hasText: name });
  await expect(row).toContainText(`${knox}, 김하늘`); // owners are listed by ID

  await row.getByRole("link", { name }).click();
  await app.getByRole("tab", { name: "기본 정보" }).click();
  await expect(app.getByLabel("설명")).toHaveValue("담당자 확인용");
  await expect(app.getByText("김하늘 (pm01)")).toBeVisible();
  await expect(app.getByText(knox, { exact: true })).toBeVisible();
});

test("a plugin param takes another Input's value from the list", async ({
  page,
  request,
}) => {
  const { id } = await createSystem(request, unique("E2EPLG"), "P");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [
      commonSection(textInput("jira_project_key", "Jira 프로젝트 키"), {
        inputKey: "jira_ok",
        type: "CHECKBOX",
        label: "Jira 권한 확인",
        required: false,
        attrs: [
          { key: "action_type", values: ["PLUGIN"] },
          { key: "action_key", values: ["dev_prefix"] },
          { key: "action_param.value", values: ["OK"] },
        ],
        options: [],
      }),
    ],
  });
  const app = await open(page, `/admin/systems/${id}?tab=inputs`);

  // 체크할 때의 동작 is not folded (P9zw).
  await app.getByText("Jira 권한 확인", { exact: true }).first().click();
  const value = app.getByLabel("Value to check *");
  await value.fill("OK-");
  await app.getByRole("button", { name: "Value to check에 Input 값 넣기" }).click();
  await app.getByText("Jira 프로젝트 키 (jira_project_key)").click();
  await expect(value).toHaveValue("OK-{{in.jira_project_key}}");
  await app.getByRole("button", { name: "Draft 저장", exact: true }).click();
  await expect(app.getByText("저장됨")).toBeVisible();

  const draft = await admin.get<{
    sections: {
      inputs: {
        inputKey: string;
        attrs: { key: string; values: string[] }[];
      }[];
    }[];
  }>(request, `/admin/systems/${id}/draft`);
  const ok = draft.sections[0].inputs.find((i) => i.inputKey === "jira_ok")!;
  expect(ok.attrs).toContainEqual({
    key: "action_param.value",
    values: ["OK-{{in.jira_project_key}}"],
  });
});
