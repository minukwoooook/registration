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
import { shell } from "../helpers/shell";

// P9d 통합 테스트: S1 요약 패널 · 탭, S6 요약 칸 필터 · 상세 패널 · 범례.

const PM = { "X-User-Id": "pm01" };

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(shell("pm01", path));
  return page.frameLocator("#app");
}

async function publish(
  r: APIRequestContext,
  prefix: string,
  required: boolean,
) {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, "P", unique("Grp"));
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection({ ...textInput("x"), required })],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, name: `${code} 이름` };
}

async function projectWith(
  r: APIRequestContext,
  code: string,
  systemId: number,
) {
  const res = await r.post(`${API}/projects`, {
    headers: PM,
    data: projectBody(code, `${code} 칩`),
  });
  expect(res.ok()).toBeTruthy();
  const { id } = (await res.json()) as { id: number };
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
  return { id, name: `${code} 칩` };
}

test("S1: the folded summary adds up the shown rows; tabs work", async ({
  page,
  request,
}) => {
  const req = await publish(request, "D9REQ", true);
  const opt = await publish(request, "D9OPT", false);
  const prefix = unique("D9P");
  await projectWith(request, `${prefix}A`, req.id); // 입력 필요
  await projectWith(request, `${prefix}B`, opt.id); // 등록 완료

  const app = await open(page, `/overview?q=${prefix}`);
  // folded until opened (ADR-0038)
  await expect(app.getByRole("region", { name: "Summary" })).toHaveCount(0);
  await app.getByRole("button", { name: "Summary" }).click();
  const stats = app.getByRole("region", { name: "Summary" });
  await expect(stats).toContainText("Project2");
  await expect(stats).toContainText("Registered1");
  await expect(stats).toContainText("Needs input1");
  await expect(app.getByText("2 ongoing Projects")).toBeVisible();

  await app.getByRole("tab", { name: "By System" }).click();
  await expect(app.getByRole("tab", { name: "By System" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(stats).toContainText(/^System\d+/);

  await app.getByRole("tab", { name: "By Project" }).click();
  await expect(app.getByText(`${prefix}A 칩`, { exact: true })).toBeVisible();
});

test("S6: a summary cell filters by its state; a cell opens the detail panel", async ({
  page,
  request,
}) => {
  const req = await publish(request, "D9HREQ", true);
  const opt = await publish(request, "D9HOPT", false);
  const prefix = unique("D9H");
  const a = await projectWith(request, `${prefix}A`, req.id);
  await projectWith(request, `${prefix}B`, opt.id);

  const app = await open(page, `/health?systemIds=${req.id},${opt.id}`);
  const legend = app.getByRole("list", { name: "Legend" });
  await expect(legend).toContainText("Support ended");
  await expect(legend).toContainText("Not added");

  const need = app
    .getByRole("region", { name: "Count by status" })
    .getByRole("button", { name: /Needs input/ });
  await need.click();
  await expect(need).toHaveAttribute("aria-pressed", "true");
  const cell = app
    .getByRole("row", { name: new RegExp(a.name) })
    .getByLabel(`${req.name}: Needs input`);
  await expect(cell).toBeVisible();
  await expect(cell).toContainText("Needs input");

  await cell.click();
  const drawer = app.getByRole("dialog");
  await expect(drawer.getByText("SYSTEM HEALTH")).toBeVisible();
  await expect(drawer.getByText(req.name)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();

  await need.click();
  await expect(need).toHaveAttribute("aria-pressed", "false");
});
