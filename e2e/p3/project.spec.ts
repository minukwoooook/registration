import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import { API } from "../helpers/api";
import { execute, query } from "../helpers/db";
import { shell } from "../helpers/shell";

// P3 통합 테스트: Project · Revision · 허브.

const PM = { "X-User-Id": "pm01" }; // SoC개발팀
const VERIFY_PM = { "X-User-Id": "pm02" }; // 검증팀

async function newProject(page: Page) {
  await page.goto(shell("pm01", "/projects/new"));
  return page.frameLocator("#app");
}

async function pickErp(app: FrameLocator, q: string, title: string) {
  await app.getByLabel("전사 Project 검색").fill(q);
  await app.getByTitle(title, { exact: true }).click();
}

async function hubIdFromUrl(page: Page) {
  await expect(page.getByTestId("route")).toHaveText(/^\/projects\/\d+/);
  return Number(
    (await page.getByTestId("route").textContent())!.match(
      /\/projects\/(\d+)/,
    )![1],
  );
}

test("an ERP project shows 'differs from ERP' after the ERP changes; only chosen fields resync", async ({
  page,
}) => {
  const app = await newProject(page);
  await pickErp(app, "sensor", "PRJ2 · B-Sensor · PLM-0020 · PPC-0020");
  await app.getByLabel("Project 이름").fill("B센서");
  await app.getByRole("button", { name: "저장" }).click();
  await expect(app.getByText("B센서", { exact: true })).toBeVisible();
  await expect(app.getByText("전사 값과 다름")).toBeVisible(); // the name we changed

  await execute(
    "UPDATE DEV_ERP_PROJECT SET PLM_NAME = 'B-Sensor Line v2', PLM_PROJECT_CODE = 'PPC-0021'" +
      " WHERE PROJECT_CODE = 'PRJ2'",
  );
  await page.reload();
  const again = page.frameLocator("#app");
  await again.getByRole("button", { name: "비교·재동기화" }).click();
  const dialog = again.getByRole("dialog");
  await expect(
    dialog.getByRole("cell", { name: "B-Sensor Line v2" }),
  ).toBeVisible();
  await dialog.getByRole("checkbox", { name: "PLM 이름" }).check();
  await dialog.getByRole("button", { name: "재동기화" }).click();
  await expect(dialog).toBeHidden();

  await expect(again.getByText("B-Sensor Line v2")).toBeVisible(); // resynced
  await expect(again.getByText("PPC-0020")).toBeVisible(); // PLM Project Code kept ours
  await expect(again.getByText("B센서", { exact: true })).toBeVisible(); // name kept ours
  await expect(again.getByText("전사 값과 다름")).toBeVisible();
});

// Company DB: PROJECT_CODE repeats for variants (PLM_CODE is unique). Options keyed by code
// showed other projects than the ones the search returned (ADR-0025).
test("searching a variant of a repeated ERP code shows just that row and fills from it", async ({
  page,
}) => {
  await execute(
    "INSERT INTO DEV_ERP_PROJECT (PROJECT_CODE, PROJECT_NAME, PLM_CODE, PLM_NAME, PRODUCT_TYPE)" +
      " VALUES ('PRJ3', 'Uly', 'PLM-ULY', 'Uly Line', 'LSI')",
  );
  try {
    const app = await newProject(page);
    await app.getByLabel("전사 Project 검색").click();
    await expect(
      app.getByTitle("PRJ3 · C-LSI · PLM-0031 · PPC-0031", { exact: true }),
    ).toBeVisible();
    await app.getByLabel("전사 Project 검색").fill("uly");
    const rows = app.locator(".ant-select-item-option");
    await expect(rows).toHaveText(["PRJ3 · Uly · PLM-ULY"]);
    await rows.first().click();
    await expect(app.getByLabel("Project 이름")).toHaveValue("Uly");
    await expect(app.getByLabel("PLM 이름")).toHaveValue("Uly Line");
  } finally {
    await execute("DELETE FROM DEV_ERP_PROJECT WHERE PLM_CODE = 'PLM-ULY'");
  }
});

