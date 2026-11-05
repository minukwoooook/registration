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
import { shell } from "../helpers/shell";

// P9zq 통합 테스트: User Defined Item 입력 안내. ADMIN이 S8에서 Item 명칭·입력 안내·이름 입력
// 예시를 정하고 미리보기에서 추가해 본 뒤 발행하면, PM S5의 추가 영역이 그 안내를 쓰고 Item을
// 추가·저장할 수 있다. 발행 버전에서 [표시 정보 저장]으로 고친 안내도 S5에 보인다.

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

const dashboards = (guide: Record<string, string | null> = {}) => ({
  sectionKey: "dashboards",
  name: "Dashboards",
  subcatType: "USER_DEFINED",
  minItems: 1,
  inputs: [{ ...textInput("jql", "JQL"), required: true }],
  ...guide,
});

test("Item guidance set in S8 words the PM's add area, and a display edit reaches S5", async ({
  page,
  request,
}) => {
  const code = unique("E2EUD");
  const { id } = await createSystem(request, code, "P");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [commonSection(), dashboards()],
  });

  // S8 Draft: without guidance the add area says Item; the settings change it at once
  let app = await open(page, `/admin/systems/${id}?tab=inputs`, "adm01");
  const canvas = app.getByRole("region", { name: "폼 편집 영역" });
  const zone = canvas.getByRole("group", { name: "Dashboards", exact: true });
  await expect(zone.getByLabel("Item 이름")).toBeDisabled();
  await zone.getByRole("button", { name: "Dashboards", exact: true }).click();
  await app.getByLabel(/^Item 명칭/).fill("Dashboard");
  await app
    .getByLabel(/^입력 안내/)
    .fill("같은 Jira Project라도 JQL별로 Dashboard를 추가하세요.");
  await app.getByLabel(/^이름 입력 예시/).fill("예: ABC 버그 현황");
  await expect(zone.getByLabel("Dashboard 이름")).toHaveAttribute(
    "placeholder",
    "예: ABC 버그 현황",
  );

  // the preview adds an Item without a sample Project
  await app.getByRole("tab", { name: "미리보기" }).click();
  const preview = app.getByRole("tabpanel", { name: "미리보기", exact: true });
  await preview.getByLabel("Dashboard 이름").fill("시험");
  await preview.getByLabel("Dashboard 이름").press("Enter");
  await expect(preview.getByText("시험", { exact: true })).toBeVisible();
  await app.getByRole("tab", { name: "편집", exact: true }).click();

  await app.getByRole("button", { name: "버전 발행" }).click();
  await app
    .getByRole("dialog", { name: "v1를 발행했습니다" })
    .getByRole("button", { name: "확인" })
    .click();

  // S5: the guidance and the example; Enter adds and opens the card
  const prjCode = unique("UDP");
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
  let s5 = await open(page, `/registrations/${reg.id}`, "pm01");
  const name = s5.getByLabel("Dashboard 이름");
  await expect(
    s5.getByText("같은 Jira Project라도 JQL별로 Dashboard를 추가하세요."),
  ).toBeVisible();
  await expect(name).toHaveAttribute("placeholder", "예: ABC 버그 현황");
  await expect(s5.getByText("추가한 Dashboard 없음")).toBeVisible();
  await expect(s5.getByText("Dashboard 1개 이상 필요")).toBeVisible();
  await name.fill("ABC 버그 현황");
  await name.press("Enter");
  await expect(s5.getByLabel(/JQL/)).toBeFocused();
  await name.fill("ABC 버그 현황");
  await expect(
    s5.getByText("이미 추가한 이름입니다. 다른 이름을 입력하세요."),
  ).toBeVisible();
  await expect(
    s5.getByRole("button", { name: "Dashboard 추가" }),
  ).toBeDisabled();
  await s5.getByLabel(/JQL/).fill("project = ABC AND issuetype = Bug");
  await s5.getByRole("button", { name: "저장", exact: true }).click();
  await expect(s5.getByText("저장했습니다 · 등록 완료 상태입니다")).toBeVisible();

  // a display edit on the published version: S5 shows it after a reload, values kept
  app = await open(page, `/admin/systems/${id}?tab=inputs`, "adm01");
  await app
    .getByRole("region", { name: "폼 편집 영역" })
    .getByRole("button", { name: "Dashboards", exact: true })
    .click();
  await app.getByLabel(/^입력 안내/).fill("JQL마다 하나씩 추가하세요.");
  await app.getByRole("button", { name: "표시 정보 저장" }).click();
  await expect(app.getByRole("button", { name: "표시 정보 저장" })).toBeHidden();
  s5 = await open(page, `/registrations/${reg.id}`, "pm01");
  await expect(s5.getByText("JQL마다 하나씩 추가하세요.")).toBeVisible();
  await expect(s5.getByText("ABC 버그 현황", { exact: true })).toBeVisible();
  await expect(s5.getByText("최소 1개 · Dashboard 1개")).toBeVisible();
});

test("a User Defined Section without guidance keeps the Item wording on S5", async ({
  page,
  request,
}) => {
  const code = unique("E2EUN");
  const { id } = await createSystem(request, code, "P");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [commonSection(), dashboards()],
  });
  await admin.post(request, `/admin/systems/${id}/draft/publish`, {});
  const prjCode = unique("UNP");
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
  await expect(s5.getByLabel("Item 이름")).toHaveAttribute(
    "placeholder",
    "Item 이름",
  );
  await expect(s5.getByRole("button", { name: "Item 추가" })).toBeDisabled();
  await expect(s5.getByText("추가한 Item 없음")).toBeVisible();
  await expect(s5.getByText("Item 1개 이상 필요")).toBeVisible();
});
