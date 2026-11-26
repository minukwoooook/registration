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
  createQuery,
  createSystem,
  projectBody,
  textInput,
  unique,
} from "../helpers/api";
import { execute, query } from "../helpers/db";
import { shell } from "../helpers/shell";

// P5 통합 테스트: 런타임 쿼리 · Action · Block 후보 · 값 불러오기 · 이력 · 삭제.

const PM = { "X-User-Id": "pm01" };

async function pm<T>(
  r: APIRequestContext,
  method: "post" | "patch",
  path: string,
  data: unknown,
): Promise<T> {
  const res = await r[method](`${API}${path}`, { headers: PM, data });
  if (!res.ok())
    throw new Error(`${method} ${path} → ${res.status()} ${await res.text()}`);
  return (await res.json()) as T;
}

async function publishSystem(r: APIRequestContext, ...sections: unknown[]) {
  const code = unique("E2E5");
  const { id } = await createSystem(r, code, "PR");
  await admin.put(r, `/admin/systems/${id}/draft`, { sections });
  await admin.post(r, `/admin/systems/${id}/draft/publish`, {});
  return { id, name: `${code} 이름` };
}

/** A Project with Revision EVT1 and these Blocks in the local Block list stub. */
async function newProject(r: APIRequestContext, blocks: string[] = []) {
  const code = unique("P5-");
  const { id } = await pm<{ id: number }>(
    r,
    "post",
    "/projects",
    projectBody(code, code),
  );
  const rev = await pm<{ id: number }>(r, "post", `/projects/${id}/revisions`, {
    name: "EVT1",
  });
  for (const b of blocks)
    await execute(
      "INSERT INTO DEV_BLOCK (PROJECT_CODE, REVISION, BLOCK_NAME) VALUES (:c, 'EVT1', :b)",
      { c: code, b },
    );
  return { id, code, rev: rev.id };
}

const register = (
  r: APIRequestContext,
  systemId: number,
  prj: { id: number; rev: number },
) =>
  pm<{ id: number }>(r, "post", "/registrations", {
    systemId,
    projectId: prj.id,
    revisionId: prj.rev,
  });

const save = (r: APIRequestContext, regId: number, body: unknown) =>
  pm(r, "patch", `/registrations/${regId}/values`, body);

async function open(
  page: Page,
  path: string,
  user = "pm01",
): Promise<FrameLocator> {
  await page.goto(shell(user, path));
  return page.frameLocator("#app");
}

const saveButton = (app: FrameLocator) =>
  app.getByRole("button").filter({ hasText: /^저장$/ });

async function values(regId: number, key: string) {
  return query<[string | null, string, string]>(
    "SELECT it.ITEM_NAME, v.VALUE_TEXT, v.VALUE_SOURCE FROM R_REG_VALUE v" +
      " JOIN R_SYS_INPUT i ON i.INPUT_ID = v.INPUT_ID" +
      " LEFT JOIN R_REG_ITEM it ON it.ITEM_ID = v.ITEM_ID" +
      " WHERE v.REG_ID = :r AND i.INPUT_KEY = :k ORDER BY it.ITEM_NAME NULLS FIRST, v.VALUE_SEQ",
    { r: regId, k: key },
  );
}

const blockSection = (...inputs: unknown[]) => ({
  sectionKey: "block",
  name: "Block별 설정",
  subcatType: "BLOCK",
  minItems: 1,
  inputs,
});

test("a query Button lists with the unsaved Jira Key, and waits while it is empty", async ({
  page,
  request,
}) => {
  const mods = await createQuery(
    request,
    "OPTION",
    "SELECT :in_jira_key || '-mod' || LEVEL VALUE, :in_jira_key || ' 모듈 ' || LEVEL LABEL" +
      " FROM DUAL CONNECT BY LEVEL <= 2",
  );
  const sys = await publishSystem(
    request,
    commonSection(textInput("jira_key", "Jira Key"), {
      inputKey: "mods",
      type: "BUTTON",
      label: "담당 모듈",
      required: false,
      attrs: [
        { key: "option_source", values: ["QUERY"] },
        { key: "option_query_id", values: [String(mods)] },
        { key: "multi_yn", values: ["Y"] },
      ],
      options: [],
    }),
  );
  const prj = await newProject(request);
  const reg = await register(request, sys.id, prj);

  const app = await open(page, `/registrations/${reg.id}`);
  const lookUp = app.getByRole("button", { name: "담당 모듈 조회" });
  await expect(lookUp).toBeDisabled();
  await expect(app.getByText("Jira Key을(를) 먼저 입력하세요")).toBeVisible();

  await app.getByLabel(/Jira Key/).fill("DV-A"); // not saved yet
  await expect(lookUp).toBeEnabled();
  await lookUp.click();
  const dialog = app.getByRole("dialog");
  await dialog.getByLabel("DV-A 모듈 1").check();
  await dialog.getByLabel("DV-A 모듈 2").check();
  await dialog.getByRole("button", { name: "선택" }).click();
  await saveButton(app).click();

  await expect
    .poll(() => values(reg.id, "mods"))
    .toEqual([
      [null, "DV-A-mod1", "USER"],
      [null, "DV-A-mod2", "USER"],
    ]);
});

