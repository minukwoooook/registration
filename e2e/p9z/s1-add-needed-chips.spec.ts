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
import { execute } from "../helpers/db";
import { shell } from "../helpers/shell";

// P9z 통합 테스트: S1은 미등록 칸 중 추가 필요만 남은 일 카드로 보인다(ADR-0038에서 칩 → 카드).
// 기본 System이라서만 추천되는 칸은 두 보기 어디에도, System 필터에도 없다 (spec.md → Project System 현황 페이지).

const PM = { "X-User-Id": "pm01" };

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(shell("pm01", path));
  return page.frameLocator("#app");
}

async function published(r: APIRequestContext, code: string) {
  const { id } = await createSystem(r, code, "P", "P9z");
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection(textInput("k", "값"))],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, name: `${code} 이름` };
}

async function post<T>(r: APIRequestContext, path: string, data: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()) as T;
}

test("S1 shows a missing predecessor as a 남은 일 card and no Default-System-only one", async ({
  page,
  request,
}) => {
  const def = await published(request, unique("P9ZDEF"));
  const base = await published(request, unique("P9ZBASE"));
  const succ = await published(request, unique("P9ZSUCC"));
  await admin.put(request, `/admin/systems/${succ.id}/predecessors`, {
    systemIds: [base.id],
  });
  // Product Type is an external table: the local stub. The default is set after the Project
  // exists, so it is recommended there, not registered.
  const pt = unique("P9ZPT");
  await execute(
    "INSERT INTO PRODUCT_TYPE (PRODUCT_TYPE_CODE, NAME) VALUES (:c, :n)",
    { c: pt, n: `${pt}타입` },
  );
  const code = unique("P9ZPRJ");
  const name = `${code} 칩`;
  const { id: projectId } = await post<{ id: number }>(
    request,
    "/projects",
    projectBody(code, name, { productType: pt }),
  );
  await post(request, "/registrations", { systemId: succ.id, projectId });
  await execute(
    "INSERT INTO R_PTYPE_DEFAULT_SYS (PRODUCT_TYPE_CODE, SYSTEM_ID, CREATED_BY, UPDATED_BY)" +
      " VALUES (:c, :s, 'adm01', 'adm01')",
    { c: pt, s: def.id },
  );

  // Project 기준: BASE's card, none for DEF
  let app = await open(page, `/overview?q=${code}`);
  const row = app.getByRole("row").filter({ hasText: code });
  await expect(
    row.getByRole("link", { name: `Add ${base.name} Per Project` }),
  ).toHaveAttribute(
    "href",
    `/projects/${projectId}/systems/new?system=${base.id}`,
  );
  await expect(
    row.getByRole("link", { name: new RegExp(def.name) }),
  ).toHaveCount(0);

  // System 기준 보기: BASE has the 선행 누락 card, DEF has no row
  app = await open(page, `/overview?view=system&q=${code}`);
  const card = app.getByRole("link", { name: `Add ${name} Per Project` });
  await expect(card).toContainText(`Required by ${succ.name}`);
  await expect(
    app.getByRole("link", { name: succ.name, exact: true }),
  ).toBeVisible();
  await expect(
    app.getByRole("link", { name: def.name, exact: true }),
  ).toHaveCount(0);

  // System 필터 on DEF: no Project is left
  app = await open(page, `/overview?q=${code}&system=${def.id}`);
  await expect(app.getByText("No Projects match.")).toBeVisible();
  await expect(app.getByRole("row").filter({ hasText: code })).toHaveCount(0);
});
