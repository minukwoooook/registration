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
  ensureBlockType,
  projectBody,
  unique,
} from "../helpers/api";
import { openArea } from "../helpers/s8";
import { shell } from "../helpers/shell";

// P4b 통합 테스트: 입력 정의 구조 정리 (ADR-0020).

const PM = { "X-User-Id": "pm01" };
const ADMIN = { "X-User-Id": "adm01" };

async function openSystem(page: Page, id: number) {
  await page.goto(shell("adm01", `/admin/systems/${id}?tab=inputs`));
  return page.frameLocator("#app");
}

async function addInput(app: FrameLocator, zone: string, label: string) {
  await app.getByRole("button", { name: "+ 추가", exact: true }).click();
  await app.getByRole("button", { name: "Input 추가", exact: true }).click();
  const d = app.getByRole("dialog", { name: "Input 추가" });
  await d.getByLabel("추가할 위치").click();
  await app.locator(`.ant-select-item[title="${zone}"]`).click();
  await d.getByLabel("라벨").fill(label);
  await d.getByRole("button", { name: "추가" }).click();
  await expect(d).toBeHidden();
}

async function openGroupDialog(app: FrameLocator) {
  await app.getByRole("button", { name: "+ 추가", exact: true }).click();
  await app.getByRole("button", { name: "Group 추가", exact: true }).click();
  const d = app.getByRole("dialog", { name: "Group 추가" });
  await d.getByRole("radio", { name: /Item마다 입력받기/ }).check();
  await d.getByLabel("Item Type").click();
  return d;
}

// Ant Design puts the option's title on the .ant-select-item element itself.
const option = (app: FrameLocator, title: string) =>
  app.locator(`.ant-select-item[title="${title}"]`);

async function save(app: FrameLocator) {
  await app
    .getByRole("button")
    .filter({ hasText: /^저장$/ })
    .click();
  await expect(app.getByText("저장됨")).toBeVisible();
}

async function publish(app: FrameLocator) {
  await app.getByRole("button", { name: "버전 발행" }).click();
  const done = app.getByRole("dialog", { name: "v1를 발행했습니다" });
  await done.getByRole("button", { name: "확인" }).click();
}

async function pmPost<T>(r: APIRequestContext, path: string, data: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  if (!res.ok())
    throw new Error(`${path} → ${res.status()} ${await res.text()}`);
  return (await res.json()) as T;
}

test("Inputs are added without making a Section, and the PM form shows them", async ({
  page,
  request,
}) => {
  const s = await createSystem(request, unique("P4B"), "P");
  const app = await openSystem(page, s.id);
  await expect(app.locator("[data-node]")).toHaveCount(0); // no Section row
  await addInput(app, "Common", "Jira Project Key");
  await addInput(app, "Common", "Result Path");
  await expect(app.getByText("공통 Section")).toBeHidden();
  await save(app);
  await publish(app);

  const code = unique("P4B-");
  const prj = await pmPost<{ id: number }>(
    request,
    "/projects",
    projectBody(code, code),
  );
  const reg = await pmPost<{ id: number }>(request, "/registrations", {
    systemId: s.id,
    projectId: prj.id,
    revisionId: null,
  });
  await page.goto(shell("pm01", `/registrations/${reg.id}`));
  const form = page.frameLocator("#app");
  await expect(form.getByLabel(/Jira Project Key/)).toBeVisible();
  await expect(form.getByLabel(/Result Path/)).toBeVisible();
});

test("the key follows the label until it is edited, and is fixed once published", async ({
  page,
  request,
}) => {
  const s = await createSystem(request, unique("P4BK"), "PR");
  const app = await openSystem(page, s.id);
  await app.getByRole("button", { name: "+ 추가", exact: true }).click();
  await app.getByRole("button", { name: "Input 추가", exact: true }).click();
  const d = app.getByRole("dialog", { name: "Input 추가" });
  await d.getByLabel("라벨").fill("Jira Project Key");
  await expect(d.getByLabel("Input Key")).toHaveValue("jira_project_key");
  await expect(d.getByText(":in_jira_project_key")).toBeVisible();
  await d.getByLabel("Input Key").fill("jira_key");
  await d.getByLabel("라벨").fill("Jira Key");
  await expect(d.getByLabel("Input Key")).toHaveValue("jira_key");
  await d.getByRole("button", { name: "추가" }).click();
  await save(app);
  await publish(app);

  await app.getByRole("tab", { name: "입력 정의" }).click();
  await app
    .locator("[data-node]")
    .getByText("Jira Key", { exact: true })
    .click();
  await openArea(app, "Input Key");
  await expect(app.getByLabel("Input Key")).toBeDisabled();
  await expect(app.getByLabel("Input Key")).toHaveValue("jira_key");
});

