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
import { execute } from "../helpers/db";
import { shell } from "../helpers/shell";

// P9b 통합 테스트: 허브(S3)의 등록 표(System Group → System → 상태)와 추천 System 카드.

const PM = { "X-User-Id": "pm01" };
const ADMIN = { "X-User-Id": "adm01" };

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(shell("pm01", path));
  return page.frameLocator("#app");
}

async function publish(
  r: APIRequestContext,
  prefix: string,
  scope: "P" | "PR",
  group: string,
) {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, scope, group);
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection(textInput("x"))],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, code, name: `${code} 이름` };
}

async function pm<T>(r: APIRequestContext, path: string, data: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()) as T;
}

const register = (
  r: APIRequestContext,
  systemId: number,
  projectId: number,
  revisionId: number | null = null,
) =>
  pm(r, "/registrations", {
    systemId,
    projectId,
    revisionId,
    changes: [],
    itemsAdded: [],
  });

test("registered Systems sit in Group → System tables; recommendations in their own card", async ({
  page,
  request,
}) => {
  // base (P, group A) → succ (PR, group A); loose (P) is 미분류.
  const group = unique("Hub");
  const base = await publish(request, "HUBBASE", "P", group);
  const loose = await publish(request, "HUBLOOSE", "P", group);
  const succ = await publish(request, "HUBSUCC", "PR", group);
  const res = await request.patch(`${API}/admin/systems/${base.id}`, {
    headers: ADMIN,
    data: { description: "기준 정보 연동" },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  await execute(
    "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = NULL WHERE SYSTEM_ID = :id",
    { id: loose.id },
  );
  await admin.put(request, `/admin/systems/${succ.id}/predecessors`, {
    systemIds: [base.id],
  });
  const code = unique("HUBP");
  const prj = await pm<{ id: number }>(request, "/projects", {
    code,
    name: `${code} 칩`,
    source: "LOCAL",
  });
  const evt0 = await pm<{ id: number }>(
    request,
    `/projects/${prj.id}/revisions`,
    { name: "EVT0" },
  );
  const evt1 = await pm<{ id: number }>(
    request,
    `/projects/${prj.id}/revisions`,
    { name: "EVT1" },
  );
  await register(request, loose.id, prj.id);
  await register(request, base.id, prj.id);

  let app = await open(page, `/projects/${prj.id}`);
  const card = (title: string) =>
    app.locator(".ant-card").filter({ hasText: title });

  // Project 공통: Group, then System with its description; 미분류 last
  const common = card("Project 공통 System");
  await expect(common.getByRole("columnheader")).toHaveText([
    "System Group",
    "System",
    "상태",
  ]);
  const rows = common.getByRole("row");
  await expect(rows.nth(1)).toContainText(group);
  await expect(rows.nth(1)).toContainText(base.name);
  await expect(rows.nth(1)).toContainText("기준 정보 연동");
  await expect(rows.nth(1)).toContainText("지원 중");
  await expect(rows.nth(2)).toContainText("미분류");
  await expect(rows.nth(2)).toContainText(loose.name);

  // the successor is only recommended: not in the Revision별 table, in the card for both
  const matrix = card("Revision별 System");
  await expect(matrix.getByText(succ.name)).toHaveCount(0);
  const rec = card("추천 System · 아직 등록되지 않음");
  await expect(
    rec.getByRole("link", { name: `${succ.name} EVT1 등록` }),
  ).toBeVisible();
  await expect(rec.getByText(`${base.name}(선행시스템) 등록됨`)).toBeVisible();
  await rec.getByRole("link", { name: `${succ.name} EVT0 등록` }).click();
  await expect(page).toHaveURL(
    new RegExp(`systems/new\\?revision=${evt0.id}&system=${succ.id}`),
  );

  // registered in EVT0: a row in the Revision별 table, EVT1 a grey + 추가, the card keeps EVT1
  await register(request, succ.id, prj.id, evt0.id);
  app = await open(page, `/projects/${prj.id}`);
  await expect(card("Revision별 System").getByText(succ.name)).toBeVisible();
  await expect(
    card("Revision별 System").getByRole("link", {
      name: `${succ.name} EVT1 + 추가`,
    }),
  ).toHaveAttribute(
    "href",
    `/projects/${prj.id}/systems/new?revision=${evt1.id}&system=${succ.id}`,
  );
  const after = card("추천 System · 아직 등록되지 않음");
  await expect(
    after.getByRole("link", { name: `${succ.name} EVT1 등록` }),
  ).toBeVisible();
  await expect(
    after.getByRole("link", { name: `${succ.name} EVT0 등록` }),
  ).toHaveCount(0);
});
