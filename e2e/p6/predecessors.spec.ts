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
  unique,
} from "../helpers/api";
import { query } from "../helpers/db";
import { shell } from "../helpers/shell";

// P6 통합 테스트: Z (P) → A (PR) → B (PR) 체인, 순차 등록, Link 전파, 비활성, Prefill, 삭제 확인.

const PM = { "X-User-Id": "pm01" };

async function call<T>(
  r: APIRequestContext,
  method: "post" | "patch" | "put" | "delete",
  path: string,
  data?: unknown,
  headers = PM,
): Promise<{ status: number; body: T }> {
  const res = await r[method](`${API}${path}`, { headers, data });
  const text = await res.text();
  return {
    status: res.status(),
    body: (text ? JSON.parse(text) : undefined) as T,
  };
}

async function ok<T>(
  r: APIRequestContext,
  method: "post" | "patch" | "put",
  path: string,
  data?: unknown,
) {
  const res = await call<T>(r, method, path, data);
  if (res.status >= 300) throw new Error(`${method} ${path} → ${res.status}`);
  return res.body;
}

const input = (
  inputKey: string,
  label: string,
  reuse?: unknown,
  required = true,
) => ({
  inputKey,
  type: "TEXT",
  label,
  required,
  attrs: [],
  options: [],
  ...(reuse ? { reuse } : {}),
});
const link = (systemCode: string, inputKey: string, mode = "LINK") => ({
  mode,
  systemCode,
  inputKey,
});

type Sys = { id: number; code: string; name: string };

async function system(
  r: APIRequestContext,
  prefix: string,
  scope: "P" | "PR",
  preds: Sys[],
  ...inputs: unknown[]
): Promise<Sys> {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, scope);
  if (preds.length)
    await admin.put(r, `/admin/systems/${id}/predecessors`, {
      systemIds: preds.map((p) => p.id),
    });
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection(...inputs)],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, code, name: `${code} 이름` };
}

/** Z (P) → A (PR) → B (PR): A links and prefills Z's path, B links A's. */
async function chain(r: APIRequestContext) {
  const z = await system(r, "E2EZ", "P", [], input("z_path", "Z 경로"));
  const a = await system(
    r,
    "E2EA",
    "PR",
    [z],
    input("a_path", "A 경로", link(z.code, "z_path")),
    input("a_note", "A 메모", link(z.code, "z_path", "PREFILL"), false),
  );
  const b = await system(
    r,
    "E2EB",
    "PR",
    [a],
    input("b_path", "B 경로", link(a.code, "a_path")),
  );
  const code = unique("P6-");
  const prj = await ok<{ id: number }>(
    r,
    "post",
    "/projects",
    projectBody(code, code),
  );
  const evt1 = await ok<{ id: number }>(
    r,
    "post",
    `/projects/${prj.id}/revisions`,
    {
      name: "EVT1",
    },
  );
  const evt2 = await ok<{ id: number }>(
    r,
    "post",
    `/projects/${prj.id}/revisions`,
    {
      name: "EVT2",
    },
  );
  return { z, a, b, pid: prj.id, evt1: evt1.id, evt2: evt2.id };
}

const register = (
  r: APIRequestContext,
  s: Sys,
  pid: number,
  rev: number | null,
  changes = [],
) =>
  ok<{ id: number }>(r, "post", "/registrations", {
    systemId: s.id,
    projectId: pid,
    revisionId: rev,
    changes,
  });

async function open(
  page: Page,
  path: string,
  user = "pm01",
): Promise<FrameLocator> {
  await page.goto(shell(user, path));
  return page.frameLocator("#app");
}

async function cell(regId: number, key: string) {
  return query<[string, string]>(
    "SELECT v.VALUE_TEXT, v.VALUE_SOURCE FROM R_REG_VALUE v JOIN R_SYS_INPUT i" +
      " ON i.INPUT_ID = v.INPUT_ID WHERE v.REG_ID = :r AND i.INPUT_KEY = :k",
    { r: regId, k: key },
  );
}

async function status(regId: number) {
  const rows = await query<[string]>(
    "SELECT STATUS FROM R_REGISTRATION WHERE REG_ID = :r",
    {
      r: regId,
    },
  );
  return rows[0][0];
}