test("a LOCAL project cannot take a code in use, and a code change is recorded", async ({
  page,
}) => {
  const app = await newProject(page);
  await app
    .getByRole("button", { name: "전사 목록에 없음 · 직접 입력" })
    .click();
  await app
    .getByLabel("Project Code", { exact: true }) // not "PLM Project Code"
    .fill(`LOCAL-${Date.now() % 100000}`);
  await app.getByLabel("Project 이름").fill("로컬 과제");
  await app.getByRole("button", { name: "저장" }).click();
  await expect(app.getByText("로컬 과제", { exact: true })).toBeVisible();
  const id = await hubIdFromUrl(page);

  await app.getByRole("button", { name: "Project 메뉴" }).click();
  await app.getByRole("menuitem", { name: "코드 변경" }).click();
  const dialog = app.getByRole("dialog");
  await dialog.getByLabel("새 Project Code").fill("PRJ1"); // the seeded A칩 uses it
  await dialog.getByRole("button", { name: "변경" }).click();
  const link = dialog.getByRole("link", { name: "그 Project 열기" });
  await expect(link).toBeVisible();
  const [[a칩]] = await query<[number]>(
    "SELECT PROJECT_ID FROM R_PROJECT WHERE PROJECT_CODE = 'PRJ1'",
  );
  await expect(link).toHaveAttribute("href", `/projects/${a칩}`);

  const newCode = `LOCAL-NEW-${Date.now() % 100000}`;
  await dialog.getByLabel("새 Project Code").fill(newCode);
  await dialog.getByRole("button", { name: "변경" }).click();
  await expect(dialog).toBeHidden();
  await expect(app.getByText(newCode)).toBeVisible();
  const hist = await query<[string]>(
    "SELECT NEW_CODE FROM R_PROJECT_CODE_HIST WHERE PROJECT_ID = :id",
    { id },
  );
  expect(hist.map((r) => r[0])).toEqual([newCode]);
});

test("Revision 'evt 1' is stored as EVT1 and shows its ERP milestones", async ({
  page,
}) => {
  const app = await newProject(page);
  await pickErp(app, "PRJ4", "PRJ4 · D-Chip · PLM-0044 · PPC-0044");
  await app.getByRole("button", { name: "저장" }).click();
  await expect(app.getByText("D-Chip", { exact: true })).toBeVisible();

  await app.getByRole("button", { name: "Revision 추가" }).click();
  const dialog = app.getByRole("dialog");
  await dialog.getByRole("radio", { name: "직접 입력" }).check();
  await dialog.getByLabel("Revision 이름").fill("evt 1");
  await dialog.getByLabel("MTO").fill("2027-02-28");
  await dialog.getByRole("button", { name: "추가" }).click();
  await expect(dialog).toBeHidden();

  const column = app.locator("[data-revision]").filter({ hasText: "EVT1" });
  await expect(column).toContainText("MTO 27-02-28 · ML1 12-01 · ML2 01-15");
});

test("a team's alias is what that team sees, and search finds both names", async ({
  page,
  request,
}) => {
  const code = `ALIAS-${Date.now() % 100000}`;
  const created = await request.post(`${API}/projects`, {
    headers: PM,
    data: { code, name: "Omega Chip", source: "LOCAL" },
  });
  const { id } = await created.json();

  // Related Teams and Team Aliases are mapped by ADMIN; a PM only sees them.
  await page.goto(shell("pm01", `/projects/${id}`));
  let app = page.frameLocator("#app");
  await expect(app.getByText("관련 팀: 없음")).toBeVisible(); // the creator's team is not added
  await expect(app.getByRole("button", { name: "관리" })).toHaveCount(0);

  await page.goto(shell("adm01", `/projects/${id}`));
  app = page.frameLocator("#app");
  await app.getByRole("button", { name: "관리" }).first().click();
  const dialog = app.getByRole("dialog");
  await dialog.getByLabel("다른 팀 과제명 추가").click();
  await app.getByTitle("검증팀", { exact: true }).click();
  await dialog.getByLabel("검증팀 과제명").fill("오메가");
  await dialog.getByRole("button", { name: "저장" }).click();
  await expect(dialog).toBeHidden();
  await expect(app.getByText("Omega Chip", { exact: true })).toBeVisible(); // adm01: common name

  await page.goto(shell("pm02", `/projects/${id}`));
  const verify = page.frameLocator("#app");
  await expect(verify.getByText("오메가", { exact: true })).toBeVisible();
  await expect(verify.getByText("공통명 Omega Chip")).toBeVisible();

  for (const q of ["omega", "오메가"]) {
    const r = await request.get(`${API}/projects?q=${encodeURIComponent(q)}`, {
      headers: VERIFY_PM,
    });
    expect((await r.json()).map((p: { id: number }) => p.id)).toContain(id);
  }
});
