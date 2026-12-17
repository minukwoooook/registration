import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import { API, projectBody } from "../helpers/api";
import { execute, query } from "../helpers/db";
import { shell } from "../helpers/shell";

// P3 통합 테스트: Project · Revision · 허브. P9m: 입력 이름·순서, 전사 값 잠금, PLM 기준 표시.

const PM = { "X-User-Id": "pm01" };
const VERIFY_PM = { "X-User-Id": "pm02" };

async function newProject(page: Page) {
  await page.goto(shell("pm01", "/projects/new"));
  return page.frameLocator("#app");
}

async function pickErp(app: FrameLocator, q: string, title: string) {
  await app.getByLabel("Search PLM Projects").fill(q);
  await app.getByTitle(title, { exact: true }).click();
}

// "Project Code" is also part of "PLM Project Code".
const codeBox = (app: FrameLocator) =>
  app.getByLabel("Project Code", { exact: true });

async function hubIdFromUrl(page: Page) {
  await expect(page.getByTestId("route")).toHaveText(/^\/projects\/\d+/);
  return Number(
    (await page.getByTestId("route").textContent())!.match(
      /\/projects\/(\d+)/,
    )![1],
  );
}

test("an ERP project locks its PLM values, keeps our NickName, and resyncs only chosen fields @smoke", async ({
  page,
}) => {
  const app = await newProject(page);
  await pickErp(app, "sensor", "B-Sensor Line · PLM-0020 · B-Sensor");
  for (const l of ["PLM Project Name", "PLM Project Code"])
    await expect(app.getByLabel(l, { exact: true })).toBeDisabled();
  await expect(app.getByLabel("PLM Project Code")).toHaveValue("PLM-0020");
  await app.getByLabel("Project NickName").fill("B센서");
  // The seeded B-Sensor row has no PRA date: the PM must pick one (P9n).
  await expect(app.getByLabel("PRA Date")).toHaveValue("");
  await expect(app.getByRole("button", { name: "Save" })).toBeDisabled();
  await app.getByLabel("PRA Date").fill("2027-04-30");
  await app.getByRole("button", { name: "Save" }).click();
  // The Project Code is the title; the PLM name is in the details (ADR-0048).
  await expect(app.getByRole("heading", { name: "PRJ2" })).toBeVisible();
  await expect(app.getByText("B-Sensor Line", { exact: true })).toBeVisible();
  await expect(app.getByText("B센서", { exact: true })).toBeVisible();
  await expect(app.getByText("2027-04-30")).toBeVisible();
  await expect(app.getByText(/^Differs from PLM/)).toBeHidden(); // the NickName is ours

  await execute(
    "UPDATE DEV_ERP_PROJECT SET PLM_NAME = 'B-Sensor Line v2', PRA_DATE = DATE '2027-05-31'" +
      " WHERE PLM_CODE = 'PLM-0020'",
  );
  await page.reload();
  const again = page.frameLocator("#app");
  await again.getByRole("button", { name: "Compare & resync" }).click();
  const dialog = again.getByRole("dialog");
  await expect(
    dialog.getByRole("cell", { name: "B-Sensor Line v2" }),
  ).toBeVisible();
  await dialog.getByRole("checkbox", { name: "PLM Project Name" }).check();
  await dialog.getByRole("button", { name: "Update from PLM" }).click();
  await expect(dialog).toBeHidden();

  await expect(
    again.getByText("B-Sensor Line v2", { exact: true }),
  ).toBeVisible(); // resynced
  await expect(again.getByText("2027-04-30")).toBeVisible(); // PRA Date kept ours
  await expect(again.getByText("B센서", { exact: true })).toBeVisible();
  await expect(again.getByText("Differs from PLM: 1")).toBeVisible();
});

