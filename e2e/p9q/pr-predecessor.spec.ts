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
import { query } from "../helpers/db";
import { shell } from "../helpers/shell";

// P9q 통합 테스트: PR System(POM)이 P System(Portal)의 선행이면 등록 안내만 한다. Portal을 추가할 때
// POM이 없는 Revision마다 함께 등록할지 묻고, Portal 등록 뒤 생긴 Revision은 S5와 허브가 알려 준다
// (spec.md → PR 선행 → P 후행).

const PM = { "X-User-Id": "pm01" };

async function pm<T>(r: APIRequestContext, path: string, data?: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  expect(res.ok(), `post ${path} ${await res.text()}`).toBeTruthy();
  return (await res.json()) as T;
}

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(shell("pm01", path));
  return page.frameLocator("#app");
}

async function published(
  r: APIRequestContext,
  code: string,
  scope: "P" | "PR",
) {
  const { id } = await createSystem(r, code, scope, "P9q");
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection(textInput("k", "값"))],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, name: `${code} 이름` };
}

/** POM (PR) precedes Portal (P); a Project with EVT1 and EVT2 and nothing registered. */
async function setup(r: APIRequestContext) {
  const pom = await published(r, unique("P9QPOM"), "PR");
  const portal = await published(r, unique("P9QPORTAL"), "P");
  await admin.put(r, `/admin/systems/${portal.id}/predecessors`, {
    systemIds: [pom.id],
  });
  const code = unique("P9QPRJ");
  const { id: projectId } = await pm<{ id: number }>(
    r,
    "/projects",
    projectBody(code, `${code} 칩`),
  );
  for (const name of ["EVT1", "EVT2"])
    await pm(r, `/projects/${projectId}/revisions`, { name });
  return { pom, portal, projectId };
}

const regsOf = (projectId: number, systemId: number) =>
  query<[number | null]>(
    "SELECT REVISION_ID FROM R_REGISTRATION WHERE PROJECT_ID = :p AND SYSTEM_ID = :s" +
      " ORDER BY REVISION_ID",
    { p: projectId, s: systemId },
  );

test("S4: adding Portal asks for POM in each Revision without it and registers them in order", async ({
  page,
  request,
}) => {
  const s = await setup(request);
  const app = await open(page, `/projects/${s.projectId}/systems/new`);
  const route = page.getByTestId("route");

  await app.getByRole("radio", { name: `${s.portal.name} 선택` }).click();
  const plan = app.getByRole("region", { name: "선택한 System" });
  await plan.getByRole("button", { name: "정보 입력으로 →" }).click();
  const dialog = app.getByRole("dialog", {
    name: "함께 추가할 System을 선택하세요",
  });
  for (const rev of ["EVT1", "EVT2"])
    await expect(
      dialog.getByRole("checkbox", {
        name: new RegExp(`^${s.pom.name} \\(${rev}\\)`),
      }),
    ).toBeChecked();
  await dialog.getByRole("button", { name: "정보 입력으로 →" }).click();

  // POM in EVT1, then POM in EVT2, then Portal
  await expect(app.getByText(/\/ EVT1$/)).toBeVisible();
  await app.getByRole("button", { name: "나중에 입력" }).click();
  await expect(app.getByText(/\/ EVT2$/)).toBeVisible();
  await app.getByRole("button", { name: "나중에 입력" }).click();
  await expect(app.getByRole("heading", { name: s.portal.name })).toBeVisible();
  await app.getByRole("button", { name: "저장하고 등록" }).click();

  await expect(route).toContainText("/registrations/");
  expect((await regsOf(s.projectId, s.pom.id)).length).toBe(2);
  await expect(app.getByRole("button", { name: /2\/2 등록/ })).toBeVisible();
});

test("S5 and the hub: a Revision added after Portal asks for POM there", async ({
  page,
  request,
}) => {
  const s = await setup(request);
  const revs = await query<[number]>(
    "SELECT REVISION_ID FROM R_PROJECT_REVISION WHERE PROJECT_ID = :p ORDER BY SORT_ORDER",
    { p: s.projectId },
  );
  for (const [rev] of revs)
    await pm(request, "/registrations", {
      systemId: s.pom.id,
      projectId: s.projectId,
      revisionId: rev,
    });
  const portal = await pm<{ id: number }>(request, "/registrations", {
    systemId: s.portal.id,
    projectId: s.projectId,
    revisionId: null,
  });
  const evt3 = await pm<{ id: number }>(
    request,
    `/projects/${s.projectId}/revisions`,
    {
      name: "EVT3",
    },
  );

  const hub = await open(page, `/projects/${s.projectId}`);
  const work = hub.getByRole("region", { name: "남은 일" });
  await work.getByRole("button", { name: /^추가 필요/ }).click(); // folded at start (P9t)
  // a Revision별 line names the Revision: `POM · EVT3  Portal의 선행 시스템` (P9v)
  const line = work
    .locator(".reg-work-row")
    .filter({ hasText: `${s.portal.name}의 선행 시스템` });
  await expect(line).toContainText(`${s.pom.name}EVT3`);
  await expect(
    line.getByRole("link", { name: `${s.pom.name} EVT3 추가하기` }),
  ).toHaveAttribute(
    "href",
    new RegExp(`systems/new\\?revision=${evt3.id}&system=${s.pom.id}$`),
  );

  const app = await open(page, `/registrations/${portal.id}`);
  await expect(
    app.getByText(
      `EVT3에 ${s.pom.name}이 등록되지 않았습니다(${s.portal.name}의 선행 시스템)`,
    ),
  ).toBeVisible();
  await app.getByRole("link", { name: "등록하러 가기 →" }).click();
  await expect(page.getByTestId("route")).toContainText(
    `/projects/${s.projectId}/systems/new?revision=${evt3.id}&system=${s.pom.id}`,
  );
});
