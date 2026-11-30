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
import { execute, query, queryAsOwner } from "../helpers/db";
import { shell } from "../helpers/shell";

// P9a 통합 테스트: System Group 자동완성(S7), 이름 검사, S1·S6 그룹 필터, 담당자 View, DB 제약.

const PM = { "X-User-Id": "pm01" };
const ADMIN = { "X-User-Id": "adm01" };

async function open(
  page: Page,
  path: string,
  user = "pm01",
): Promise<FrameLocator> {
  await page.goto(shell(user, path));
  return page.frameLocator("#app");
}

async function publish(r: APIRequestContext, prefix: string, group: string) {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, "P", group);
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection(textInput("x"))],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, code, name: `${code} 이름` };
}

async function projectWith(
  r: APIRequestContext,
  prefix: string,
  ...systemIds: number[]
) {
  const code = unique(prefix);
  const res = await r.post(`${API}/projects`, {
    headers: PM,
    data: projectBody(code, `${code} 칩`),
  });
  expect(res.ok()).toBeTruthy();
  const { id } = (await res.json()) as { id: number };
  for (const systemId of systemIds) {
    const reg = await r.post(`${API}/registrations`, {
      headers: PM,
      data: {
        systemId,
        projectId: id,
        revisionId: null,
        changes: [],
        itemsAdded: [],
      },
    });
    expect(reg.ok()).toBeTruthy();
  }
  return { id, code, name: `${code} 칩` };
}

test("a new group is offered next time; a case-only variant warns and becomes its own group", async ({
  page,
  request,
}) => {
  const group = unique("Infra");
  const app = await open(page, "/admin/systems", "adm01");

  await app.getByRole("button", { name: "+ 새 System" }).click();
  let d = app.getByRole("dialog");
  await d.getByLabel("System Group").fill(group);
  await expect(d.getByText("새 그룹으로 저장됩니다")).toBeVisible();
  await d.getByLabel("System 이름").fill(unique("Grp A "));
  await d.getByRole("radio", { name: /Project마다 한 번/ }).check();
  await d.getByRole("button", { name: "저장하고 입력 정의로 →" }).click();
  await expect(
    app.getByRole("tab", { name: "입력 정의", selected: true }),
  ).toBeVisible();

  await page.goto(shell("adm01", "/admin/systems"));
  await app.getByRole("button", { name: "+ 새 System" }).click();
  d = app.getByRole("dialog");
  await d.getByLabel("System Group").fill(group.toLowerCase());
  await expect(app.locator(".ant-select-item-option").first()).toHaveText(
    group,
  );
  await expect(
    d.getByText(`대소문자만 다른 기존 그룹 '${group}'이 있습니다`),
  ).toBeVisible();
  await d.getByLabel("System 이름").fill(unique("Grp B "));
  await d.getByRole("radio", { name: /Project마다 한 번/ }).check();
  await d.getByRole("button", { name: "저장하고 입력 정의로 →" }).click();
  await expect(
    app.getByRole("tab", { name: "입력 정의", selected: true }),
  ).toBeVisible();

  const lookups = await admin.get<{ systemGroups: string[] }>(
    request,
    "/lookups",
  );
  expect(lookups.systemGroups).toEqual(
    expect.arrayContaining([group, group.toLowerCase()]),
  );

  for (const bad of ["   ", "a".repeat(101), "__NONE__"]) {
    const r = await request.post(`${API}/admin/systems`, {
      headers: ADMIN,
      data: {
        systemCode: unique("BAD"),
        systemName: "x",
        scope: "P",
        systemGroup: bad,
      },
    });
    expect(r.status(), bad).toBe(400);
    expect((await r.json()).fields[0].field).toBe("systemGroup");
  }
});

test("S1 and S6 narrow rows and counts to the System Group", async ({
  page,
  request,
}) => {
  const group = unique("Grp");
  const grouped = await publish(request, "E2EGA", group);
  const other = await publish(request, "E2EGB", unique("Oth"));
  const loose = await publish(request, "E2EGU", "tmp");
  // A System made before groups existed (ADMIN fills these in the DB).
  await execute(
    "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = NULL WHERE SYSTEM_ID = :id",
    {
      id: loose.id,
    },
  );
  const both = await projectWith(request, "P9A-", grouped.id, other.id);
  const otherOnly = await projectWith(request, "P9A-", other.id);
  const looseOnly = await projectWith(request, "P9A-", loose.id);

  // S1: only the Project with a group System stays, counted by that System alone.
  let app = await open(page, `/overview?q=P9A-&group=${group}&summary=1`);
  // ADR-0038: the range shows on [상세 필터] and under the table, not in an alert bar.
  await expect(
    app.getByRole("button", { name: "More filters (on)" }),
  ).toBeVisible();
  await expect(
    app.getByText(`1 ongoing Project · ${group}`, { exact: true }),
  ).toBeVisible();
  const row = app.getByRole("row", { name: new RegExp(both.code) });
  await expect(row).toBeVisible();
  const stats = app.getByRole("region", { name: "Summary" });
  await expect(stats).toContainText("Project1");
  await expect(stats).toContainText("Registered1");
  await expect(stats).toContainText("Needs input0");
  await expect(
    app.getByRole("row", { name: new RegExp(otherOnly.code) }),
  ).toHaveCount(0);
  await expect(
    app.getByRole("row", { name: new RegExp(looseOnly.code) }),
  ).toHaveCount(0);

  app = await open(page, "/overview?q=P9A-&group=__NONE__");
  await expect(
    app.getByText("1 ongoing Project · Ungrouped", { exact: true }),
  ).toBeVisible();
  await expect(
    app.getByRole("row", { name: new RegExp(looseOnly.code) }),
  ).toBeVisible();
  await expect(
    app.getByRole("row", { name: new RegExp(both.code) }),
  ).toHaveCount(0);

  // S6: the group narrows columns and hides rows without its cells.
  app = await open(page, `/health?group=${group}`);
  const heatRow = app.getByRole("row", { name: new RegExp(both.name) });
  await expect(heatRow.getByLabel(`${grouped.name}: Healthy`)).toBeVisible();
  await expect(heatRow.getByLabel(new RegExp(`^${other.name}:`))).toHaveCount(
    0,
  );
  await expect(
    app.getByRole("row", { name: new RegExp(otherOnly.name) }),
  ).toHaveCount(0);

  // P9zf: a System filter alone also hides rows without its cells.
  app = await open(page, `/health?systemIds=${grouped.id}`);
  await expect(
    app.getByRole("row", { name: new RegExp(both.name) }),
  ).toBeVisible();
  await expect(
    app.getByRole("row", { name: new RegExp(otherOnly.name) }),
  ).toHaveCount(0);
});

test("owners read the group in V_REG_SUMMARY; the DB refuses a group with surrounding spaces", async ({
  request,
}) => {
  const group = unique("Own");
  const s = await publish(request, "E2EGO", group);
  await projectWith(request, "P9A-", s.id);

  const got = await queryAsOwner(
    `SELECT SYSTEM_GROUP FROM R_V_REG_SUMMARY WHERE SYSTEM_CODE = '${s.code}'`,
  );
  expect(got.rows).toEqual([[group]]);

  await expect(
    execute(
      "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = ' x' WHERE SYSTEM_ID = :id",
      { id: s.id },
    ),
  ).rejects.toThrow(/R_CK_SYS_SYSTEM_GROUP/);
  expect(
    await query("SELECT SYSTEM_GROUP FROM R_SYS_SYSTEM WHERE SYSTEM_ID = :id", {
      id: s.id,
    }),
  ).toEqual([[group]]);
});