// Company DB: PROJECT_CODE repeats for variants (PLM_CODE is unique). Options keyed by code
// showed other projects than the ones the search returned (ADR-0025). A variant registers as its
// own Project under its own code (ADR-0027).
test("a variant of a repeated ERP code is found, filled from its row, and registered under its own code", async ({
  page,
}) => {
  await execute(
    "INSERT INTO DEV_ERP_PROJECT (PROJECT_CODE, PROJECT_NAME, PLM_CODE, PLM_NAME," +
      " PRA_DATE) VALUES ('PRJ3', 'Uly', 'PLM-ULY', 'Uly Line', DATE '2027-06-30')",
  );
  try {
    const app = await newProject(page);
    await app.getByLabel("Search PLM Projects").click();
    await expect(
      app.getByTitle("C-LSI Family · PLM-0031 · C-LSI", {
        exact: true,
      }),
    ).toBeVisible();
    await app.getByLabel("Search PLM Projects").fill("uly");
    const rows = app.locator(".ant-select-item-option");
    await expect(rows).toHaveText(["Uly Line · PLM-ULY · Uly"]);
    await rows.first().click();
    await expect(app.getByLabel("Project NickName")).toHaveValue("Uly");
    await expect(app.getByLabel("PLM Project Name")).toHaveValue("Uly Line");
    await expect(app.getByLabel("PRA Date")).toHaveValue("2027-06-30"); // from the ERP row
    // The row has no Product Type, so the PM picks it; saving waits for it.
    const productType = app.getByLabel("Product Type");
    await expect(productType).toBeEnabled();
    await expect(app.getByRole("button", { name: "Save" })).toBeDisabled();
    await productType.click();
    await app.getByTitle("SoC", { exact: true }).click();
    await codeBox(app).fill("PRJ3-U");
    await app.getByRole("button", { name: "Save" }).click();
    await expect(app.getByRole("heading", { name: "PRJ3-U" })).toBeVisible();
    await expect(app.getByText("Uly Line", { exact: true })).toBeVisible();
  } finally {
    await execute("DELETE FROM DEV_ERP_PROJECT WHERE PLM_CODE = 'PLM-ULY'");
  }
});

test("a LOCAL project needs all six fields, cannot take a code + NickName in use, and a code change is recorded", async ({
  page,
}) => {
  const n = Date.now() % 100000;
  const app = await newProject(page);
  await app.getByRole("button", { name: "Enter manually" }).click();
  await app.getByLabel("Product Type").click();
  await app.getByTitle("SoC", { exact: true }).click();
  await app.getByLabel("PLM Project Name").fill("로컬 라인");
  await app.getByLabel("PLM Project Code", { exact: true }).fill(`PLM-L${n}`);
  await app.getByLabel("Project NickName").fill("로컬 과제");
  await codeBox(app).fill(`LOCAL-${n}`);
  await expect(app.getByRole("button", { name: "Save" })).toBeDisabled();
  await app.getByLabel("PRA Date").fill("2027-12-31");
  await app.getByRole("button", { name: "Save" }).click();
  await expect(app.getByRole("heading", { name: `LOCAL-${n}` })).toBeVisible();
  await expect(app.getByText("로컬 과제", { exact: true })).toBeVisible();
  const id = await hubIdFromUrl(page);

  // Products may share a Project Code; the code + NickName pair is unique (ADR-0044).
  await app.getByRole("button", { name: "Edit" }).click();
  const dialog = app.getByRole("dialog");
  await dialog.getByLabel("Project Code", { exact: true }).fill("PRJ1"); // the seeded A칩's pair
  await dialog.getByLabel("Project NickName").fill("a-chip");
  await dialog.getByRole("button", { name: "Save" }).click();
  const link = dialog.getByRole("link", { name: "Open that Project" });
  await expect(link).toBeVisible();
  await expect(
    dialog.getByText(
      "Another Project already uses this Project Code and NickName",
    ),
  ).toBeVisible();
  const [[a칩]] = await query<[number]>(
    "SELECT PROJECT_ID FROM R_PROJECT WHERE PROJECT_CODE = 'PRJ1' AND PROJECT_NAME = 'A-Chip'",
  );
  await expect(link).toHaveAttribute("href", `/projects/${a칩}`);

  // The same code with its own NickName is saved.
  await dialog.getByLabel("Project NickName").fill("로컬 과제");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(app.getByRole("heading", { name: "PRJ1" })).toBeVisible();

  const newCode = `LOCAL-NEW-${n}`;
  await app.getByRole("button", { name: "Edit" }).click();
  await dialog.getByLabel("Project Code", { exact: true }).fill(newCode);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(app.getByRole("heading", { name: newCode })).toBeVisible();
  const hist = await query<[string]>(
    "SELECT NEW_CODE FROM R_PROJECT_CODE_HIST WHERE PROJECT_ID = :id ORDER BY HIST_ID",
    { id },
  );
  expect(hist.map((r) => r[0])).toEqual(["PRJ1", newCode]);
  const [[source]] = await query<[string]>(
    "SELECT SOURCE FROM R_PROJECT WHERE PROJECT_ID = :id",
    { id },
  );
  expect(source).toBe("LOCAL");
});