test("a failing Action blocks the check; a save whose rerun fails clears only that check", async ({
  page,
  request,
}) => {
  const perm = await createQuery(
    request,
    "ACTION",
    "SELECT CASE WHEN :in_jira_key LIKE 'OK%' THEN 'OK' ELSE 'FAIL' END STATUS," +
      " 'Jira 권한 없음: ' || :in_jira_key MESSAGE FROM DUAL",
  );
  const sys = await publishSystem(
    request,
    commonSection(
      textInput("jira_key", "Jira Key"),
      textInput("memo", "메모"),
      {
        inputKey: "perm_ok",
        type: "CHECKBOX",
        label: "권한 확인",
        required: false,
        attrs: [
          { key: "action_type", values: ["SQL"] },
          { key: "action_query_id", values: [String(perm)] },
        ],
        options: [],
      },
    ),
  );
  const prj = await newProject(request);
  const reg = await register(request, sys.id, prj);

  const app = await open(page, `/registrations/${reg.id}`);
  const check = app.getByRole("checkbox", { name: /권한 확인/ });
  await app.getByLabel(/Jira Key/).fill("NO-1");
  await check.click();
  await expect(app.getByText("Jira 권한 없음: NO-1")).toBeVisible();
  await expect(check).not.toBeChecked();

  await app.getByLabel(/Jira Key/).fill("OK-1");
  await check.click();
  await expect(check).toBeChecked();
  await saveButton(app).click();
  await expect
    .poll(() => values(reg.id, "perm_ok"))
    .toEqual([[null, "Y", "USER"]]);

  await app.getByLabel(/Jira Key/).fill("NO-2");
  await app.getByLabel(/메모/).fill("바뀐 메모");
  await saveButton(app).click();
  await expect(
    app.getByText(
      "저장했지만 확인에 실패해 체크를 해제했습니다: 권한 확인 (Jira 권한 없음: NO-2)",
    ),
  ).toBeVisible();
  await expect(check).not.toBeChecked();
  await expect.poll(() => values(reg.id, "perm_ok")).toEqual([]);
  expect(await values(reg.id, "memo")).toEqual([[null, "바뀐 메모", "USER"]]);
});

test("Blocks are picked from the list; one that leaves the list is flagged", async ({
  page,
  request,
}) => {
  const sys = await publishSystem(
    request,
    commonSection(),
    blockSection(textInput("spec", "Spec")),
  );
  const prj = await newProject(request, ["CPU", "GPU", "NPU"]);
  const reg = await register(request, sys.id, prj);

  const app = await open(page, `/registrations/${reg.id}`);
  await app.getByRole("button", { name: "+ Block 선택" }).click();
  const dialog = app.getByRole("dialog", { name: "Block 선택" });
  await dialog.getByLabel("CPU").check();
  await dialog.getByLabel("NPU").check();
  await dialog.getByRole("button", { name: "추가" }).click();
  await saveButton(app).click();
  await expect
    .poll(() =>
      query(
        "SELECT ITEM_NAME FROM R_REG_ITEM WHERE REG_ID = :r ORDER BY ITEM_NAME",
        {
          r: reg.id,
        },
      ),
    )
    .toEqual([["CPU"], ["NPU"]]);

  await execute(
    "DELETE FROM DEV_BLOCK WHERE PROJECT_CODE = :c AND BLOCK_NAME = 'NPU'",
    { c: prj.code },
  );
  await page.reload();
  const npu = app.locator("[data-item]").filter({ hasText: "NPU" });
  await expect(npu.getByText("목록에 없음")).toBeVisible();
  const cpu = app.locator("[data-item]").filter({ hasText: "CPU" });
  await expect(cpu.getByText("목록에 없음")).toHaveCount(0);
});

