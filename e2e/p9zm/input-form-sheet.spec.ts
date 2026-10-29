import {
  expect,
  test,
  type APIRequestContext,
  type FrameLocator,
  type Locator,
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
import { shell } from "../helpers/shell";

// P9zm 통합 테스트: 입력 폼 시트. S5와 S8 폼 편집 영역·PM 미리보기가 가운데 790px 이하
// 시트에 Input을 1열로 쌓고 구역을 가로선으로 나눈다. 좁은 화면에서는 시트가 전체 폭이다.

const PM = { "X-User-Id": "pm01" };

async function pm<T>(r: APIRequestContext, path: string, data: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()) as T;
}

const required = (key: string, label: string, inputGroup: string | null) => ({
  ...textInput(key, label),
  required: true,
  inputGroup,
});

async function open(
  page: Page,
  path: string,
  user: string,
): Promise<FrameLocator> {
  await page.goto(shell(user, path));
  return page.frameLocator("#app");
}

/** The sheet's width and how far its centre is from its container's centre. */
const sheetBox = (sheet: Locator) =>
  sheet.evaluate((el) => {
    const s = el.getBoundingClientRect();
    const p = el.parentElement!;
    const cs = getComputedStyle(p);
    const inner =
      p.getBoundingClientRect().width -
      parseFloat(cs.paddingLeft) -
      parseFloat(cs.paddingRight);
    const pr = p.getBoundingClientRect();
    return {
      width: Math.round(s.width),
      inner: Math.round(inner),
      offCentre: Math.abs(s.x + s.width / 2 - (pr.x + pr.width / 2)),
    };
  });

const noPageOverflow = (app: FrameLocator) =>
  app.locator("html").evaluate((node) => node.scrollWidth <= innerWidth);

