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

  await app.getByRole("radio", { name: `Select ${s.systemName}` }).click();
  const plan = app.getByRole("region", { name: `Settings for adding ${s.systemName}` });
  await plan.getByRole("button", { name: "Add Revision" }).click();
  await plan.getByLabel("Not listed? Type it").fill("EVT1");
  await plan.getByRole("button", { name: "Add and select" }).click();

  const next = plan.getByRole("button", { name: "Enter details →" });
  await expect(next).toBeEnabled();
  await next.click();

  const reg = await registrationOf(s.projectId, s.systemId);
  expect(reg[1]).toBe("DEFAULT_SYS");
  await expect(route).toContainText(`/registrations/${reg[0]}`);
  await expect(
    app.getByText("This System was added automatically as a Default System"),
  ).toBeVisible();

  await app.getByLabel(/값/).fill("x");
  await app.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    app.getByText("✓ Saved · Registered", { exact: true }),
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
  await app.getByRole("radio", { name: `Select ${s.systemName}` }).click();
  const plan = app.getByRole("region", { name: `Settings for adding ${s.systemName}` });
  await plan.getByRole("radio", { name: "EVT1" }).click();

  await expect(plan.getByText("Deactivated for this Revision")).toBeVisible();
  await expect(
    plan.getByRole("button", { name: "Enter details →" }),
  ).toBeDisabled();
  await plan.getByRole("button", { name: "Reactivate", exact: true }).click();
  await expect(
    app.getByText(
      /deactivated by .+ on \d{4}-\d{2}-\d{2}\. Reactivate and enter details\?/,
    ),
  ).toBeVisible();
  await app.getByRole("button", { name: "Reactivate and enter" }).click();

  await expect(route).toContainText(`/registrations/${reg[0]}`);
  await expect(app.getByText("This System is deactivated")).toHaveCount(0);
  await app.getByLabel(/값/).fill("y");
  await app.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    app.getByText("✓ Saved · Registered", { exact: true }),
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
  await expect(app.getByText("This System is deactivated")).toBeVisible();
  await expect(app.getByLabel(/값/)).toBeDisabled();
  await expect(
    app.getByRole("button", { name: "Copy from another Project" }),
  ).toBeDisabled();

  await app.getByRole("button", { name: "Reactivate" }).click();
  await expect(app.getByLabel(/값/)).toBeEnabled();
  await expect(app.getByText("This System is deactivated")).toHaveCount(0);
});
