import { expect, test, type FrameLocator } from "@playwright/test";
import {
  admin,
  commonSection,
  createSystem,
  textInput,
  unique,
} from "../helpers/api";
import { addInput, openArea } from "../helpers/s8";
import { shell } from "../helpers/shell";

// P9zk: the Input settings fold their details into areas with summaries, queries are edited in
// a SQL dialog, and an error link leads to the place to fix it (plan P9zk → 통합 시나리오).
// Since P9zw the options (선택지 설정) are not folded and the card sums them up.

const header = (app: FrameLocator, title: string) =>
  app
    .getByRole("region", { name: "설정 영역" })
    .locator(".ant-collapse-header")
    .filter({ hasText: new RegExp(`^${title}`) });

const options = (app: FrameLocator) =>
  app
    .getByRole("region", { name: "설정 영역" })
    .getByRole("region", { name: "선택지 설정" });

const card = (app: FrameLocator, name: string) =>
  app
    .getByRole("region", { name: "폼 구성 영역" })
    .getByRole("button", { name, exact: true });

async function pick(app: FrameLocator, label: string, option: string) {
  await app.getByLabel(label, { exact: true }).click();
  await app.getByTitle(option, { exact: true }).last().click();
}

async function source(app: FrameLocator, name: string) {
  await options(app).getByText(name, { exact: true }).click();
}

async function save(app: FrameLocator) {
  await app
    .getByRole("button")
    .filter({ hasText: /^Draft 저장$/ })
    .click();
  await expect(app.getByText("저장됨")).toBeVisible();
}

const queryButton = /^조회 쿼리 (작성|편집)$/;

test("ADMIN sets an Input up through folded areas and a SQL dialog, then fixes a refusal from its link", async ({
  page,
  request,
}) => {
  const predCode = unique("ZKPRE");
  const pred = await createSystem(request, predCode, "P");
  await admin.put(request, `/admin/systems/${pred.id}/draft`, {
    sections: [commonSection(textInput("out_path", "출력 경로"))],
  });
  await admin.post(request, `/admin/systems/${pred.id}/draft/publish`, {});
  const { id } = await createSystem(request, unique("ZKSYS"), "PR");
  await admin.put(request, `/admin/systems/${id}/predecessors`, {
    systemIds: [pred.id],
  });
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [commonSection(textInput("spec_path", "Spec Path"))],
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(shell("adm01", `/admin/systems/${id}?tab=inputs`));
  const app = page.frameLocator("#app");

  // A new Dropdown shows its options area; the card sums the direct list up.
  await addInput(app, "Run Env", { type: "Dropdown" });
  await expect(options(app)).toContainText("다음으로, 선택지를 정해 주세요");
  await source(app, "직접 목록 작성");
  for (const [n, value, name] of [
    [1, "linux", "Linux"],
    [2, "windows", "Windows"],
  ] as const) {
    await app.getByRole("button", { name: "선택지 추가" }).click();
    await app.getByLabel(`선택지 ${n} 저장 값`).fill(value);
    await app.getByLabel(`선택지 ${n} 표시 이름`).fill(name);
  }
  await expect(card(app, "Run Env")).toContainText("Linux · Windows");

  // The query is edited and tested in its dialog; the SQL stays while the source goes back and forth.
  await source(app, "쿼리로 가져오기");
  await app.getByRole("button", { name: queryButton }).click();
  const sqlDialog = app.locator(".ant-modal-wrap:visible").last();
  await expect(sqlDialog.getByText("Run Env · 조회 쿼리")).toBeVisible();
  await sqlDialog
    .getByLabel("SQL")
    .fill("SELECT 'linux' VALUE, 'Linux' LABEL FROM DUAL");
  await sqlDialog.getByRole("button", { name: "테스트 실행" }).click();
  await expect(sqlDialog.getByText("1행")).toBeVisible();
  await sqlDialog.getByRole("button", { name: "작성 내용 적용" }).click();
  await expect(sqlDialog).toBeHidden();
  await expect(app.getByRole("button", { name: queryButton })).toBeFocused();
  await source(app, "직접 목록 작성");
  await expect(card(app, "Run Env")).toContainText("Linux · Windows");
  await source(app, "쿼리로 가져오기");
  await expect(
    app.getByText("SELECT 'linux' VALUE, 'Linux' LABEL FROM DUAL"),
  ).toBeVisible();
  await source(app, "직접 목록 작성");

  await openArea(app, "기본값");
  await pick(app, "기본값 출처", "정적 목록");
  await pick(app, "기본값", "Linux");
  await expect(header(app, "기본값")).toContainText("정적 목록 · 1개");

  // A Link drops the default, and the summaries say so.
  await card(app, "Spec Path").click();
  await openArea(app, "선행 연결");
  await app.getByLabel("연결 원본").click();
  await app
    .getByTitle(`${predCode} 이름 · 출력 경로 (out_path)`, { exact: true })
    .click();
  await expect(header(app, "선행 연결")).toContainText(
    `Link · ${predCode} 이름`,
  );
  await expect(header(app, "기본값")).toContainText("Link로 사용 안 함");

  await save(app);
  // P9zx: the review lists what v1 makes (the change summary dialog is gone).
  await app.getByRole("button", { name: "발행 전 검토 →" }).click();
  const review = app.getByRole("dialog", { name: "발행 전 검토" });
  const inputs = review.getByRole("region", { name: /^Input 2개/ });
  await expect(inputs).toContainText("Run Env");
  await expect(inputs).toContainText("Spec Path");
  await review.getByRole("button", { name: "v1 발행하기" }).click();
  await expect(
    app.getByRole("tab", { name: "버전 · 일괄 적용", selected: true }),
  ).toBeVisible();

  // An example placeholder left in a query is saved but refused on publishing; its link opens
  // the query's SQL dialog.
  await app.getByRole("tab", { name: "입력 정의" }).click();
  await app.getByRole("button", { name: "편집 시작" }).click();
  await addInput(app, "Target", { type: "Dropdown" });
  await source(app, "쿼리로 가져오기");
  await expect(options(app)).toContainText("오류 1");
  await save(app);
  // Publishing is refused: the review closes and the errors show under the Draft bar.
  await app.getByRole("button", { name: "발행 전 검토 →" }).click();
  await review.getByRole("button", { name: "v2 발행하기" }).click();
  await expect(app.getByText("발행하지 못했습니다")).toBeVisible();
  const link = app
    .getByRole("button", { name: /^Target · .*예제에서 바꿀 곳/ })
    .first();
  await card(app, "Run Env").click();
  await link.click();
  await expect(card(app, "Target")).toHaveAttribute("aria-pressed", "true");
  const target = app.locator(".ant-modal-wrap:visible").last();
  await expect(target.getByText("Target · 조회 쿼리")).toBeVisible();
  await target.getByLabel("SQL").fill("SELECT 'a' VALUE, 'A' LABEL FROM DUAL");
  await target.getByRole("button", { name: "작성 내용 적용" }).click();
  await expect(options(app)).not.toContainText("오류");
  expect(errors).toEqual([]);
});
