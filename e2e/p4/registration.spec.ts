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
  textInput,
  unique,
} from "../helpers/api";
import { query } from "../helpers/db";

// P4 통합 테스트: Registration 생성 · 입력 폼 · 상태 엔진.

const PM = { "X-User-Id": "pm01" };
const CLOCK = `${API.replace(/\/api\/v1$/, "")}/internal/dev/clock`;

const required = (inputKey: string, label: string, extra = {}) => ({
  ...textInput(inputKey, label),
  required: true,
  ...extra,
});

async function pm<T>(
  r: APIRequestContext,
  method: "post" | "patch",
  path: string,
  data: unknown,
): Promise<T> {
  const res = await r[method](`${API}${path}`, { headers: PM, data });
  if (!res.ok())
    throw new Error(`${method} ${path} → ${res.status()} ${await res.text()}`);
  return (await res.json()) as T;
}

async function publishSystem(
  r: APIRequestContext,
  scope: "P" | "PR",
  ...sections: unknown[]
) {
  const code = unique(`E2E${scope}`);
  const { id } = await createSystem(r, code, scope);
  await admin.put(r, `/admin/systems/${id}/draft`, { sections });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, name: `${code} 이름` };
}

async function newProject(
  r: APIRequestContext,
  ...revisions: [string, string | null][]
) {
  const code = unique("P4-");
  const { id } = await pm<{ id: number }>(r, "post", "/projects", {
    code,
    name: code,
    source: "LOCAL",
  });
  const revs: number[] = [];
  for (const [name, mto] of revisions)
    revs.push(
      (
        await pm<{ id: number }>(r, "post", `/projects/${id}/revisions`, {
          name,
          mto,
        })
      ).id,
    );
  return { id, revs };
}

const register = (
  r: APIRequestContext,
  systemId: number,
  projectId: number,
  revisionId: number | null = null,
) =>
  pm<{ id: number }>(r, "post", "/registrations", {
    systemId,
    projectId,
    revisionId,
  });

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(`/dev-shell/?user=pm01&path=${path}`);
  return page.frameLocator("#app");
}

const header = (app: FrameLocator) => app.getByTestId("reg-header");

async function regIdFromRoute(page: Page) {
  await expect(page.getByTestId("route")).toHaveText(/^\/registrations\/\d+/);
  return Number(
    (await page.getByTestId("route").textContent())!.match(/(\d+)/)![1],
  );
}

test.afterEach(async ({ request }) => {
  await request.post(CLOCK, { data: { date: null } });
});

test("hub + 추가 → S4 → save: two required fields missing is 입력 필요 2, filled is 지원 중", async ({
  page,
  request,
}) => {
  const sys = await publishSystem(
    request,
    "PR",
    commonSection(required("a", "A 값"), required("b", "B 값")),
  );
  const prj = await newProject(request, ["EVT1", null], ["EVT2", null]);
  await register(request, sys.id, prj.id, prj.revs[0]); // gives the System a matrix row

  const app = await open(page, `/projects/${prj.id}`);
  await app.getByRole("link", { name: `${sys.name} EVT2 + 추가` }).click();
  await expect(app.getByRole("heading", { name: sys.name })).toBeVisible();
  await expect(app.getByText(/\/ EVT2$/)).toBeVisible();
  await app.getByRole("button", { name: "저장하고 등록" }).click();

  const regId = await regIdFromRoute(page);
  await expect(app.getByText("입력 필요 2", { exact: true })).toBeVisible();
  await app.getByLabel(/A 값/).fill("x");
  await app.getByLabel(/B 값/).fill("y");
  await app
    .getByRole("button")
    .filter({ hasText: /^저장$/ })
    .click();
  await expect(header(app).getByText("지원 중")).toBeVisible();

  const hist = await query<[string, string, string, string]>(
    "SELECT EVENT_TYPE, FROM_VALUE, TO_VALUE, REASON FROM REG_EVENT_HIST" +
      " WHERE REG_ID = :id AND EVENT_TYPE = 'STATUS' ORDER BY HIST_ID",
    { id: regId },
  );
  expect(hist.at(-1)).toEqual([
    "STATUS",
    "INCOMPLETE",
    "IN_PROGRESS",
    "INPUT_CHANGE",
  ]);
});