test("a listed Sub Category gets one Section with its own name; User Defined takes names", async ({
  page,
  request,
}) => {
  // A type of its own: earlier stages add other types that may share a display name.
  const block = await ensureBlockType(request);
  const s = await createSystem(request, unique("P4BG"), "PR");
  const app = await openSystem(page, s.id);

  let d = await openGroupDialog(app);
  await option(app, "E2E Block").click();
  await expect(d.getByLabel("이름")).toBeHidden();
  await d.getByRole("button", { name: "추가" }).click();
  await expect(
    app.getByRole("group", { name: "E2E Block", exact: true }),
  ).toBeVisible();

  d = await openGroupDialog(app);
  await expect(option(app, "E2E Block")).toHaveClass(
    /ant-select-item-option-disabled/,
  );
  await expect(option(app, "E2E Block").getByText("이미 있음")).toBeVisible();
  await option(app, "User Defined").click();
  await d.getByLabel("이름").fill("Repository");
  await expect(d.getByLabel("Section Key")).toHaveValue("repository");
  await d.getByRole("button", { name: "추가" }).click();

  d = await openGroupDialog(app);
  await option(app, "User Defined").click();
  await d.getByLabel("이름").fill("Server");
  await d.getByRole("button", { name: "추가" }).click();
  await addInput(app, "Server", "Host");
  await save(app);

  const draft = await admin.get<{
    sections: { sectionKey: string; name: string; subcatType: string | null }[];
  }>(request, `/admin/systems/${s.id}/draft`);
  expect(
    draft.sections.map((x) => [x.sectionKey, x.name, x.subcatType]),
  ).toEqual([
    ["common", "Common", null],
    ["e2e_block", "E2E Block", block],
    ["repository", "Repository", "USER_DEFINED"],
    ["server", "Server", "USER_DEFINED"],
  ]);
});

test("new Sub Category types need a list query; User Defined is built in", async ({
  page,
  request,
}) => {
  const noQuery = await request.post(`${API}/admin/subcat-types`, {
    headers: ADMIN,
    data: { typeCode: unique("NOQ"), typeName: "No query" },
  });
  expect(noQuery.status()).toBe(400);
  const types = await admin.get<{ id: number; typeCode: string }[]>(
    request,
    "/admin/subcat-types",
  );
  const ud = types.find((t) => t.typeCode === "USER_DEFINED")!;
  const del = await request.delete(`${API}/admin/subcat-types/${ud.id}`, {
    headers: ADMIN,
  });
  expect(del.status()).toBe(409);

  await page.goto(shell("adm01", "/admin/settings?tab=subcat"));
  const app = page.frameLocator("#app");
  await app.getByRole("button", { name: "USER_DEFINED 수정" }).click();
  const d = app.getByRole("dialog");
  await expect(d.getByLabel("이름")).toBeEnabled();
  await expect(d.getByLabel("SQL")).toBeHidden();
  await expect(d.getByLabel("Revision 필요")).toBeHidden();
  await d.getByRole("button", { name: "취소" }).click();
  await app.getByRole("button", { name: "타입 추가" }).click();
  await expect(app.getByRole("dialog").getByLabel("SQL")).toBeVisible();
  await expect(app.getByRole("dialog").getByText(/직접 입력/)).toBeHidden();
});

test("a type name already used, even in another case, is refused with the reason", async ({
  page,
}) => {
  await page.goto(shell("adm01", "/admin/settings?tab=subcat"));
  const app = page.frameLocator("#app");
  await app.getByRole("button", { name: "타입 추가" }).click();
  const d = app.getByRole("dialog");
  await d.getByLabel("타입 코드").fill(unique("DUP"));
  await d.getByLabel("이름").fill("block"); // the seed has "Block"
  await d.getByLabel("SQL").fill("SELECT BLOCK_NAME VALUE FROM DEV_BLOCK");
  await d.getByRole("button", { name: "저장" }).click();
  await expect(app.getByText("이미 있는 타입 이름입니다")).toBeVisible();
  await expect(d).toBeVisible();
});

test("the preview opens a static Dropdown and lets you try a pick without changing the Draft", async ({
  page,
  request,
}) => {
  const s = await createSystem(request, unique("P4BP"), "PR");
  await admin.put(request, `/admin/systems/${s.id}/draft`, {
    sections: [
      commonSection({
        inputKey: "mode",
        type: "DROPDOWN",
        label: "Mode",
        required: false,
        attrs: [{ key: "option_source", values: ["STATIC"] }],
        options: [
          { value: "a", label: "Alpha" },
          { value: "b", label: "Beta" },
          { value: "c", label: "Gamma" },
        ],
      }),
    ],
  });
  const app = await openSystem(page, s.id);
  await app.getByRole("tab", { name: "PM 미리보기" }).click();
  const preview = app.getByRole("tabpanel", {
    name: "PM 미리보기",
    exact: true,
  });
  const field = preview.getByLabel("Mode", { exact: true });
  await field.click();
  for (const label of ["Alpha", "Beta", "Gamma"])
    await expect(option(app, label)).toBeVisible();
  await option(app, "Beta").click();
  // The option list renders outside the card, so "Beta" in the card is the picked value.
  await expect(preview).toContainText("Beta");
  await expect(app.getByText("저장 안 됨")).toBeHidden();
});
