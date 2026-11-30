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

// P9w 통합 테스트: S1의 추가 필요는 선행 누락도 세어 S3 남은 일과 같고, 선행 누락 카드는
// 그 System을 고른 S4로 간다 (spec.md → Project System 현황 페이지; 알림 배너는 ADR-0038에서 행의 남은 일로).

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

test("S1 counts a missing predecessor like S3, and its 남은 일 card opens S4 on it", async ({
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
      .getByRole("region", { name: "To-do" })
      .getByRole("group", { name: "To-do counts" }),
  ).toContainText("Needs adding1");

  // S1: the same 추가 필요 1 in the summary and as a card in the row
  const app = await open(page, `/overview?q=${code}&summary=1`);
  await expect(app.getByRole("region", { name: "Summary" })).toContainText(
    "Needs adding1",
  );
  const row = app.getByRole("row").filter({ hasText: code });
  const chip = row.getByRole("link", {
    name: `Add ${base.name} Per Project`,
  });
  await expect(chip).toContainText(`Required by ${succ.name}`);
  await chip.click();
  await expect(page.getByTestId("route")).toContainText(
    `/projects/${projectId}/systems/new?system=${base.id}`,
  );
  await expect(app.getByText(base.name).first()).toBeVisible(); // the input step (as in p7)
});