test("a System whose required fields all have defaults is 지원 중 as soon as it is added", async ({
  page,
  request,
}) => {
  const sys = await publishSystem(
    request,
    "P",
    commonSection(
      required("owner", "담당", {
        attrs: [
          { key: "default_source", values: ["STATIC"] },
          { key: "default_value", values: ["pm01"] },
        ],
      }),
    ),
  );
  const prj = await newProject(request);

  const app = await open(page, `/projects/${prj.id}`);
  await app.getByRole("link", { name: "+ System 추가" }).first().click();
  await app.getByLabel("System 이름 검색").fill(sys.name);
  await app.getByRole("radio", { name: `${sys.name} 선택` }).check();
  await app
    .getByRole("region", { name: "등록 계획" })
    .getByRole("button", { name: "다음" })
    .click();
  await expect(app.getByText("기본값")).toBeVisible();
  await app.getByRole("button", { name: "저장하고 등록" }).click();

  await regIdFromRoute(page);
  await expect(header(app).getByText("지원 중")).toBeVisible();
  await expect(app.getByLabel(/담당/)).toHaveValue("pm01");
});

test("MIN_ITEMS=1 with no Item is 입력 필요 1; a removed Item added back gets its values back", async ({
  page,
  request,
}) => {
  const types = await admin.get<{ typeCode: string }[]>(
    request,
    "/admin/subcat-types",
  );
  if (!types.some((t) => t.typeCode === "E2E_UD"))
    await admin.post(request, "/admin/subcat-types", {
      typeCode: "E2E_UD",
      typeName: "E2E User Defined",
      needRevision: false,
    });
  const sys = await publishSystem(request, "P", {
    sectionKey: "mods",
    name: "모듈별",
    subcatType: "E2E_UD",
    minItems: 1,
    inputs: [required("spec", "Spec")],
  });
  const prj = await newProject(request);
  const reg = await register(request, sys.id, prj.id);

  const app = await open(page, `/registrations/${reg.id}`);
  const saveButton = app.getByRole("button").filter({ hasText: /^저장$/ });
  await expect(
    app.getByText("입력 필요 1", { exact: true }).first(),
  ).toBeVisible();
  await expect(app.getByText("Item이 1개 이상 필요합니다")).toBeVisible();

  await app.getByLabel("모듈별 Item 이름").fill("CPU");
  await app.getByRole("button", { name: "Item 추가" }).click();
  await app.getByText("CPU", { exact: true }).click(); // open the card
  await app.getByLabel(/Spec/).fill("/cpu");
  await saveButton.click();
  await expect(header(app).getByText("지원 중")).toBeVisible();

  await app.getByRole("button", { name: "CPU 삭제", exact: true }).click();
  await saveButton.click();
  await expect(app.getByText("Item이 1개 이상 필요합니다")).toBeVisible();
  await expect(header(app).getByText("입력 필요 1")).toBeVisible();

  await app.getByLabel("모듈별 Item 이름").fill("CPU");
  await app.getByRole("button", { name: "Item 추가" }).click();
  await saveButton.click();
  await expect(header(app).getByText("지원 중")).toBeVisible();
  await app.getByText("CPU", { exact: true }).click();
  await expect(app.getByLabel(/Spec/)).toHaveValue("/cpu");
});

