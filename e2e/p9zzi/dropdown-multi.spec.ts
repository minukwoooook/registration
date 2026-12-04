import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import {
  admin,
  API,
  commonSection,
  createSystem,
  projectBody,
  unique,
} from "../helpers/api";
import { publishDraft } from "../helpers/s8";
import { shell } from "../helpers/shell";

// P9zzi 통합 테스트: Dropdown 다중 선택. ADMIN이 S8에서 직접 목록 Dropdown과 API Dropdown(Jira
// Issue Type, 로컬 가짜 Jira DEV_A)에 "여러 개 선택 허용"을 켜고 발행한다. PM은 S5에서 직접 목록
// 칸에 두 값을 거꾸로 고르고, Issue Type 칸에서 글자를 입력해 걸러 두 개를 고른 뒤 저장한다.
// 직접 목록은 옵션 순서, Issue Type은 고른 순서로 저장된다.

const PM = { "X-User-Id": "pm01" };

async function open(
  page: Page,
  path: string,
  user: string,
): Promise<FrameLocator> {
  await page.goto(shell(user, path));
  return page.frameLocator("#app");
}

test("a PM picks several values in a static and an API Dropdown", async ({
  page,
  request,
}) => {
  const code = unique("E2EDM");
  const { id } = await createSystem(request, code, "P");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [
      commonSection(
        {
          inputKey: "env",
          type: "DROPDOWN",
          label: "Env",
          required: false,
          attrs: [{ key: "option_source", values: ["STATIC"] }],
          options: [
            { value: "dev", label: "Development" },
            { value: "stg", label: "Staging" },
            { value: "prd", label: "Production" },
          ],
        },
        {
          inputKey: "types",
          type: "DROPDOWN",
          label: "Issue Types",
          required: false,
          attrs: [
            { key: "option_source", values: ["API"] },
            { key: "option_api_key", values: ["jira_issue_types"] },
            { key: "option_api_param.jira", values: ["DEV_A"] },
            { key: "option_api_param.project_key", values: ["PROJ1"] },
          ],
          options: [],
        },
      ),
    ],
  });

  // S8: turn on "여러 개 선택 허용" for both Dropdowns
  const app = await open(page, `/admin/systems/${id}?tab=inputs`, "adm01");
  const canvas = app.getByRole("region", { name: "폼 구성 영역" });
  for (const label of ["Env", "Issue Types"]) {
    await canvas.getByText(label, { exact: true }).click();
    await app.getByLabel("여러 개 선택 허용").check();
    await expect(
      canvas.getByText("Dropdown · 목록에서 여러 개 선택"),
    ).toHaveCount(label === "Env" ? 1 : 2);
  }
  await publishDraft(app, "v1");

  // S5
  const prjCode = unique("DMP");
  const prj = await request.post(`${API}/projects`, {
    headers: PM,
    data: projectBody(prjCode, `${prjCode} 칩`),
  });
  expect(prj.ok(), await prj.text()).toBeTruthy();
  const reg = await request.post(`${API}/registrations`, {
    headers: PM,
    data: { systemId: id, projectId: (await prj.json()).id, revisionId: null },
  });
  expect(reg.ok(), await reg.text()).toBeTruthy();
  const regId = (await reg.json()).id as number;
  const s5 = await open(page, `/registrations/${regId}`, "pm01");

  const env = s5.getByRole("combobox", { name: "Env", exact: true });
  await env.click();
  await s5.getByTitle("Production", { exact: true }).click();
  await s5.getByTitle("Development", { exact: true }).click();
  await env.press("Escape");

  const types = s5.getByRole("combobox", { name: "Issue Types", exact: true });
  await types.click();
  await types.fill("dr");
  await expect(s5.getByTitle("Defect", { exact: true })).toBeHidden(); // narrowed
  await s5.getByTitle("Drop", { exact: true }).click();
  await types.fill("def");
  await s5.getByTitle("Defect", { exact: true }).click();
  await types.press("Escape");

  await s5.getByRole("button", { name: "Save", exact: true }).click();
  await expect(s5.getByText(/✓ Saved/)).toBeVisible();

  const form = await request.get(`${API}/registrations/${regId}/form`, {
    headers: PM,
  });
  const values = (
    (await form.json()) as { values: { inputKey: string; values: string[] }[] }
  ).values;
  const cell = (key: string) => values.find((v) => v.inputKey === key)?.values;
  expect(cell("env")).toEqual(["dev", "prd"]); // the option order
  expect(cell("types")).toEqual(["Drop", "Defect"]); // the chosen order

  // reopened, both cells show every value
  const again = await open(page, `/registrations/${regId}`, "pm01");
  const envField = again.locator(".ant-select", {
    has: again.getByRole("combobox", { name: "Env", exact: true }),
  });
  await expect(envField).toContainText("Development");
  await expect(envField).toContainText("Production");
  const typesField = again.locator(".ant-select", {
    has: again.getByRole("combobox", { name: "Issue Types", exact: true }),
  });
  await expect(typesField).toContainText("Drop");
  await expect(typesField).toContainText("Defect");
});
