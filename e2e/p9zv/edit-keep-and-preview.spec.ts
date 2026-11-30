import { expect, test } from "@playwright/test";
import {
  admin,
  commonSection,
  createQuery,
  createSystem,
  textInput,
  unique,
} from "../helpers/api";
import { showMode } from "../helpers/s8";
import { shell } from "../helpers/shell";

// P9zv: S8 keeps each tab's edits across tab changes, marks unsaved tabs, warns only on leaving
// the page; the preview takes Text input without a sample (plan P9zv → 통합 시나리오 1–4).

test("tab edits stay, unsaved tabs are marked, and the preview needs no sample for Text", async ({
  page,
  request,
}) => {
  const { id } = await createSystem(request, unique("ZVSYS"), "PR");
  const queryId = await createQuery(
    request,
    "OPTION",
    "SELECT 'A' VALUE, 'A' LABEL FROM DUAL",
  );
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [
      commonSection(textInput("jira_key", "Jira Key"), {
        inputKey: "pd",
        type: "DROPDOWN",
        label: "Power Domain",
        required: false,
        attrs: [
          { key: "option_source", values: ["QUERY"] },
          { key: "option_query_id", values: [String(queryId)] },
        ],
        options: [],
      }),
    ],
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(shell("adm01", `/admin/systems/${id}`));
  const app = page.frameLocator("#app");
  const tab = (name: RegExp) => app.getByRole("tab", { name });
  const dot = (name: RegExp) =>
    tab(name).getByRole("img", { name: "저장하지 않은 변경" });
  const basic = app.getByRole("tabpanel", { name: /^기본 정보/ });

  // 1. basic info edit survives a trip to the Input definition tab, and its tab is marked
  await basic.getByLabel("설명").fill("고친 설명");
  await expect(dot(/^기본 정보/)).toBeVisible();
  await tab(/^입력 정의/).click();
  await expect(
    app.getByRole("button", { name: "Jira Key", exact: true }),
  ).toBeVisible();
  await expect(app.getByRole("dialog")).toHaveCount(0);
  await tab(/^기본 정보/).click();
  await expect(basic.getByLabel("설명")).toHaveValue("고친 설명");

  // 2. leaving the page asks; 계속 편집 keeps everything
  await app.getByRole("link", { name: "System 목록으로 이동" }).click();
  await app.getByRole("button", { name: "Keep editing" }).click();
  await expect(basic.getByLabel("설명")).toHaveValue("고친 설명");

  // 3. an Input label edit and its selection survive saving basic info
  await tab(/^입력 정의/).click();
  await app.getByRole("button", { name: "Jira Key", exact: true }).click();
  const settings = app.getByRole("region", { name: "설정 영역" });
  await settings.getByLabel("Input 이름").fill("Jira Key edited");
  await expect(dot(/^입력 정의/)).toBeVisible();
  await tab(/^기본 정보/).click();
  await basic
    .getByRole("button", { name: "기본 정보 저장", exact: true })
    .click();
  await expect(
    app.getByText("기본 정보를 저장했습니다. Input Draft는 별도로 저장합니다."),
  ).toBeVisible();
  await expect(dot(/^기본 정보/)).toHaveCount(0);
  await tab(/^입력 정의/).click();
  await expect(settings.getByLabel("Input 이름")).toHaveValue(
    "Jira Key edited",
  );
  await expect(
    app.getByRole("button", { name: "Jira Key edited", pressed: true }),
  ).toBeVisible();
  await expect(dot(/^입력 정의/)).toBeVisible();

  // 4. the preview takes Text without a sample; the query option waits with the reason
  await showMode(app, "미리보기");
  const preview = app.getByRole("region", { name: "미리보기", exact: true });
  await preview.getByLabel(/Jira Key edited/).fill("DV-A");
  await expect(preview.getByLabel(/Jira Key edited/)).toHaveValue("DV-A");
  await expect(preview.getByLabel(/Power Domain/)).toBeDisabled();
  await expect(
    preview.getByText("샘플 Project와 Revision을 고르면 조회합니다"),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
