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

// P9v 통합 테스트: S4 모달에서 해제한 선행은 후행이 등록되면 허브 "추가 필요"에 다시 나온다
// (spec.md → 추천 3번). Project 공통 줄에는 대상을 쓰지 않는다.

const PM = { "X-User-Id": "pm01" };

async function open(page: Page, path: string): Promise<FrameLocator> {
  await page.goto(shell("pm01", path));
  return page.frameLocator("#app");
}

async function published(r: APIRequestContext, code: string) {
  const { id } = await createSystem(r, code, "P", "P9v");
  await admin.put(r, `/admin/systems/${id}/draft`, {
    sections: [commonSection(textInput("k", "값"))],
  });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, name: `${code} 이름` };
}

test("an unchecked P predecessor comes back in the hub's 추가 필요 and 추가하기 opens S4 on it", async ({
  page,
  request,
}) => {
  const base = await published(request, unique("P9VBASE"));
  const succ = await published(request, unique("P9VSUCC"));
  await admin.put(request, `/admin/systems/${succ.id}/predecessors`, {
    systemIds: [base.id],
  });
  const code = unique("P9VPRJ");
  const res = await request.post(`${API}/projects`, {
    headers: PM,
    data: projectBody(code, `${code} 칩`),
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const { id: projectId } = (await res.json()) as { id: number };

  // S4: pick the successor, leave its predecessor out in the dialog, save
  const app = await open(page, `/projects/${projectId}/systems/new`);
  await app.getByRole("radio", { name: `${succ.name} 선택` }).click();
  await app
    .getByRole("region", { name: "선택한 System" })
    .getByRole("button", { name: "정보 입력으로 →" })
    .click();
  const dialog = app.getByRole("dialog", {
    name: "함께 추가할 System을 선택하세요",
  });
  await dialog
    .getByRole("checkbox", { name: new RegExp(`^${base.name}`) })
    .click();
  await dialog.getByRole("button", { name: "정보 입력으로 →" }).click();
  await app.getByRole("button", { name: "저장하고 등록" }).click();
  await expect(page.getByTestId("route")).toContainText("/registrations/");

  // the hub asks for it again: `BASE  SUCC의 선행 시스템`, no "Project 공통"
  const hub = await open(page, `/projects/${projectId}`);
  const work = hub.getByRole("region", { name: "남은 일" });
  await work.getByRole("button", { name: /^추가 필요/ }).click(); // folded at start (P9t)
  const line = work
    .locator(".reg-work-row")
    .filter({ hasText: `${succ.name}의 선행 시스템` });
  await expect(line).toContainText(base.name);
  await expect(line).not.toContainText("Project 공통");
  await line.getByRole("link", { name: `${base.name} 추가하기` }).click();
  await expect(page.getByTestId("route")).toContainText(
    `/projects/${projectId}/systems/new?system=${base.id}`,
  );
});