test("cycles and PR → P predecessors are refused", async ({
  page,
  request,
}) => {
  const c = await chain(request);
  const put = (succ: Sys, ...preds: Sys[]) =>
    call(
      request,
      "put",
      `/admin/systems/${succ.id}/predecessors`,
      { systemIds: preds.map((p) => p.id) },
      { "X-User-Id": "adm01" },
    );
  expect((await put(c.z, c.b)).status).toBe(409); // PR → P
  expect((await put(c.a, c.z, c.b)).status).toBe(409); // A → B → A

  const app = await open(page, `/admin/systems/${c.a.id}?tab=deps`, "adm01");
  const preds = app.getByRole("region", { name: "선행 System" });
  await expect(preds.getByText(`${c.z.name} · P`)).toBeVisible();
  // search first: the dropdown is a virtual list, and in a full run other stages' Systems
  // push B out of the rendered rows
  await preds.getByLabel("선행 추가").fill(c.b.name);
  await app.getByTitle(c.b.name).click();
  await preds.getByRole("button", { name: "추가" }).click();
  await expect(preds.getByText("순환 관계가 생깁니다")).toBeVisible();
  await expect(
    app
      .getByRole("region", { name: "Input 연결" })
      .getByText(`${c.z.code}.z_path`)
      .first(),
  ).toBeVisible();
});

test("adding B registers Z and A first, resumes after a reload, and B shows the Link", async ({
  page,
  request,
}) => {
  const c = await chain(request);
  const app = await open(
    page,
    `/projects/${c.pid}/systems/new?revision=${c.evt1}`,
  );
  await app.getByRole("radio", { name: `Select ${c.b.name}` }).check();
  const plan = app.getByRole("region", { name: `Settings for adding ${c.b.name}` });
  await plan.getByRole("button", { name: "Enter details →" }).click();
  const dialog = app.getByRole("dialog", {
    name: "Choose Systems to add too",
  });
  await expect(
    dialog.getByRole("checkbox", { name: new RegExp(c.z.name) }),
  ).toBeChecked();
  await expect(
    dialog.getByRole("checkbox", { name: new RegExp(c.a.name) }),
  ).toBeChecked();
  await dialog.getByRole("button", { name: "Enter details →" }).click();

  await expect(app.getByRole("heading", { name: c.z.name })).toBeVisible();
  await app.getByLabel(/Z 경로/).fill("/z/one");
  await app.getByRole("button", { name: "Save and next" }).click();
  await expect(app.getByRole("heading", { name: c.a.name })).toBeVisible();

  await page.reload(); // the plan and the step live in the URL
  const again = page.frameLocator("#app");
  await expect(again.getByRole("heading", { name: c.a.name })).toBeVisible();
  await expect(again.getByLabel(/A 경로/)).toHaveValue("/z/one"); // Link, before saving
  await again.getByRole("button", { name: "Enter later" }).click();

  await expect(again.getByRole("heading", { name: c.b.name })).toBeVisible();
  await expect(
    again.getByText(`Linked from ${c.a.name} · read-only`),
  ).toBeVisible();
  await expect(again.getByLabel(/B 경로/)).toHaveValue("/z/one");
  await again.getByRole("button", { name: "Save and add" }).click();
  await expect(again.getByTestId("reg-header")).toBeVisible();
  await expect(
    again
      .getByTestId("reg-header")
      .getByRole("link", { name: new RegExp(c.a.name) }),
  ).toBeVisible();

  const origins = await query<[string, string]>(
    "SELECT s.SYSTEM_CODE, g.ORIGIN FROM R_REGISTRATION g JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = g.SYSTEM_ID" +
      " WHERE g.PROJECT_ID = :p ORDER BY g.REG_ID",
    { p: c.pid },
  );
  expect(origins).toEqual([
    [c.z.code, "PREDECESSOR"],
    [c.a.code, "PREDECESSOR"],
    [c.b.code, "MANUAL"],
  ]);
});

