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

// P9zzc 통합 테스트: S3 허브의 한 목록 남은 일(3개 넘으면 접기), 두 표를 함께 거르는 [System 찾기],
// 칸의 [수정]·[+ 추가], S5·S4에서 돌아올 때 포커스·매트릭스 스크롤 복원 (screens.md → S3, ADR-0039).

const PM = { "X-User-Id": "pm01" };
const REVISIONS = ["EVT0", "EVT1", "EVT2", "DVT0", "DVT1", "PVT0"];

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(shell("pm01", path));
  return page.frameLocator("#app");
}

async function pm<T>(r: APIRequestContext, path: string, data: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()) as T;
}

/** A published System; `required` gives it one required Input, so a Registration is 입력 필요. */
async function publish(
  r: APIRequestContext,
  prefix: string,
  scope: "P" | "PR",
  required: boolean,
) {
  const code = unique(prefix);
  const { id } = await createSystem(r, code, scope, "P9zzc");
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection({ ...textInput("k", "값"), required })],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, name: `${code} 이름` };
}

const register = (
  r: APIRequestContext,
  systemId: number,
  projectId: number,
  revisionId: number | null = null,
) =>
  pm<{ id: number }>(r, "/registrations", {
    systemId,
    projectId,
    revisionId,
    changes: [],
    itemsAdded: [],
  });

/** A LOCAL Project with six Revisions; NEED (PR, required) in every Revision but the last, DONE
 *  (PR) in EVT0 only, and BUS (P, required): five 입력 필요 lines in all. */
async function wideHub(r: APIRequestContext) {
  const code = unique("P9ZZC");
  const prj = await pm<{ id: number }>(
    r,
    "/projects",
    projectBody(code, `${code} 칩`),
  );
  const revs: number[] = [];
  for (const name of REVISIONS)
    revs.push(
      (await pm<{ id: number }>(r, `/projects/${prj.id}/revisions`, { name }))
        .id,
    );
  const need = await publish(r, "ZZCNEED", "PR", true);
  const done = await publish(r, "ZZCDONE", "PR", false);
  const bus = await publish(r, "ZZCBUS", "P", true);
  for (const rev of revs.slice(0, 4)) await register(r, need.id, prj.id, rev);
  await register(r, done.id, prj.id, revs[0]);
  await register(r, bus.id, prj.id);
  return { prj, revs, need, done, bus };
}

test.use({ viewport: { width: 1100, height: 900 } });

test("the 남은 일 list folds past three lines and one search filters both tables", async ({
  page,
  request,
}) => {
  const { prj, need, bus } = await wideHub(request);
  const app = await open(page, `/projects/${prj.id}`);
  const panel = app.getByRole("region", { name: "To-do" });

  await expect(panel.getByRole("group", { name: "To-do counts" })).toHaveText(
    "Needs input5",
  );
  await expect(panel.getByRole("listitem")).toHaveCount(3);
  await expect(panel.getByText("Showing 3 of 5")).toBeVisible();
  await panel.getByRole("button", { name: "Show all (5)" }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(5);
  await panel.getByRole("button", { name: "Show less" }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(3);

  const counts = app.getByRole("search").getByRole("status");
  await expect(counts).toHaveText("1 per Project · 2 per Revision");
  await app.getByLabel("Find System").fill(need.name.slice(0, 7).toLowerCase());
  await expect(counts).toHaveText("0 per Project · 1 per Revision");
  await expect(
    app.getByText("No per-Project Systems match"),
  ).toBeVisible();
  await expect(app.getByRole("row").filter({ hasText: bus.name })).toHaveCount(
    0,
  );
  await app.getByRole("button", { name: "Clear search" }).click();
  await expect(counts).toHaveText("1 per Project · 2 per Revision");
});

test("back from S5, the pressed [수정] has the focus and the matrix keeps its scroll", async ({
  page,
  request,
}) => {
  const { prj, need } = await wideHub(request);
  const app = await open(page, `/projects/${prj.id}`);
  const scroller = app.getByRole("region", {
    name: "Per-Revision Systems table, scrollable",
  });
  await scroller.evaluate((el) => (el.scrollLeft = 400));
  const left = await scroller.evaluate((el) => el.scrollLeft);
  expect(left).toBeGreaterThan(0); // six Revisions overflow at 1100px

  // the System column stays put while the Revisions scroll under it
  const name = scroller.getByText(need.name, { exact: true });
  const box = await name.boundingBox();
  const frame = await scroller.boundingBox();
  expect(box!.x).toBeGreaterThan(frame!.x);
  expect(box!.x).toBeLessThan(frame!.x + 400);

  await scroller.getByRole("link", { name: `Edit ${need.name} DVT0` }).click();
  await expect(page.getByTestId("route")).toContainText("/registrations/");
  await app.getByRole("link", { name: /Project page$/ }).click();
  await expect(page.getByTestId("route")).toContainText(`/projects/${prj.id}`);

  await expect(
    scroller.getByRole("link", { name: `Edit ${need.name} DVT0` }),
  ).toBeFocused();
  await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBe(left);
});

test("back from adding a cell, the same cell's [수정] has the focus", async ({
  page,
  request,
}) => {
  const { prj, done } = await wideHub(request);
  const app = await open(page, `/projects/${prj.id}`);
  await app.getByRole("link", { name: `Add ${done.name} EVT1` }).click();
  await expect(app.getByRole("heading", { name: done.name })).toBeVisible();
  await app.getByRole("button", { name: "Save and add" }).click();
  await expect(page.getByTestId("route")).toContainText("/registrations/");
  await app.getByRole("link", { name: /Project page$/ }).click();

  await expect(
    app.getByRole("link", { name: `Edit ${done.name} EVT1` }),
  ).toBeFocused();
});