test("S5 and S8 draw the input form as one centred sheet with one column", async ({
  page,
  request,
}) => {
  // 1. two Input Groups and an Item zone, published and registered
  const { id } = await createSystem(request, unique("E2ESHEET"), "P");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [
      commonSection(
        required("jira", "Jira Key", null),
        required("env_path", "Env Path", "Environment"),
        required("env_os", "Env OS", "Environment"),
        required("reg_path", "Reg Path", "Regression"),
      ),
      {
        sectionKey: "mods",
        name: "모듈별",
        subcatType: "USER_DEFINED",
        minItems: 0,
        inputs: [required("note", "모듈 메모", null)],
      },
    ],
  });
  await admin.post(request, `/admin/systems/${id}/draft/publish`, {});
  const code = unique("SHEETP");
  const prj = await pm<{ id: number }>(
    request,
    "/projects",
    projectBody(code, `${code} 시트`),
  );
  const reg = await pm<{ id: number }>(request, "/registrations", {
    systemId: id,
    projectId: prj.id,
    revisionId: null,
    changes: [],
    itemsAdded: [{ sectionKey: "mods", name: "Core" }],
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // 2. S5: a centred sheet of at most 790px, one column per zone, lines between zones
  await page.setViewportSize({ width: 1440, height: 1000 });
  let app = await open(page, `/registrations/${reg.id}`, "pm01");
  let sheet = app.locator(".reg-form-sheet");
  await expect(app.getByLabel(/Env OS/)).toBeVisible();
  const s5 = await sheetBox(sheet);
  expect(s5.width).toBeLessThanOrEqual(790);
  expect(s5.offCentre).toBeLessThan(2);
  const env = sheet.getByRole("group", { name: "Environment", exact: true });
  const xs = await env
    .locator("[data-input]")
    .evaluateAll((els) =>
      els.map((e) => Math.round(e.getBoundingClientRect().x)),
    );
  expect(xs).toHaveLength(2);
  expect(new Set(xs).size).toBe(1);
  expect(
    await sheet
      .locator(".reg-zones > *")
      .evaluateAll((els) => els.map((e) => getComputedStyle(e).borderTopWidth)),
  ).toEqual(["0px", "1px", "1px", "1px"]);
  // the header: name and Project on their own lines, the actions on the right
  const lineTops = await app
    .locator(".reg-page-identity > *")
    .evaluateAll((els) =>
      els.map((e) => Math.round(e.getBoundingClientRect().top)),
    );
  expect(lineTops).toHaveLength(2);
  expect(lineTops[1]).toBeGreaterThan(lineTops[0]);
  const title = await app.locator(".reg-page-title").boundingBox();
  const actions = await app.locator(".reg-page-actions").boundingBox();
  expect(actions!.x).toBeGreaterThan(title!.x + title!.width);
  // the support period lines up with the sheet; the history is wider than the sheet
  const lefts = await app
    .locator(".reg-task > *")
    .evaluateAll((els) =>
      els.map((e) => Math.round(e.getBoundingClientRect().x)),
    );
  expect(new Set(lefts).size).toBe(1);
  await app.getByRole("button", { name: "변경 이력" }).click();
  const history = app.locator(".ant-table").first();
  await expect(history).toBeVisible();
  expect((await history.boundingBox())!.width).toBeGreaterThan(s5.width);
  await app.getByRole("button", { name: "입력으로 돌아가기" }).click();
  await expect(app.getByLabel(/Env OS/)).toBeVisible();

  // 3. 첫 빈 칸으로 이동 and ?focus= land on a cell in the sheet
  await app.getByLabel(/Jira Key/).fill("J-1");
  await app.getByRole("button", { name: "저장", exact: true }).click();
  await app.getByRole("button", { name: "첫 빈 칸으로 이동" }).click();
  await expect(
    sheet.locator('[data-input][data-focused="true"]'),
  ).toContainText("Env Path");
  app = await open(
    page,
    `/registrations/${reg.id}?focus=note&item=Core`,
    "pm01",
  );
  sheet = app.locator(".reg-form-sheet");
  const core = sheet.locator("[data-item]").filter({ hasText: "Core" });
  await expect(core.getByRole("button", { expanded: true })).toBeVisible();
  await expect(core.locator('[data-input][data-focused="true"]')).toContainText(
    "모듈 메모",
  );

  // 4. S8: the edit area and the PM preview use the same sheet
  app = await open(page, `/admin/systems/${id}?tab=inputs`, "adm01");
  const canvas = app.getByRole("region", { name: "폼 편집 영역" });
  const canvasSheet = canvas.locator(".reg-form-sheet");
  await expect(
    canvasSheet.getByRole("group", { name: "Regression", exact: true }),
  ).toBeVisible();
  expect((await sheetBox(canvasSheet)).width).toBeLessThanOrEqual(790);
  await expect(
    canvasSheet.getByRole("navigation", { name: "Group 바로가기" }),
  ).toHaveCount(0);
  await app.getByRole("tab", { name: "PM 미리보기" }).click();
  const preview = app
    .getByRole("tabpanel", { name: "PM 미리보기", exact: true })
    .locator(".reg-form-sheet");
  await expect(preview.getByLabel(/Env OS/)).toBeVisible();
  expect((await sheetBox(preview)).width).toBeLessThanOrEqual(790);

  // 5. 820px: the sheets take the full width and nothing scrolls sideways
  await page.setViewportSize({ width: 820, height: 1000 });
  await expect
    .poll(async () => (await sheetBox(preview)).width)
    .toBe((await sheetBox(preview)).inner);
  expect(await noPageOverflow(app)).toBe(true);
  app = await open(page, `/registrations/${reg.id}`, "pm01");
  sheet = app.locator(".reg-form-sheet");
  await expect(app.getByLabel(/Env OS/)).toBeVisible();
  const narrow = await sheetBox(sheet);
  expect(narrow.width).toBe(narrow.inner);
  expect(await noPageOverflow(app)).toBe(true);
  expect(errors).toEqual([]);
});