test("a Z change reaches A and B in every Revision; deactivating A breaks B until reactivated @smoke", async ({
  page,
  request,
}) => {
  const c = await chain(request);
  const z = await register(request, c.z, c.pid, null, [
    { inputKey: "z_path", item: null, values: ["/z/1"] },
  ] as never);
  const regs = [];
  for (const rev of [c.evt1, c.evt2]) {
    regs.push({
      a: await register(request, c.a, c.pid, rev),
      b: await register(request, c.b, c.pid, rev),
    });
  }
  // A Prefill the PM edited stays, whatever Z does later.
  await ok(request, "patch", `/registrations/${regs[0].a.id}/values`, {
    changes: [{ inputKey: "a_note", item: null, values: ["mine"] }],
  });

  const saved = await ok<{ linkedUpdated: number }>(
    request,
    "patch",
    `/registrations/${z.id}/values`,
    {
      changes: [{ inputKey: "z_path", item: null, values: ["/z/2"] }],
    },
  );
  expect(saved.linkedUpdated).toBe(4);
  for (const { a, b } of regs) {
    expect(await cell(a.id, "a_path")).toEqual([["/z/2", "LINK"]]);
    expect(await cell(b.id, "b_path")).toEqual([["/z/2", "LINK"]]);
  }
  expect(await cell(regs[0].a.id, "a_note")).toEqual([["mine", "USER"]]);
  expect(await cell(regs[1].a.id, "a_note")).toEqual([["/z/1", "PREFILL"]]);
  const hist = await query<[string, string]>(
    "SELECT h.NEW_VALUE, h.VALUE_SOURCE FROM R_REG_VALUE_HIST h WHERE h.REG_ID = :r ORDER BY h.HIST_ID",
    { r: regs[1].b.id },
  );
  expect(hist.at(-1)).toEqual(["/z/2", "LINK"]);

  const b = regs[0].b.id;
  expect(await status(b)).toBe("IN_PROGRESS");
  const app = await open(page, `/registrations/${regs[0].a.id}`);
  await app.getByRole("button", { name: "More actions" }).click();
  await app.getByText("Deactivate", { exact: true }).click();
  await app.getByRole("button", { name: "Deactivate" }).click();
  await expect.poll(() => status(b)).toBe("INCOMPLETE");

  const bApp = await open(page, `/registrations/${b}`);
  await expect(
    bApp.getByText("Predecessor deactivated · Link broken"),
  ).toBeVisible();
  await expect(bApp.getByLabel(/B 경로/)).toHaveValue("/z/2"); // the copy is kept
  await ok(request, "post", `/registrations/${regs[0].a.id}/reactivate`);
  expect(await status(b)).toBe("IN_PROGRESS");
});

test("deleting A first lists the B that Links to it", async ({
  page,
  request,
}) => {
  const c = await chain(request);
  const a = await register(request, c.a, c.pid, c.evt1);
  await register(request, c.b, c.pid, c.evt1);
  const app = await open(page, `/registrations/${a.id}`);
  await app.getByRole("button", { name: "More actions" }).click();
  await app.getByText("Delete", { exact: true }).click();
  await expect(
    app.getByText(
      new RegExp(
        `1 successor that links to ${c.a.name} will lose the link: ${c.b.name} \\(.* / EVT1\\)`,
      ),
    ),
  ).toBeVisible();
});

test("a blocked Link opens S4 for an unregistered predecessor, then the predecessor's field", async ({
  page,
  request,
}) => {
  const c = await chain(request);
  const a = await register(request, c.a, c.pid, c.evt1);
  let app = await open(page, `/registrations/${a.id}`);
  await expect(
    app.getByRole("link", { name: `Add ${c.z.name} →` }),
  ).toHaveAttribute(
    "href",
    `/projects/${c.pid}/systems/new?revision=${c.evt1}&system=${c.z.id}`,
  );

  const z = await register(request, c.z, c.pid, null); // registered, z_path still empty
  app = await open(page, `/registrations/${a.id}`);
  await expect(app.getByText("1 needed")).toBeVisible();
  await app.getByRole("link", { name: `Enter in ${c.z.name} →` }).click();
  await expect(page.getByTestId("route")).toContainText(
    `/registrations/${z.id}?focus=z_path`,
  );
  const field = app.locator("[data-focused]");
  await expect(field.getByLabel(/Z 경로/)).toBeVisible();
  await field.getByLabel(/Z 경로/).fill("/z/9");
  await app.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => cell(a.id, "a_path")).toEqual([["/z/9", "LINK"]]);
});
