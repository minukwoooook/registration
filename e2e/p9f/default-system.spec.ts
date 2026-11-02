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
import { execute, query } from "../helpers/db";
import { shell } from "../helpers/shell";

// P9f 통합 테스트: Revision을 추가하면 PR Default System이 자동 등록되므로 S4의 [정보 입력으로 →]는
// 그 Registration의 S5로 간다. 비활성은 [해제] 확인 뒤에만 입력할 수 있다.
// Each test makes its own Product Type, so the defaults it sets touch no other test.

const PM = { "X-User-Id": "pm01" };

async function pm<T>(
  r: APIRequestContext,
  method: "post" | "patch",
  path: string,
  data?: unknown,
) {
  const res = await r[method](`${API}${path}`, { headers: PM, data });
  expect(res.ok(), `${method} ${path} ${await res.text()}`).toBeTruthy();
  return (await res.json()) as T;
}

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(shell("pm01", path));
  return page.frameLocator("#app");
}

/** A published PR System with one required Text Input "k" ("값"), a Default System of a new
 * Product Type (PRODUCT_TYPE is an external table: the local stub), and a Project of that type. */
async function setup(r: APIRequestContext) {
  const sysCode = unique("P9FDEF");
  const { id: systemId } = await createSystem(r, sysCode, "PR", "P9f");
  await admin.put(r, `/admin/systems/${systemId}/draft`, {
    sections: [commonSection({ ...textInput("k", "값"), required: true })],
  });
  await admin.post(r, `/admin/systems/${systemId}/draft/publish`, {});

  const ptCode = unique("P9FPT");
  await execute(
    "INSERT INTO PRODUCT_TYPE (PRODUCT_TYPE_CODE, NAME) VALUES (:c, :n)",
    { c: ptCode, n: `${ptCode}타입` },
  );
  await execute(
    "INSERT INTO R_PTYPE_DEFAULT_SYS (PRODUCT_TYPE_CODE, SYSTEM_ID, CREATED_BY, UPDATED_BY)" +
      " VALUES (:c, :s, 'adm01', 'adm01')",
    { c: ptCode, s: systemId },
  );
  const code = unique("P9FPRJ");
  const { id: projectId } = await pm<{ id: number }>(
    r,
    "post",
    "/projects",
    projectBody(code, `${code} 칩`, { productType: ptCode }),
  );
  return { systemId, systemName: `${sysCode} 이름`, projectId };
}

const registrationOf = async (projectId: number, systemId: number) =>
  (
    await query<[number, string]>(
      "SELECT REG_ID, ORIGIN FROM R_REGISTRATION WHERE PROJECT_ID = :p AND SYSTEM_ID = :s",
      { p: projectId, s: systemId },
    )
  )[0];

test("S4: a new Revision already holds the Default System, so 정보 입력으로 opens its S5 and the save works", async ({
  page,
  request,
}) => {
  const s = await setup(request);
  const app = await open(page, `/projects/${s.projectId}/systems/new`);
  const route = page.getByTestId("route");

  await app.getByRole("radio", { name: `${s.systemName} 선택` }).click();
  const plan = app.getByRole("region", { name: "선택한 System" });
  await plan.getByRole("button", { name: "+ 새 Revision 추가" }).click();
  const dialog = app.getByRole("dialog");
  await dialog.getByLabel("Revision 이름").fill("EVT1");
  await dialog.getByRole("button", { name: "추가", exact: true }).click();

  const next = plan.getByRole("button", { name: "정보 입력으로 →" });
  await expect(next).toBeEnabled();
  await next.click();

  const reg = await registrationOf(s.projectId, s.systemId);
  expect(reg[1]).toBe("DEFAULT_SYS");
  await expect(route).toContainText(`/registrations/${reg[0]}`);
  await expect(
    app.getByText("이 System은 기본 System으로 자동 추가되었습니다"),
  ).toBeVisible();

  await app.getByLabel(/값/).fill("x");
  await app.getByRole("button", { name: "저장", exact: true }).click();
  await expect(
    app.getByText("✓ 저장했습니다 · 등록 완료 상태입니다", { exact: true }),
  ).toBeVisible();
});

test("S4 → S5: a deactivated one asks before 해제 and then opens an editable S5", async ({
  page,
  request,
}) => {
  const s = await setup(request);
  await pm(request, "post", `/projects/${s.projectId}/revisions`, {
    name: "EVT1",
  });
  const reg = await registrationOf(s.projectId, s.systemId);
  await pm(request, "post", `/registrations/${reg[0]}/deactivate`);

  const app = await open(page, `/projects/${s.projectId}/systems/new`);
  const route = page.getByTestId("route");
  await app.getByRole("radio", { name: `${s.systemName} 선택` }).click();
  const plan = app.getByRole("region", { name: "선택한 System" });
  await plan.getByLabel("Revision").click();
  await app.getByTitle("EVT1").click();

  await expect(plan.getByText("이 Revision에서는 비활성입니다")).toBeVisible();
  await expect(
    plan.getByRole("button", { name: "정보 입력으로 →" }),
  ).toBeDisabled();
  await plan.getByRole("button", { name: "해제", exact: true }).click();
  await expect(
    app.getByText(
      /님이 \d{4}-\d{2}-\d{2}에 비활성화했습니다\. 해제하고 입력할까요\?/,
    ),
  ).toBeVisible();
  await app.getByRole("button", { name: "해제하고 입력" }).click();

  await expect(route).toContainText(`/registrations/${reg[0]}`);
  await expect(app.getByText("비활성 상태입니다")).toHaveCount(0);
  await app.getByLabel(/값/).fill("y");
  await app.getByRole("button", { name: "저장", exact: true }).click();
  await expect(
    app.getByText("✓ 저장했습니다 · 등록 완료 상태입니다", { exact: true }),
  ).toBeVisible();
});

test("S5: a deactivated Registration is read-only and the API refuses edits until 비활성 해제", async ({
  page,
  request,
}) => {
  const s = await setup(request);
  await pm(request, "post", `/projects/${s.projectId}/revisions`, {
    name: "EVT1",
  });
  const reg = await registrationOf(s.projectId, s.systemId);
  await pm(request, "post", `/registrations/${reg[0]}/deactivate`);

  const refused = await request.patch(`${API}/registrations/${reg[0]}/values`, {
    headers: PM,
    data: { changes: [{ inputKey: "k", item: null, values: ["x"] }] },
  });
  expect(refused.status()).toBe(409);

  const app = await open(page, `/registrations/${reg[0]}`);
  await expect(app.getByText("비활성 상태입니다")).toBeVisible();
  await expect(app.getByLabel(/값/)).toBeDisabled();
  await expect(
    app.getByRole("button", { name: "다른 Project에서 불러오기" }),
  ).toBeDisabled();

  await app.getByRole("button", { name: "비활성 해제" }).click();
  await expect(app.getByLabel(/값/)).toBeEnabled();
  await expect(app.getByText("비활성 상태입니다")).toHaveCount(0);
});
