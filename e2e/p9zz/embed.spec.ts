import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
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

// P9zz 통합 테스트: 각 System 페이지의 팝업이 앱 주소를 직접 iframe으로 연다(ADR-0037). 여기서는
// iframe 없이 같은 주소를 바로 연다(embed 모드는 첫 주소로 정해진다, screens.md → S5-E).

const PM = { "X-User-Id": "pm01" };

async function pm<T>(r: APIRequestContext, path: string, data?: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  expect(res.ok(), `post ${path} ${await res.text()}`).toBeTruthy();
  return (await res.json()) as T;
}

async function published(r: APIRequestContext, prefix: string, scope: "P" | "PR") {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, scope, "P9zz");
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection({ ...textInput("k", "값"), required: true })],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, code, name: `${code} 이름` };
}

/** A Project of its own Product Type, whose PR Default System is DFLT (so no other test's
 *  Revision registers it), and a PR System TGT; no Revision yet. */
async function setup(r: APIRequestContext) {
  const pt = unique("P9ZZT");
  await execute("INSERT INTO PRODUCT_TYPE (PRODUCT_TYPE_CODE, NAME) VALUES (:c, :n)", {
    c: pt,
    n: `${pt}타입`,
  });
  const dflt = await published(r, "P9ZZD", "PR");
  await admin.put(r, `/admin/systems/${dflt.id}/default-ptypes`, { productTypes: [pt] });
  const tgt = await published(r, "P9ZZG", "PR");
  const code = unique("P9ZZP");
  const { id: projectId } = await pm<{ id: number }>(
    r,
    "/projects",
    projectBody(code, `${code} 칩`, { productType: pt }),
  );
  return { dflt, tgt, code, projectId };
}

const entry = (projectCode: string, systemCode: string, revisionName: string) =>
  `/embed/registration?projectCode=${projectCode}&systemCode=${systemCode}` +
  `&revisionName=${encodeURIComponent(revisionName)}&userId=pm01`;

async function open(page: Page, path: string) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(path);
  return errors;
}

const revisions = (projectId: number) =>
  query<[string]>(
    "SELECT REVISION_NAME FROM R_PROJECT_REVISION WHERE PROJECT_ID = :p ORDER BY 1",
    { p: projectId },
  );

const regs = (projectId: number) =>
  query<[string, string, string]>(
    "SELECT s.SYSTEM_CODE, g.ORIGIN, g.STATUS FROM R_REGISTRATION g" +
      " JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = g.SYSTEM_ID WHERE g.PROJECT_ID = :p ORDER BY 1",
    { p: projectId },
  );

test("S5-E: an added System opens its S5 without the menu, and S12 comes back to it @smoke", async ({
  page,
  request,
}) => {
  const s = await setup(request);
  const { id: rev } = await pm<{ id: number }>(request, `/projects/${s.projectId}/revisions`, {
    name: "EVT1",
  });
  const reg = await pm<{ id: number }>(request, "/registrations", {
    systemId: s.tgt.id,
    projectId: s.projectId,
    revisionId: rev,
  });

  const errors = await open(page, entry(s.code, s.tgt.code, "evt 1"));
  await expect(page).toHaveURL(new RegExp(`/registrations/${reg.id}$`));
  await expect(page.getByRole("heading", { name: s.tgt.name })).toBeVisible();
  await expect(page.getByText("Project Systems")).toHaveCount(0);
  await expect(page.getByRole("link", { name: new RegExp(`${s.code} 칩`) })).toHaveCount(0);

  await page.getByRole("button", { name: "Compare with other Projects" }).click();
  await expect(page).toHaveURL(/\/systems\//);
  await expect(page.getByText("Project Systems")).toHaveCount(0);
  await page.getByText("← Back").click();
  await expect(page).toHaveURL(new RegExp(`/registrations/${reg.id}$`));
  expect(errors).toEqual([]);
});

test("S5-E: a System not added yet is added only by its save", async ({ page, request }) => {
  const s = await setup(request);
  await pm(request, `/projects/${s.projectId}/revisions`, { name: "EVT1" });

  await open(page, entry(s.code, s.tgt.code, "EVT1"));
  await expect(page.getByRole("heading", { name: s.tgt.name })).toBeVisible();
  await expect(page.getByRole("button", { name: "← Choose System" })).toHaveCount(0);
  expect((await regs(s.projectId)).map((r) => r[0])).toEqual([s.dflt.code]);

  await page.getByLabel(/값/).fill("v1");
  await page.getByRole("button", { name: "Save and add" }).click();
  await expect(page).toHaveURL(/\/registrations\/\d+$/);
  await expect(page.getByText("✓ Saved · Registered")).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to Project page" })).toHaveCount(0);
  expect(await regs(s.projectId)).toEqual([
    [s.dflt.code, "DEFAULT_SYS", "INCOMPLETE"],
    [s.tgt.code, "MANUAL", "IN_PROGRESS"],
  ]);
});

test("S5-E: a Revision not added yet is added with its Default System only when saving", async ({
  page,
  request,
}) => {
  const s = await setup(request);

  await open(page, entry(s.code, s.dflt.code, "evt 2"));
  await expect(
    page.getByText(
      "EVT2 doesn't exist in this Project yet. Saving adds the Revision and its Default Systems.",
    ),
  ).toBeVisible();
  expect(await revisions(s.projectId)).toEqual([]);
  expect(await regs(s.projectId)).toEqual([]);

  await page.getByLabel(/값/).fill("v2");
  await page.getByRole("button", { name: "Save and add" }).click();
  await expect(page).toHaveURL(/\/registrations\/\d+$/);
  await expect(page.getByText("✓ Saved · Registered")).toBeVisible();
  expect(await revisions(s.projectId)).toEqual([["EVT2"]]);
  // the target is the Default System the new Revision registered: one Registration, saved
  expect(await regs(s.projectId)).toEqual([[s.dflt.code, "DEFAULT_SYS", "IN_PROGRESS"]]);
});

test("S5-E: S1 and the hub do not open in the popup", async ({ page, request }) => {
  const s = await setup(request);
  await open(page, entry(s.code, s.tgt.code, "EVT9"));
  await expect(page.getByRole("heading", { name: s.tgt.name })).toBeVisible();
  await page.evaluate(() => {
    window.history.pushState(null, "", "/overview");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByText("This page can't be opened in a pop-up")).toBeVisible();
});
