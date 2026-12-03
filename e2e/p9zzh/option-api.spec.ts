import {
  expect,
  test,
  type APIRequestContext,
  type FrameLocator,
  type Page,
} from "@playwright/test";
import {
  admin,
  API,
  commonSection,
  createSystem,
  projectBody,
  textInput,
  unique,
} from "../helpers/api";
import { publishDraft } from "../helpers/s8";
import { shell } from "../helpers/shell";

// P9zzh 통합 테스트: 옵션 출처 API. 로컬의 가짜 Jira 연결 DEV_A(Project 몇 개)와
// DEV_B(1,500개)를 쓴다. ADMIN이 S8에서 Project 목록의 Jira를 "사용자가 고른 Jira"로 바꿔
// 발행하면, PM은 User Defined Item마다 다른 Jira를 고르고, Project를 입력해 걸러 고르고,
// Issue Type을 여러 개 골라 저장한다. 1,000개가 넘는 목록도 잘리지 않는다.

const PM = { "X-User-Id": "pm01" };

async function pm<T>(r: APIRequestContext, path: string, data: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()) as T;
}

async function open(
  page: Page,
  path: string,
  user: string,
): Promise<FrameLocator> {
  await page.goto(shell(user, path));
  return page.frameLocator("#app");
}

const api = (
  inputKey: string,
  label: string,
  apiKey: string,
  params: Record<string, string>,
  type = "DROPDOWN",
  extra: { key: string; values: string[] }[] = [],
) => ({
  inputKey,
  type,
  label,
  required: false,
  attrs: [
    { key: "option_source", values: ["API"] },
    { key: "option_api_key", values: [apiKey] },
    ...Object.entries(params).map(([n, v]) => ({
      key: `option_api_param.${n}`,
      values: [v],
    })),
    ...extra,
  ],
  options: [],
});

/** Picks an option of an antd Select in the app, typing `search` first when given. */
async function choose(
  app: FrameLocator,
  name: string,
  title: string,
  search?: string,
) {
  const box = app.getByRole("combobox", { name, exact: true });
  await box.click();
  if (search) await box.fill(search);
  await app.getByTitle(title, { exact: true }).click();
}

test("a PM picks a Jira per Item, filters its Projects and saves several Issue Types", async ({
  page,
  request,
}) => {
  const code = unique("E2EOA");
  const { id } = await createSystem(request, code, "P");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [
      commonSection(textInput("memo", "Memo")),
      {
        sectionKey: "jira_links",
        name: "Jira links",
        subcatType: "USER_DEFINED",
        minItems: 0,
        inputs: [
          api("jira", "Jira", "jira_instances", {}),
          // Saved with a fixed Jira; the ADMIN switches it to the Jira the user picks.
          api("proj", "Jira Project", "jira_projects", { jira: "DEV_B" }),
          api(
            "types",
            "Issue Types",
            "jira_issue_types",
            { jira: "{{in.jira}}", project_key: "{{in.proj}}" },
            "BUTTON",
            [{ key: "multi_yn", values: ["Y"] }],
          ),
        ],
      },
    ],
  });

  // S8: the Project list reads the Jira from the "Jira" Input
  const app = await open(page, `/admin/systems/${id}?tab=inputs`, "adm01");
  await app
    .getByRole("region", { name: "폼 구성 영역" })
    .getByText("Jira Project")
    .click();
  await expect(
    app.getByText("미리 등록된 API로 선택 목록을 가져옵니다."),
  ).toBeVisible();
  await expect(
    app.getByText("고정하면 사용자 화면에 Jira 선택 칸이 없습니다."),
  ).toBeVisible();
  await app.getByLabel("사용자가 고른 Jira").check();
  await choose(app, "Jira를 고르는 Input", "Jira (jira)");
  await publishDraft(app, "v1");

  // S5: two Items, each with its own Jira
  const prjCode = unique("OAP");
  const prj = await pm<{ id: number }>(
    request,
    "/projects",
    projectBody(prjCode, `${prjCode} 칩`),
  );
  const reg = await pm<{ id: number }>(request, "/registrations", {
    systemId: id,
    projectId: prj.id,
    revisionId: null,
  });
  const s5 = await open(page, `/registrations/${reg.id}`, "pm01");
  const addItem = async (name: string) => {
    await s5.getByLabel("Item name").fill(name);
    await s5.getByLabel("Item name").press("Enter");
  };

  await addItem("Main");
  await expect(s5.getByText("Enter Jira first").first()).toBeVisible();
  await choose(s5, "Jira", "Dev Jira A");
  // typing narrows the list to the labels that contain the text
  const projects = s5.getByRole("combobox", {
    name: "Jira Project",
    exact: true,
  });
  await projects.click();
  await projects.fill("two");
  await expect(
    s5.getByTitle("PROJ2 - Project Two", { exact: true }),
  ).toBeVisible();
  await expect(
    s5.getByTitle("PROJ1 - Project One", { exact: true }),
  ).toBeHidden();
  await projects.fill("proj1");
  await s5.getByTitle("PROJ1 - Project One", { exact: true }).click();
  await s5.getByRole("button", { name: "Look up Issue Types" }).click();
  let dialog = s5.getByRole("dialog", { name: "Issue Types" });
  await dialog.getByLabel("Defect").check();
  await dialog.getByLabel("Drop").check();
  await expect(dialog.getByLabel("Sub-task")).toHaveCount(0); // sub-tasks are left out
  await dialog.getByRole("button", { name: "Select" }).click();
  await s5.getByRole("button", { name: /Main/, expanded: true }).click(); // fold it

  await addItem("Bulk");
  await choose(s5, "Jira", "Dev Jira B");
  // past the 1,000-row limit of option queries
  await choose(s5, "Jira Project", "B1499 - Bulk 1499", "B1499");
  await s5.getByRole("button", { name: "Look up Issue Types" }).click();
  dialog = s5.getByRole("dialog", { name: "Issue Types" });
  await dialog.getByLabel("B1499 Task").check();
  await dialog.getByRole("button", { name: "Select" }).click();

  await s5.getByRole("button", { name: "Save", exact: true }).click();
  await expect(s5.getByText(/✓ Saved/)).toBeVisible();

  const form = await request.get(`${API}/registrations/${reg.id}/form`, {
    headers: PM,
  });
  const values = (
    (await form.json()) as {
      values: { inputKey: string; item: string | null; values: string[] }[];
    }
  ).values;
  const cell = (key: string, item: string) =>
    values.find((v) => v.inputKey === key && v.item === item)?.values;
  expect(cell("jira", "Main")).toEqual(["DEV_A"]);
  expect(cell("proj", "Main")).toEqual(["PROJ1"]);
  expect(cell("types", "Main")).toEqual(["Defect", "Drop"]);
  expect(cell("jira", "Bulk")).toEqual(["DEV_B"]);
  expect(cell("proj", "Bulk")).toEqual(["B1499"]);
  expect(cell("types", "Bulk")).toEqual(["B1499 Task"]);
});
