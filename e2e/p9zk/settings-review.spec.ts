import { expect, test, type FrameLocator } from "@playwright/test";
import {
  admin,
  commonSection,
  createSystem,
  textInput,
  unique,
} from "../helpers/api";
import { openArea } from "../helpers/s8";
import { shell } from "../helpers/shell";

// P9zk: the Input settings fold into areas with summaries, queries are edited in a SQL dialog,
// and an error link leads to the place to fix it (plan P9zk → 통합 시나리오).

const header = (app: FrameLocator, title: string) =>
  app
    .getByRole("region", { name: "설정 영역" })
    .locator(".ant-collapse-header")
    .filter({ hasText: new RegExp(`^${title}`) });

async function pick(app: FrameLocator, label: string, option: string) {
  await app.getByLabel(label, { exact: true }).click();
  await app.getByTitle(option, { exact: true }).last().click();
}

async function addDropdown(app: FrameLocator, label: string) {
  await app.getByRole("button", { name: "+ 추가", exact: true }).click();
  await app.getByRole("button", { name: "Input 추가", exact: true }).click();
  const d = app.getByRole("dialog", { name: "Input 추가" });
  await d.getByLabel("라벨").fill(label);
  await d.getByLabel("타입").click();
  await app.getByTitle("Dropdown", { exact: true }).click();
  await d.getByRole("button", { name: "추가" }).click();
  await expect(d).toBeHidden();
}

async function save(app: FrameLocator) {
  await app
    .getByRole("button")
    .filter({ hasText: /^저장$/ })
    .click();
  await expect(app.getByText("저장됨")).toBeVisible();
}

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

  // A new Dropdown opens its value rules; the static list is summed up in the header.
  await addDropdown(app, "Run Env");
  await expect(header(app, "값 규칙")).toHaveAttribute("aria-expanded", "true");
  await pick(app, "옵션 출처", "정적 목록");
  for (const [value, name] of [
    ["linux", "Linux"],
    ["windows", "Windows"],
  ]) {
    await app.getByRole("button", { name: "옵션 추가" }).click();
    await app.getByLabel("옵션 값").last().fill(value);
    await app.getByLabel("옵션 이름").last().fill(name);
  }
  await expect(header(app, "값 규칙")).toContainText("정적 목록 · 2개");

  // The query is edited and tested in its dialog; the SQL stays while the source goes back and forth.
  await pick(app, "옵션 출처", "쿼리");
  await app.getByRole("button", { name: "SQL 편집 · 테스트" }).click();
  const sqlDialog = app.locator(".ant-modal-wrap:visible").last();
  await expect(sqlDialog.getByText("Run Env · 옵션 쿼리")).toBeVisible();
  await sqlDialog
    .getByLabel("SQL")
    .fill("SELECT 'linux' VALUE, 'Linux' LABEL FROM DUAL");
  await sqlDialog.getByRole("button", { name: "테스트 실행" }).click();
  await expect(sqlDialog.getByText("1행")).toBeVisible();
  // The corner X is also named 닫기; press the footer button.
  await sqlDialog
    .locator(".ant-modal-footer")
    .getByRole("button", { name: "닫기" })
    .click();
  await expect(sqlDialog).toBeHidden();
  await expect(
    app.getByRole("button", { name: "SQL 편집 · 테스트" }),
  ).toBeFocused();
  await pick(app, "옵션 출처", "정적 목록");
  await expect(header(app, "값 규칙")).toContainText("정적 목록 · 2개");
  await pick(app, "옵션 출처", "쿼리");
  await expect(
    app.getByText("SELECT 'linux' VALUE, 'Linux' LABEL FROM DUAL"),
  ).toBeVisible();
  await pick(app, "옵션 출처", "정적 목록");

  await openArea(app, "기본값");
  await pick(app, "기본값 출처", "고정 값");
  await app.getByLabel("기본값", { exact: true }).fill("linux");
  await expect(header(app, "기본값")).toContainText("고정 값 · 1개");

  // A Link drops the default, and the summaries say so.
  await app
    .getByRole("region", { name: "폼 편집 영역" })
    .getByRole("button", { name: "Spec Path", exact: true })
    .click();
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
  await app.getByRole("button", { name: "변경 요약" }).click();
  const changes = app.getByRole("dialog");
  await expect(changes.getByText(/common › run_env/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(changes).toBeHidden();
  await app.getByRole("button", { name: "버전 발행" }).click();
  await app
    .getByRole("dialog", { name: "v1를 발행했습니다" })
    .getByRole("button", { name: "확인" })
    .click();
  await expect(
    app.getByRole("tab", { name: "버전 · 일괄 적용", selected: true }),
  ).toBeVisible();

  // An example placeholder left in a query is saved but refused on publishing; its link opens
  // the query's SQL dialog.
  await app.getByRole("tab", { name: "입력 정의" }).click();
  await app.getByRole("button", { name: "편집 시작" }).click();
  await addDropdown(app, "Target");
  await pick(app, "옵션 출처", "쿼리");
  await expect(header(app, "값 규칙")).toContainText("오류 1");
  await save(app);
  await app.getByRole("button", { name: "버전 발행" }).click();
  const link = app
    .getByRole("button", { name: /^common › target: 예제에서 바꿀 곳/ })
    .first();
  await app
    .getByRole("region", { name: "폼 편집 영역" })
    .getByRole("button", { name: "Run Env", exact: true })
    .click();
  await link.click();
  await expect(
    app
      .getByRole("region", { name: "폼 편집 영역" })
      .getByRole("button", { name: "Target", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const target = app.locator(".ant-modal-wrap:visible").last();
  await expect(target.getByText("Target · 옵션 쿼리")).toBeVisible();
  await target.getByLabel("SQL").fill("SELECT 'a' VALUE, 'A' LABEL FROM DUAL");
  await target
    .locator(".ant-modal-footer")
    .getByRole("button", { name: "닫기" })
    .click();
  await expect(header(app, "값 규칙")).not.toContainText("오류");
  expect(errors).toEqual([]);
});
