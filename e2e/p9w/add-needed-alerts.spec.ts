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

// P9w 통합 테스트: S1의 추가 필요는 선행 누락도 세어 S3 남은 일과 같고, 알림 배너의 선행 누락 칩은
// 그 System을 고른 S4로 간다 (spec.md → Project System 현황 페이지).

const PM = { "X-User-Id": "pm01" };

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(shell("pm01", path));
  return page.frameLocator("#app");
}

async function published(r: APIRequestContext, code: string) {
  const { id } = await createSystem(r, code, "P", "P9w");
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

test("S1 counts a missing predecessor like S3, and its alert chip opens S4 on it", async ({
  page,
  request,
}) => {
  const base = await published(request, unique("P9WBASE"));
  const succ = await published(request, unique("P9WSUCC"));
  await admin.put(request, `/admin/systems/${succ.id}/predecessors`, {
    systemIds: [base.id],
  });
  const code = unique("P9WPRJ");
  const name = `${code} 칩`;
  const { id: projectId } = await post<{ id: number }>(
    request,
    "/projects",
    projectBody(code, name),
  );
  await post(request, "/registrations", { systemId: succ.id, projectId });

  // S3 남은 일: 추가 필요 1 (BASE, SUCC의 선행 시스템)
  const hub = await open(page, `/projects/${projectId}`);
  await expect(
    hub
      .getByRole("region", { name: "남은 일" })
      .getByRole("group", { name: "남은 일 집계" }),
  ).toContainText("추가 필요1");

  // S1: the same 추가 필요 1 in the row; the banner chip has no count head or symbol
  const app = await open(page, `/overview?q=${code}`);
  const row = app.getByRole("row").filter({ hasText: code });
  await expect(row.getByLabel("추가 필요 1", { exact: true })).toBeVisible();
  const more = app.getByRole("button", { name: /모두 보기/ });
  if (await more.isVisible()) await more.click(); // other stages leave alerts too
  const chip = app.getByRole("link", {
    name: `${name} · ${base.name} · ${succ.name}의 선행 시스템`,
  });
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(page.getByTestId("route")).toContainText(
    `/projects/${projectId}/systems/new?system=${base.id}`,
  );
  await expect(app.getByText(base.name).first()).toBeVisible(); // the input step (as in p7)
});