test("past the MTO the default end has passed (완료 · 미완료 종료); fixing the MTO recomputes PR and P", async ({
  page,
  request,
}) => {
  await request.post(CLOCK, { data: { date: "2026-10-02" } });
  const section = commonSection(required("a", "A 값"));
  const pr = await publishSystem(request, "PR", section);
  const p = await publishSystem(request, "P", section);
  const prj = await newProject(request, ["EVT1", "2026-10-01"]);
  const prReg = await register(request, pr.id, prj.id, prj.revs[0]);
  await register(request, p.id, prj.id);

  let app = await open(page, `/registrations/${prReg.id}`);
  await expect(header(app).getByText("완료", { exact: true })).toBeVisible();
  await expect(header(app).getByText("미완료 종료")).toBeVisible();
  await expect(app.getByText("비우면 MTO 2026-10-01")).toBeVisible();

  app = await open(page, `/projects/${prj.id}`);
  await expect(app.getByText("미완료 종료")).toHaveCount(2); // PR cell and P chip
  await app.getByRole("button", { name: "EVT1 메뉴" }).click();
  await app.getByText("MTO 수정").click();
  const dialog = app.getByRole("dialog");
  await dialog.getByLabel("MTO", { exact: true }).fill("2026-12-31");
  await dialog.getByRole("button", { name: "저장" }).click();
  await expect(dialog).toBeHidden();
  await expect(app.getByText("미완료 종료")).toHaveCount(0);
  await expect(app.locator('[data-status="INCOMPLETE"]')).toHaveCount(2); // PR cell and P chip
});

test("two sessions saving different cells of one Registration keep both values", async ({
  browser,
  request,
}) => {
  const sys = await publishSystem(
    request,
    "P",
    commonSection(textInput("a", "A 값"), textInput("b", "B 값")),
  );
  const prj = await newProject(request);
  const reg = await register(request, sys.id, prj.id);

  const [one, two] = await Promise.all([browser.newPage(), browser.newPage()]);
  const [app1, app2] = await Promise.all([
    open(one, `/registrations/${reg.id}`),
    open(two, `/registrations/${reg.id}`),
  ]);
  await app1.getByLabel(/A 값/).fill("from one");
  await app2.getByLabel(/B 값/).fill("from two");
  await app1
    .getByRole("button")
    .filter({ hasText: /^저장$/ })
    .click();
  await expect(
    app1.getByRole("button").filter({ hasText: /^저장$/ }),
  ).toBeDisabled();
  await app2
    .getByRole("button")
    .filter({ hasText: /^저장$/ })
    .click();
  await expect(app2.getByLabel(/A 값/)).toHaveValue("from one"); // reloaded after the save
  await expect(app2.getByLabel(/B 값/)).toHaveValue("from two");

  const rows = await query<[string, string]>(
    "SELECT I.INPUT_KEY, V.VALUE_TEXT FROM REG_VALUE V JOIN SYS_INPUT I ON I.INPUT_ID = V.INPUT_ID" +
      " WHERE V.REG_ID = :id ORDER BY I.INPUT_KEY",
    { id: reg.id },
  );
  expect(rows).toEqual([
    ["a", "from one"],
    ["b", "from two"],
  ]);
  await Promise.all([one.close(), two.close()]);
});

test("a regex mismatch and a value over 4000 bytes are refused with a reason per cell", async ({
  page,
  request,
}) => {
  const sys = await publishSystem(
    request,
    "P",
    commonSection(
      {
        ...textInput("key", "Jira Key"),
        attrs: [{ key: "regex", values: ["^[A-Z]+-\\d+$"] }],
      },
      textInput("memo", "메모"),
    ),
  );
  const prj = await newProject(request);
  const reg = await register(request, sys.id, prj.id);

  const app = await open(page, `/registrations/${reg.id}`);
  await app.getByLabel(/Jira Key/).fill("bad key");
  await app.getByLabel(/메모/).fill("가".repeat(1400)); // 4200 bytes in UTF-8
  const refused = page.waitForResponse((r) =>
    r.url().endsWith(`/registrations/${reg.id}/values`),
  );
  await app
    .getByRole("button")
    .filter({ hasText: /^저장$/ })
    .click();
  expect((await refused).status()).toBe(400);
  await expect(app.getByText("형식이 맞지 않습니다")).toBeVisible();
  await expect(app.getByText("4000바이트를 넘습니다")).toBeVisible();

  const rows = await query("SELECT 1 FROM REG_VALUE WHERE REG_ID = :id", {
    id: reg.id,
  });
  expect(rows).toEqual([]); // nothing was saved
});