// One ERP row may back several Projects with their own code or NickName (ADR-0048).
test("an ERP row already registered lists its Projects, keeps the form across a visit, and registers again", async ({
  page,
  request,
}) => {
  const app = await newProject(page);
  // The seed registered PRJ1 (A-Chip) from the PLM-0012 row.
  await pickErp(app, "PLM-0012", "A-Chip Platform · PLM-0012 · A-Chip");
  const [[a칩]] = await query<[number]>(
    "SELECT PROJECT_ID FROM R_PROJECT WHERE PLM_CODE = 'PLM-0012'",
  );
  await expect(
    app.getByText("This PLM Project is already used by 1 Project"),
  ).toBeVisible();
  await expect(app.getByText("PLM-0012 · PRJ1 · A-Chip")).toBeVisible();
  await app.getByLabel("Project NickName").fill("A-Chip Lite");
  await codeBox(app).fill("PRJ1-L");

  // Look at the existing one and come back: what was typed is still there.
  await app.getByRole("link", { name: "Open" }).click();
  await expect(page.getByTestId("route")).toHaveText(`/projects/${a칩}`);
  await expect(app.getByRole("heading", { name: "PRJ1" })).toBeVisible();
  await page.goBack();
  await expect(app.getByLabel("Project NickName")).toHaveValue("A-Chip Lite");
  await expect(codeBox(app)).toHaveValue("PRJ1-L");
  await expect(app.getByLabel("PLM Project Code")).toHaveValue("PLM-0012");

  await app.getByRole("button", { name: "Save" }).click();
  await expect(app.getByRole("heading", { name: "PRJ1-L" })).toBeVisible();
  const id = await hubIdFromUrl(page);
  try {
    const rows = await query<[number]>(
      "SELECT PROJECT_ID FROM R_PROJECT WHERE PLM_CODE = 'PLM-0012' ORDER BY PROJECT_ID",
    );
    expect(rows.map((r) => r[0])).toEqual([a칩, id]);
  } finally {
    // Other scenarios expect PLM-0012 on the seeded A칩 alone.
    const gone = await request.delete(`${API}/projects/${id}`, { headers: PM });
    expect(gone.ok()).toBeTruthy();
  }
});

test("Revision 'evt 1' is stored as EVT1 and shows its ERP milestones, with no MTO", async ({
  page,
}) => {
  const app = await newProject(page);
  await pickErp(app, "PLM-0044", "D-Chip Platform · PLM-0044 · D-Chip");
  await expect(app.getByLabel("PRA Date")).toHaveValue("2027-03-31"); // the ERP row's
  await app.getByRole("button", { name: "Save" }).click();
  await expect(app.getByRole("heading", { name: "PRJ4" })).toBeVisible();

  await app.getByRole("button", { name: "+ Add Revision" }).click();
  const dialog = app.getByRole("dialog");
  // the name field is always open below the list (949b1bc): typing is stored upper case
  await dialog.getByLabel("Not listed? Type it").fill("evt 1");
  await expect(dialog.getByLabel("MTO")).toHaveCount(0); // the PRA Date is per Project
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog).toBeHidden();

  const column = app.locator("[data-revision]").filter({ hasText: "EVT1" });
  await expect(column).toContainText("ML1 12-01 · ML2 01-15");
  await expect(column).not.toContainText("MTO");
});

test("a team's alias is what that team sees under the PLM name, and search finds both names", async ({
  page,
  request,
}) => {
  const code = `ALIAS-${Date.now() % 100000}`;
  const created = await request.post(`${API}/projects`, {
    headers: PM,
    data: projectBody(code, "Omega Chip"),
  });
  const { id } = await created.json();

  // Related Teams and Team Aliases are mapped by ADMIN in 기준 정보; the hub does not show them.
  await page.goto(shell("pm01", `/projects/${id}`));
  const app = page.frameLocator("#app");
  await expect(
    app.getByText(/관련 팀|팀별 과제명|Related teams?|Team aliases?/i),
  ).toHaveCount(0);
  await expect(app.getByRole("button", { name: /관리|Manage/ })).toHaveCount(0);

  const mapped = await request.put(`${API}/projects/${id}/aliases`, {
    headers: { "X-User-Id": "adm01" },
    data: { aliases: [{ teamCode: "VERIFY", alias: "오메가" }] },
  });
  expect(mapped.ok()).toBeTruthy();
  await page.goto(shell("pm01", `/projects/${id}`));
  // The hub shows the code, the NickName and the PLM name to everyone.
  await expect(app.getByRole("heading", { name: code })).toBeVisible();
  await expect(app.getByText("Omega Chip PLM", { exact: true })).toBeVisible();
  await expect(app.getByText("Omega Chip", { exact: true })).toBeVisible();

  // S1: the code, and under it what the viewer's team calls the Project.
  await page.goto(shell("pm02", `/overview?q=${code}`));
  const row = page
    .frameLocator("#app")
    .getByRole("row")
    .filter({
      has: page.frameLocator("#app").getByRole("link", { name: code }),
    });
  await expect(row.getByText("오메가", { exact: true })).toBeVisible();

  for (const q of ["omega", "오메가"]) {
    const r = await request.get(`${API}/projects?q=${encodeURIComponent(q)}`, {
      headers: VERIFY_PM,
    });
    expect((await r.json()).map((p: { id: number }) => p.id)).toContain(id);
  }
});