test("값 불러오기 from another Project fills only the Blocks with the same name, as COPY", async ({
  page,
  request,
}) => {
  const sys = await publishSystem(
    request,
    commonSection(textInput("jira_key", "Jira Key")),
    blockSection(textInput("spec", "Spec")),
  );
  const a = await newProject(request, ["CPU", "GPU", "NPU"]);
  const b = await newProject(request, ["CPU", "NPU"]);
  const src = await register(request, sys.id, a);
  await save(request, src.id, {
    changes: ["CPU", "GPU", "NPU"]
      .map((n) => ({ inputKey: "spec", item: n, values: [`/${n}.yaml`] }))
      .concat([{ inputKey: "jira_key", item: null, values: ["DV-A"] }]),
    itemsAdded: ["CPU", "GPU", "NPU"].map((name) => ({
      sectionKey: "block",
      name,
    })),
  });
  const dst = await register(request, sys.id, b);

  const app = await open(page, `/registrations/${dst.id}`);
  await app.getByRole("button", { name: "다른 Project에서 불러오기" }).click();
  const dialog = app.getByRole("dialog", { name: "다른 Project에서 불러오기" });
  await dialog
    .getByRole("button", { name: `${a.code} / EVT1 미리보기` })
    .click();
  await expect(
    dialog.getByText("목록에 없어 가져오지 않는 Item 1개: GPU"),
  ).toBeVisible();
  await expect(
    dialog.getByText("가져올 칸 3 · 덮어쓰는 칸 0 · 추가할 Item 2"),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(app.getByLabel(/Jira Key/)).toHaveValue("DV-A");
  await saveButton(app).click();

  await expect
    .poll(() => values(dst.id, "spec"))
    .toEqual([
      ["CPU", "/CPU.yaml", "COPY"],
      ["NPU", "/NPU.yaml", "COPY"],
    ]);
  expect(await values(dst.id, "jira_key")).toEqual([[null, "DV-A", "COPY"]]);
});

test("a PM cannot delete a registration with typed values but an ADMIN can; history shows it all", async ({
  page,
  request,
}) => {
  const sys = await publishSystem(
    request,
    commonSection(textInput("jira_key", "Jira Key")),
    {
      sectionKey: "mods",
      name: "모듈별",
      subcatType: "USER_DEFINED",
      minItems: 0,
      inputs: [textInput("note", "메모")],
    },
  );
  const prj = await newProject(request);
  const reg = await register(request, sys.id, prj);
  await save(request, reg.id, {
    changes: [
      { inputKey: "jira_key", item: null, values: ["DV-A"] },
      { inputKey: "note", item: "Core", values: ["n1"] },
    ],
    itemsAdded: [{ sectionKey: "mods", name: "Core" }],
  });

  let app = await open(page, `/registrations/${reg.id}`);
  await app.getByRole("button", { name: "변경 이력" }).click();
  await expect(app.getByText("추가 방식: 직접 추가")).toBeVisible();
  await expect(app.getByText("상태: (없음) → 등록 완료 (생성)")).toBeVisible();
  await expect(app.getByText("Item 추가: Core")).toBeVisible();
  await expect(app.getByText("Jira Key: (없음) → DV-A")).toBeVisible();
  await expect(app.getByText("메모 · Core: (없음) → n1")).toBeVisible();

  await app.getByRole("button", { name: "더보기" }).click();
  await app.getByRole("menuitem", { name: "삭제" }).click();
  await expect(
    app.getByText(
      "직접 입력하거나 불러온 값이 있는 System은 ADMIN만 지울 수 있습니다.",
    ),
  ).toBeVisible();
  await app.getByRole("button", { name: "확인" }).click();

  app = await open(page, `/registrations/${reg.id}`, "adm01");
  await app.getByRole("button", { name: "더보기" }).click();
  await app.getByRole("menuitem", { name: "삭제" }).click();
  await app.getByRole("button", { name: "삭제", exact: true }).click();
  await expect(page.getByTestId("route")).toHaveText(`/projects/${prj.id}`);
  expect(
    await query("SELECT COUNT(*) FROM R_REGISTRATION WHERE REG_ID = :r", {
      r: reg.id,
    }),
  ).toEqual([[0]]);
});

test("a Revision별 System on a Project without Revisions: add the Revision from the plan panel", async ({
  page,
  request,
}) => {
  const sys = await publishSystem(
    request,
    commonSection(textInput("memo", "메모")),
  );
  const code = unique("P5R-");
  const { id } = await pm<{ id: number }>(
    request,
    "post",
    "/projects",
    projectBody(code, code),
  );

  const app = await open(page, `/projects/${id}`);
  await expect(app.getByRole("link", { name: "+ System 추가" })).toHaveCount(1);
  await app.getByRole("link", { name: "+ System 추가" }).click();
  await app.getByLabel("System 이름 검색").fill(sys.name);
  await expect(
    app.getByRole("row").filter({ hasText: sys.name }).getByText("Revision별"),
  ).toBeVisible();
  await app.getByRole("radio", { name: `${sys.name} 선택` }).check();
  const plan = app.getByRole("region", { name: `${sys.name} 추가 설정` });
  await expect(plan.getByRole("group", { name: /Revision 선택/ })).toBeVisible();
  await expect(
    plan.getByText("이 Project에는 아직 Revision이 없습니다"),
  ).toBeVisible();
  await plan.getByRole("button", { name: "Revision 추가" }).click();
  await plan.getByLabel("목록에 없으면 입력").fill("evt 0");
  await plan.getByRole("button", { name: "추가하고 선택" }).click();
  await expect(plan.getByRole("radio", { name: "EVT0" })).toBeChecked();
  await plan.getByRole("button", { name: "정보 입력으로 →" }).click();
  await expect(app.getByText(/\/ EVT0$/)).toBeVisible();
  await app.getByRole("button", { name: "저장하고 추가" }).click();
  await expect(page.getByTestId("route")).toHaveText(/^\/registrations\/\d+/);
});
