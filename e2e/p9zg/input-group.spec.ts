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

// P9zg 통합 테스트: Input Group. ADMIN이 S8에서 Input Group을 만들고 폼 편집 영역에서 순서를
// 바꿔 발행하고, 기존 Registration을 일괄 적용하면 PM S5가 같은 구역과 남은 수를 보인다.

const PM = { "X-User-Id": "pm01" };

async function pm<T>(r: APIRequestContext, path: string, data: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()) as T;
}

const required = (
  key: string,
  label: string,
  inputGroup: string | null = null,
) => ({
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

/** The zone names of a screen part, top to bottom. */
const zones = (part: FrameLocator | ReturnType<FrameLocator["locator"]>) =>
  part
    .locator('div[role="group"]:has(> [data-zone-head])')
    .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));

test("Input Groups made in S8 show as zones with remaining counts on S5 after a bulk apply", async ({
  page,
  request,
}) => {
  // v1: one required common Input; a PM fills it, so the Registration is 입력 완료
  const code = unique("E2EIG");
  const { id } = await createSystem(request, code, "P");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [commonSection(required("jira", "Jira Key"))],
  });
  await admin.post(request, `/admin/systems/${id}/draft/publish`, {});
  const prjCode = unique("IGP");
  const prj = await pm<{ id: number }>(
    request,
    "/projects",
    projectBody(prjCode, `${prjCode} 칩`),
  );
  const reg = await pm<{ id: number }>(request, "/registrations", {
    systemId: id,
    projectId: prj.id,
    revisionId: null,
    changes: [{ inputKey: "jira", item: null, values: ["J-1"] }],
    itemsAdded: [],
  });
  // the v2 Draft starts with an Input Group of two required Inputs
  await admin.post(request, `/admin/systems/${id}/draft`);
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [
      commonSection(
        required("jira", "Jira Key"),
        required("reg_path", "Reg Path", "Regression"),
        required("reg_owner", "Reg Owner", "Regression"),
      ),
    ],
  });

  const app = await open(page, `/admin/systems/${id}?tab=inputs`, "adm01");
  const tree = app.getByRole("region", { name: "폼 편집 영역" });
  const preview = app.getByRole("tabpanel", {
    name: "PM 미리보기",
    exact: true,
  });

  // a new Input Group with one Input, and an empty one
  for (const name of ["Environment", "Empty"]) {
    await app.getByRole("button", { name: "+ 추가", exact: true }).click();
    await app.getByRole("button", { name: "Group 추가", exact: true }).click();
    const d = app.getByRole("dialog", { name: "Group 추가" });
    await d.getByLabel("이름").fill(name);
    await d.getByRole("button", { name: "추가" }).click();
    await expect(d).toBeHidden();
  }
  await tree
    .getByRole("group", { name: "Environment", exact: true })
    .getByRole("button", { name: "첫 Input 추가" })
    .click();
  const add = app.getByRole("dialog", { name: "Input 추가" });
  await add.getByLabel("라벨").fill("Env Path");
  await add.getByRole("button", { name: "추가" }).click();
  await expect(add).toBeHidden();
  await expect
    .poll(() => zones(tree))
    .toEqual(["Common", "Regression", "Environment", "Empty"]);

  // The canvas moves both Inputs and Input Groups; PM preview only tries values.
  await tree.getByRole("button", { name: "Reg Owner 더보기" }).click();
  await app.getByRole("menuitem", { name: "위로", exact: true }).click();
  await tree.getByRole("button", { name: "Reg Owner 더보기" }).click();
  await expect(
    app.getByRole("menuitem", { name: "위로", exact: true }),
  ).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  await app.getByRole("tab", { name: "PM 미리보기" }).click();
  await expect
    .poll(() => zones(preview))
    .toEqual(["Common", "Regression", "Environment"]);
  await expect(
    preview.getByRole("button", { name: /위로|아래로/ }),
  ).toHaveCount(0);
  await app.getByRole("tab", { name: "편집", exact: true }).click();
  await tree.getByRole("button", { name: "Environment 더보기" }).click();
  await app.getByRole("menuitem", { name: "위로", exact: true }).click();
  await expect
    .poll(() => zones(tree))
    .toEqual(["Common", "Environment", "Regression", "Empty"]);
  await app.getByRole("tab", { name: "PM 미리보기" }).click();
  await expect
    .poll(() => zones(preview))
    .toEqual(["Common", "Environment", "Regression"]);
  await app.getByRole("tab", { name: "편집", exact: true }).click();

  // publishing asks before the empty Input Group is dropped
  await app.getByRole("button", { name: "버전 발행" }).click();
  await app
    .locator(".ant-modal-confirm")
    .filter({ hasText: "Input이 없는 Input Group은 저장되지 않습니다: Empty" })
    .getByRole("button", { name: "저장" })
    .click();
  await app
    .getByRole("dialog", { name: "v2를 발행했습니다" })
    .getByRole("button", { name: "확인" })
    .click();
  const versions = await admin.get<{ versionId: number; versionNo: number }[]>(
    request,
    `/admin/systems/${id}/versions`,
  );
  const v2 = await admin.get<{
    sections: { inputs: { inputKey: string; inputGroup: string | null }[] }[];
  }>(
    request,
    `/admin/versions/${versions.find((v) => v.versionNo === 2)!.versionId}`,
  );
  expect(v2.sections[0].inputs.map((i) => [i.inputKey, i.inputGroup])).toEqual([
    ["jira", null],
    ["env_path", "Environment"],
    ["reg_owner", "Regression"],
    ["reg_path", "Regression"],
  ]);

  // the existing Registration moves to v2
  await expect(app.getByText("v1 → v2 일괄 적용 미리보기")).toBeVisible();
  await app.getByRole("button", { name: "선택 1건을 v2로 적용" }).click();
  await app.getByRole("button", { name: "적용", exact: true }).click();
  await expect(
    app.getByText("1건을 v2로 적용했습니다 · v1 종료"),
  ).toBeVisible();

  // S5: the same zones; the counts are the last save's
  const s5 = await open(page, `/registrations/${reg.id}`, "pm01");
  const zone = (name: string) => s5.getByRole("group", { name, exact: true });
  await expect(zone("Regression")).toBeVisible();
  expect(await zones(s5)).toEqual(["Common", "Environment", "Regression"]);
  await expect(zone("Common").getByLabel("필수 입력 완료")).toBeVisible();
  await expect(zone("Environment").getByText(/필수 \d+개 남음/)).toHaveCount(0);
  await expect(zone("Environment").getByLabel("필수 입력 완료")).toHaveCount(0);
  await expect(zone("Regression").getByText("필수 2개 남음")).toBeVisible();

  await zone("Regression")
    .getByLabel(/Reg Owner/)
    .fill("kim");
  await zone("Regression")
    .getByLabel(/Reg Path/)
    .fill("/reg");
  await expect(zone("Regression").getByText("필수 2개 남음")).toBeVisible(); // until saved
  await s5.getByRole("button", { name: "저장", exact: true }).click();
  await expect(
    s5.getByText("✓ 저장했습니다 · 입력 완료 상태입니다", { exact: true }),
  ).toBeVisible();
  await expect(zone("Regression").getByLabel("필수 입력 완료")).toBeVisible();
});
