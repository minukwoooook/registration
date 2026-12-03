import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Definition, Lookups, SystemInfo, VersionDefinition } from "../../api/types";
import { server } from "../../mocks/server";
import { ADMIN_ME, API, meHandler, newQueryClient } from "../../test/render";
import { InputsTab } from "./InputsTab";
import { useCompactEditor } from "./useCompactEditor";

vi.mock("./useCompactEditor", () => ({ useCompactEditor: vi.fn(() => false) }));
beforeEach(() => vi.mocked(useCompactEditor).mockReturnValue(false));

const LOOKUPS: Lookups = {
  systems: [],
  systemGroups: [],
  productTypes: [],
  codes: {
    INPUT_TYPE: [
      { code: "TEXT", name: "Text" },
      { code: "DROPDOWN", name: "Dropdown" },
      { code: "BUTTON", name: "Button" },
      { code: "CHECKBOX", name: "Checkbox" },
    ],
    OPTION_SOURCE: [
      { code: "STATIC", name: "정적 목록" },
      { code: "QUERY", name: "쿼리" },
    ],
  },
  subcatTypes: [
    {
      id: 1,
      typeCode: "BLOCK",
      typeName: "Block",
      listQueryId: 5,
      needRevision: true,
      use: true,
      userDefined: false,
    },
    {
      id: 2,
      typeCode: "USER_DEFINED",
      typeName: "User Defined",
      listQueryId: null,
      needRevision: false,
      use: true,
      userDefined: true,
    },
  ],
  inputTypeAttrDefs: [
    {
      inputType: "TEXT",
      attrKey: "regex",
      label: "입력값 형식 검사",
      valueKind: "TEXT",
      required: false,
      multi: false,
      sortOrder: 1,
    },
    {
      inputType: "DROPDOWN",
      attrKey: "option_source",
      label: "옵션 출처",
      valueKind: "CODE",
      required: true,
      multi: false,
      sortOrder: 1,
    },
    {
      inputType: "DROPDOWN",
      attrKey: "option_query_id",
      label: "옵션 쿼리",
      valueKind: "QUERY_REF",
      required: false,
      multi: false,
      sortOrder: 2,
    },
  ],
  projectAttrDefs: [],
  teams: [],
};

const V1: Definition = {
  sections: [
    {
      sectionKey: "common",
      name: "공통",
      subcatType: null,
      minItems: 0,
      inputs: [
        {
          inputKey: "jira_key",
          type: "TEXT",
          label: "Jira Key",
          required: true,
          attrs: [],
          options: [],
        },
      ],
    },
  ],
};

const system = (over: Partial<SystemInfo> = {}): SystemInfo => ({
  id: 1,
  systemCode: "SYS1",
  systemName: "System 1",
  systemGroup: "Core",
  description: null,
  scope: "PR",
  use: true,
  owners: [],
  latestVersionId: 10,
  latestVersionNo: 1,
  draftVersionId: null,
  healthCheck: false,
  registrations: { ongoing: 0, total: 0 },
  sync: { use: false, stopped: false, unresolvedFailures: 0 },
  updatedBy: "adm01",
  updatedAt: "2026-09-29T00:00:00",
  ...over,
});

const version = (defn: Definition, over: Partial<VersionDefinition>): VersionDefinition => ({
  versionId: 10,
  systemId: 1,
  versionNo: 1,
  state: "PUBLISHED",
  changes: [],
  warnings: [],
  ...defn,
  ...over,
});

function base({ draft }: { draft: Definition | null }) {
  server.use(
    meHandler(ADMIN_ME), // query editors show :user_id as the signed-in ADMIN
    http.get(`${API}/projects`, () => HttpResponse.json([])),
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/admin/queries`, () =>
      HttpResponse.json([
        { id: 88, purpose: "OPTION", sqlText: "SELECT 'x' VALUE, 'x' LABEL FROM DUAL" },
      ]),
    ),
    http.get(`${API}/admin/versions/10`, () => HttpResponse.json(version(V1, {}))),
    http.get(`${API}/admin/systems/1/dependents`, () =>
      HttpResponse.json({ successors: [], references: [] }),
    ),
    // One predecessor, JIRA (id 2), whose latest version 20 has `out_path`.
    http.get(`${API}/admin/systems/1/predecessors`, () =>
      HttpResponse.json({
        predecessors: [{ systemId: 2, systemCode: "JIRA", systemName: "Jira", scope: "P" }],
      }),
    ),
    http.get(`${API}/admin/systems`, () =>
      HttpResponse.json([system(), system({ id: 2, systemCode: "JIRA", latestVersionId: 20 })]),
    ),
    http.get(`${API}/admin/versions/20`, () =>
      HttpResponse.json(
        version(
          {
            sections: [
              {
                ...V1.sections[0],
                inputs: [{ ...V1.sections[0].inputs[0], inputKey: "out_path", label: "출력" }],
              },
            ],
          },
          { versionId: 20, systemId: 2 },
        ),
      ),
    ),
    http.get(`${API}/admin/systems/1/draft`, () =>
      draft
        ? HttpResponse.json(version(draft, { versionId: 11, versionNo: null, state: "DRAFT" }))
        : HttpResponse.json(
            { code: "NOT_FOUND", message: "Draft이(가) 없습니다", fields: [] },
            { status: 404 },
          ),
    ),
  );
}

function renderTab(sys: SystemInfo, onPublished = vi.fn(), onChanged = vi.fn()) {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <InputsTab system={sys} onPublished={onPublished} onChanged={onChanged} />,
      },
    ],
    { initialEntries: ["/"] },
  );
  render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { onPublished, onChanged };
}

const COMMON_ONLY: Definition = { sections: [{ ...V1.sections[0], name: "Common", inputs: [] }] };

/** Records the body of the next Draft save. */
function captureDraftSave() {
  const box: { saved?: Definition } = {};
  server.use(
    http.put(`${API}/admin/systems/1/draft`, async ({ request }) => {
      box.saved = (await request.json()) as Definition;
      return HttpResponse.json(
        version(box.saved, { versionId: 11, versionNo: null, state: "DRAFT" }),
      );
    }),
  );
  return box;
}

/** Item group dialog: pick the Sub Category; User Defined also takes a name. */
async function addGroup(typeName: string, name?: string) {
  const dialog = await openGroup();
  await userEvent.click(within(dialog).getByRole("radio", { name: /Item마다 같은 Input 받기/ }));
  await userEvent.click(within(dialog).getByLabelText("Item Type"));
  await userEvent.click(await screen.findByTitle(typeName));
  if (name) await userEvent.type(within(dialog).getByLabelText("Group 이름"), name);
  return dialog;
}

/** Input Group dialog: a name only. */
async function addInputGroup(name: string) {
  const dialog = await openGroup();
  await userEvent.type(within(dialog).getByLabelText("Group 이름"), name);
  return dialog;
}

// The head row has one button for each dialog (P9zw).
async function openGroup() {
  await userEvent.click(await screen.findByRole("button", { name: "Group 추가" }));
  return screen.findByRole("dialog", { name: "Input을 Group으로 묶기" });
}

async function openInput() {
  // The head row's button; a first form's guide also has one before it (P9zx).
  await userEvent.click((await screen.findAllByRole("button", { name: "Input 추가" })).at(-1)!);
  return screen.findByRole("dialog", { name: "Input 추가" });
}

const ADD_INPUT = { name: "추가하고 설정하기" };
const ADD_GROUP = { name: "Group 만들기" };

/** The head row's mode switch (Segmented `폼 구성` / `미리보기`). */
async function switchTo(mode: "폼 구성" | "미리보기") {
  // antd keeps the radio itself out of pointer reach; its label takes the click.
  await userEvent.click(screen.getByRole("radio", { name: new RegExp(mode) }).closest("label")!);
}

async function menuAction(label: string, action: string) {
  await userEvent.click(await screen.findByRole("button", { name: `${label} 더보기` }));
  await userEvent.click(await screen.findByRole("menuitem", { name: action }));
}

/** [발행 전 검토 →], then the dialog's [vN 발행하기] (P9zx). */
async function publishViaReview(button: string) {
  await userEvent.click(await screen.findByRole("button", { name: "발행 전 검토 →" }));
  await screen.findByRole("dialog", { name: "발행 전 검토" });
  await clickLast(button);
}

async function clickLast(name: string) {
  // A just-opened antd dialog can still ignore clicks (frontend/CLAUDE.md → Tests).
  await waitFor(
    async () => {
      await userEvent.click(screen.getAllByRole("button", { name }).at(-1)!);
    },
    { timeout: 5000 },
  );
}

describe("InputsTab (S8 입력 정의)", () => {
  it("shows the published version read-only and starts a Draft on request", async () => {
    base({ draft: null });
    let posted = false;
    server.use(
      http.post(`${API}/admin/systems/1/draft`, () => {
        posted = true;
        return HttpResponse.json(version(V1, { versionId: 11, versionNo: null, state: "DRAFT" }), {
          status: 201,
        });
      }),
    );
    const { onChanged } = renderTab(system());
    expect(await screen.findByText("v1 · 발행됨")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Item별 Input Group 추가" }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "편집 시작" }));
    await waitFor(() => expect(posted).toBe(true));
    expect(onChanged).toHaveBeenCalled();
  });

  it("opens the form editor with the first Input selected and its settings visible", async () => {
    base({ draft: null });
    renderTab(system());
    expect(await screen.findByRole("radio", { name: /폼 구성/ })).toBeChecked();
    const canvas = within(screen.getByRole("region", { name: "폼 구성 영역" }));
    expect(canvas.getByRole("button", { name: "Jira Key", pressed: true })).toBeVisible();
    const settings = within(screen.getByRole("region", { name: "설정 영역" }));
    expect(settings.getByText("Input 설정")).toBeVisible();
    // The head names the Input, whether it is required, and its type (P9zw).
    expect(settings.getByText("Jira Key · 필수 입력")).toBeVisible();
    expect(settings.getByText("Text")).toBeVisible();
    expect(settings.getByLabelText("Input 이름")).toHaveValue("Jira Key");
    expect(screen.getByText("Input 1개")).toBeVisible();
    expect(screen.queryByLabelText("샘플 Project")).not.toBeInTheDocument();
    // The card names the type from the INPUT_TYPE codes (P9zw).
    expect(canvas.getByText("Text · 직접 적는 짧은 텍스트")).toBeVisible();
  });

  it("selects the first Input in display order, not the first stored Input", async () => {
    const jira = V1.sections[0].inputs[0];
    base({
      draft: {
        sections: [
          {
            ...V1.sections[0],
            inputs: [
              { ...jira, inputGroup: "Env" },
              { ...jira, inputKey: "url", label: "Project URL" },
            ],
          },
        ],
      },
    });
    renderTab(system({ draftVersionId: 11 }));
    expect(await screen.findByRole("button", { name: "Project URL", pressed: true })).toBeVisible();
    expect(screen.getByLabelText("Input 이름")).toHaveValue("Project URL");
  });

  it("preserves unsaved labels, selection, sample and preview values across modes", async () => {
    // A query option, so that the preview asks for a sample (P9zx).
    const query: Definition["sections"][number]["inputs"][number] = {
      inputKey: "os",
      type: "DROPDOWN",
      label: "OS",
      required: false,
      attrs: [
        { key: "option_source", values: ["QUERY"] },
        { key: "option_query_id", values: ["89"] },
      ],
      options: [],
    };
    base({
      draft: { sections: [{ ...V1.sections[0], inputs: [...V1.sections[0].inputs, query] }] },
    });
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]),
      ),
      http.get(`${API}/projects/1/hub`, () => HttpResponse.json({ revisions: [] })),
    );
    renderTab(system({ draftVersionId: 11 }));
    const settings = within(await screen.findByRole("region", { name: "설정 영역" }));
    await userEvent.type(settings.getByLabelText("Input 이름"), " edited");
    await switchTo("미리보기");
    expect(screen.queryByRole("region", { name: "설정 영역" })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Group 바로가기" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /위로|아래로|Input 추가|Group 추가/ }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("샘플 Project"));
    await userEvent.click(await screen.findByTitle("PRJ1 · A칩"));
    const preview = within(screen.getByRole("region", { name: "미리보기" }));
    await userEvent.type(await preview.findByLabelText(/Jira Key edited/), "preview-only");
    await switchTo("폼 구성");
    expect(screen.getByRole("button", { name: "Jira Key edited", pressed: true })).toBeVisible();
    expect(settings.getByLabelText("Input 이름")).toHaveValue("Jira Key edited");
    await switchTo("미리보기");
    expect(preview.getByLabelText(/Jira Key edited/)).toHaveValue("preview-only");
    expect(preview.getByTitle("PRJ1 · A칩")).toBeVisible();
  });

  it("restores the page scroll position in compact mode when returning from PM preview", async () => {
    vi.mocked(useCompactEditor).mockReturnValue(true);
    base({ draft: V1 });
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const y = vi.spyOn(window, "scrollY", "get").mockReturnValue(640);
    renderTab(system({ draftVersionId: 11 }));
    await screen.findByRole("radio", { name: /미리보기/ });
    await switchTo("미리보기");
    y.mockReturnValue(0);
    await switchTo("폼 구성");
    await waitFor(() =>
      expect(scroll).toHaveBeenCalledWith({ top: 640, left: 0, behavior: "instant" }),
    );
    scroll.mockRestore();
    y.mockRestore();
  });

  it("restores the form region scroll without moving the page when returning from PM preview", async () => {
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    const canvas = await screen.findByRole("region", { name: "폼 구성 영역" });
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    canvas.scrollTop = 480;
    await switchTo("미리보기");
    canvas.scrollTop = 0;
    await switchTo("폼 구성");
    await waitFor(() => expect(canvas.scrollTop).toBe(480));
    expect(screen.getByRole("button", { name: "Jira Key", pressed: true })).toBeVisible();
    expect(scroll).not.toHaveBeenCalled();
    scroll.mockRestore();
  });

  it("returns focus to the add trigger after cancelling the dialog with Escape", async () => {
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    for (const name of ["Input 추가", "Group 추가"]) {
      const add = await screen.findByRole("button", { name });
      await userEvent.click(add);
      await screen.findByRole("dialog");
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await waitFor(() => expect(add).toHaveFocus());
    }
  });

  it("heads the form with a mode switch, both add buttons and guidance (P9zw)", async () => {
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    const canvas = within(await screen.findByRole("region", { name: "폼 구성 영역" }));
    expect(canvas.getByText("폼 구성", { selector: "strong" })).toBeVisible();
    expect(
      canvas.getByText(
        "Input을 선택하면 설정 패널이 열립니다. 실제 값은 '미리보기'에서 입력하세요.",
      ),
    ).toBeVisible();
    expect(canvas.getByText("왼쪽 핸들을 끌어 순서를 바꾸거나 Group으로 옮기세요.")).toBeVisible();
    expect(canvas.getByText("실제 값은 '미리보기'에서 시험하세요.")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "폼 끝에 Input 추가" }));
    expect(await screen.findByRole("dialog", { name: "Input 추가" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Group 추가" }));
    expect(
      await screen.findByRole("dialog", { name: "Input을 Group으로 묶기" }),
    ).toBeInTheDocument();
  });

  it("says below the form how ready it is and leads to the preview", async () => {
    base({
      draft: {
        sections: [
          {
            ...V1.sections[0],
            inputs: [
              ...V1.sections[0].inputs,
              { ...V1.sections[0].inputs[0], inputKey: "os", label: "OS", type: "DROPDOWN" },
            ],
          },
        ],
      },
    });
    renderTab(system({ draftVersionId: 11 }));
    const status = await screen.findByRole("status", { name: "폼 구성 상태" });
    expect(status).toHaveTextContent(
      "1개 Input에 설정이 더 필요해요. 미리보기에서도 확인할 수 있습니다.",
    );
    await userEvent.click(screen.getByRole("button", { name: "미리보기로 이동" }));
    expect(screen.getByRole("radio", { name: /미리보기/ })).toBeChecked();
  });

  it("says a form is ready when every Input has what it needs", async () => {
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    expect(await screen.findByRole("status", { name: "폼 구성 상태" })).toHaveTextContent(
      "Input 1개를 구성했어요. 다음은 입력 화면에서 직접 입력해 보세요.",
    );
  });

  it("leads an empty form to its first Input or Group", async () => {
    base({ draft: COMMON_ONLY });
    renderTab(system({ draftVersionId: 11 }));
    expect(await screen.findByRole("status", { name: "폼 구성 상태" })).toHaveTextContent(
      "사용자에게 받을 정보를 하나씩 추가하세요.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Group 먼저 만들기" }));
    expect(
      await screen.findByRole("dialog", { name: "Input을 Group으로 묶기" }),
    ).toBeInTheDocument();
  });

  it("has no add buttons or drag guidance on the published version", async () => {
    base({ draft: null });
    renderTab(system());
    await screen.findByRole("region", { name: "폼 구성 영역" });
    expect(screen.queryByRole("button", { name: /Input 추가|Group 추가/ })).not.toBeInTheDocument();
    expect(
      screen.queryByText("왼쪽 핸들을 끌어 순서를 바꾸거나 Group으로 옮기세요."),
    ).not.toBeInTheDocument();
  });

  it("shows the empty definition and Common help without a name field", async () => {
    base({ draft: COMMON_ONLY });
    renderTab(system({ draftVersionId: 11 }));
    expect(await screen.findByText("사용자에게 어떤 정보를 받을까요?")).toBeVisible();
    expect(
      screen.getByText("Input을 추가하거나 선택하면 이곳에서 이름과 값 규칙을 정할 수 있어요."),
    ).toBeVisible();
    await userEvent.click(within(await addInputGroup("Env")).getByRole("button", ADD_GROUP));
    await userEvent.click(screen.getByRole("button", { name: "Common" }));
    const settings = within(screen.getByRole("region", { name: "설정 영역" }));
    expect(settings.getByText("Input Group이 없는 공통 Input입니다")).toBeVisible();
    expect(settings.queryByLabelText("Group 이름")).not.toBeInTheDocument();
    await userEvent.click(settings.getByRole("button", { name: "Input 추가" }));
    expect(await screen.findByRole("dialog", { name: "Input 추가" })).toBeInTheDocument();
  });

  it("uses the fixed Common name in settings even for an old renamed common Section", async () => {
    base({
      draft: {
        sections: [
          {
            ...V1.sections[0],
            name: "Legacy name",
            inputs: [{ ...V1.sections[0].inputs[0], inputGroup: "Env" }],
          },
        ],
      },
    });
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(await screen.findByRole("button", { name: "Common" }));
    const settings = within(screen.getByRole("region", { name: "설정 영역" }));
    expect(settings.getByText("Common", { exact: true })).toBeVisible();
    expect(settings.queryByText("Legacy name")).not.toBeInTheDocument();
  });

  it("opens settings on demand in a compact Drawer and restores focus and selection on close", async () => {
    vi.mocked(useCompactEditor).mockReturnValue(true);
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    const selected = await screen.findByRole("button", { name: "Jira Key", pressed: true });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "설정 영역" })).not.toBeInTheDocument();
    await userEvent.click(selected);
    const drawer = await screen.findByRole("dialog", { name: "Jira Key 설정" });
    await userEvent.type(within(drawer).getByLabelText("Input 이름"), " changed");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(selected).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(selected).toHaveFocus());
    await userEvent.click(selected);
    expect(await screen.findByRole("dialog", { name: "Jira Key changed 설정" })).toBeVisible();
    expect(within(screen.getByRole("dialog")).getByLabelText("Input 이름")).toHaveValue(
      "Jira Key changed",
    );
  });

  it("keeps edits and selection when switching between the side panel and Drawer", async () => {
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    const settings = within(await screen.findByRole("region", { name: "설정 영역" }));
    vi.mocked(useCompactEditor).mockReturnValue(true);
    await userEvent.type(settings.getByLabelText("Input 이름"), "!");
    expect(screen.queryByRole("region", { name: "설정 영역" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Jira Key!", pressed: true }));
    const drawer = within(await screen.findByRole("dialog", { name: "Jira Key! 설정" }));
    vi.mocked(useCompactEditor).mockReturnValue(false);
    await userEvent.type(drawer.getByLabelText("Input 이름"), "?");
    const wide = within(await screen.findByRole("region", { name: "설정 영역" }));
    expect(wide.getByLabelText("Input 이름")).toHaveValue("Jira Key!?");
    expect(screen.getByRole("button", { name: "Jira Key!?", pressed: true })).toBeVisible();
  });

  it("adds an input to the common Section, its key suggested from the label", async () => {
    base({ draft: COMMON_ONLY });
    let body: unknown;
    server.use(
      http.put(`${API}/admin/systems/1/draft`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          version(body as Definition, {
            versionId: 11,
            versionNo: null,
            state: "DRAFT",
            changes: [{ kind: "SECTION_ADDED", sectionKey: "common", inputKey: null }],
          }),
        );
      }),
    );
    renderTab(system({ latestVersionId: null, latestVersionNo: null, draftVersionId: 11 }));
    const dialog = await openInput();
    await userEvent.type(within(dialog).getByLabelText("Input 이름"), "Spec Path");
    // The Key it can make stays out of the dialog (P9zw); the settings show it.
    expect(within(dialog).queryByLabelText("Input Key")).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", ADD_INPUT));

    expect(screen.getByText("저장하지 않은 변경")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));
    await waitFor(() =>
      expect(body).toEqual({
        sections: [
          {
            sectionKey: "common",
            name: "Common",
            subcatType: null,
            minItems: 0,
            inputs: [
              {
                inputKey: "spec_path",
                type: "TEXT",
                label: "Spec Path",
                required: false,
                attrs: [],
                options: [],
              },
            ],
          },
        ],
      }),
    );
    // A save made here shows its time; the change count moved to the review (P9zx 결정 1).
    expect(await screen.findByText(/Draft 저장됨 · \d\d:\d\d/)).toBeInTheDocument();
  });

  describe("after adding (P9zw)", () => {
    async function addDropdown(name: string) {
      const dialog = await openInput();
      await userEvent.type(within(dialog).getByLabelText("Input 이름"), name);
      await userEvent.click(within(dialog).getByRole("radio", { name: /Dropdown/ }));
      await userEvent.click(within(dialog).getByRole("button", ADD_INPUT));
    }

    it("scrolls only the settings, down to a new Dropdown's option settings", async () => {
      // jsdom has no layout: the option settings sit 400px below the top of everything else.
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
        this: Element,
      ) {
        const top = this.getAttribute("aria-label") === "선택지 설정" ? 400 : 0;
        return {
          top,
          bottom: top + 100,
          left: 0,
          right: 300,
          width: 300,
          height: 100,
          x: 0,
          y: top,
          toJSON() {},
        };
      });
      const scrolled: { el: Element; top?: number }[] = [];
      Element.prototype.scrollTo = vi.fn(function (this: Element, o?: ScrollToOptions | number) {
        scrolled.push({ el: this, top: typeof o === "object" ? o.top : undefined });
      }) as Element["scrollTo"];
      const intoView = vi.fn();
      Element.prototype.scrollIntoView = intoView;
      try {
        base({ draft: V1 });
        renderTab(system({ draftVersionId: 11 }));
        await addDropdown("Run Env");
        const settings = screen.getByRole("region", { name: "설정 영역" });
        await waitFor(() => expect(scrolled.map((s) => s.el)).toContain(settings));
        expect(scrolled.find((s) => s.el === settings)!.top).toBeGreaterThan(0);
        // The page itself stays put: nothing scrolls the option settings into view.
        expect(intoView.mock.contexts).not.toContain(
          screen.getByRole("region", { name: "선택지 설정" }),
        );
      } finally {
        vi.restoreAllMocks();
        delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
        delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
      }
    });

    it("opens the settings Drawer after adding on a narrow screen", async () => {
      vi.mocked(useCompactEditor).mockReturnValue(true);
      base({ draft: V1 });
      renderTab(system({ draftVersionId: 11 }));
      await screen.findByRole("region", { name: "폼 구성 영역" });
      expect(screen.queryByText("Run Env 설정")).not.toBeInTheDocument();
      await addDropdown("Run Env");
      expect(
        await screen.findByText("Run Env 설정", { selector: ".ant-drawer-title" }),
      ).toBeVisible();
    });
  });

  it("adds a listed Item group without a name; from then on the tree shows Sections", async () => {
    base({ draft: COMMON_ONLY });
    const body = captureDraftSave();
    renderTab(system({ draftVersionId: 11 }));
    const dialog = await addGroup("Block");
    expect(within(dialog).queryByLabelText("Group 이름")).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", ADD_GROUP));
    expect(await screen.findByRole("group", { name: "Block" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Common" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));
    await waitFor(() =>
      expect(body.saved!.sections.map((s) => [s.sectionKey, s.name, s.subcatType])).toEqual([
        ["common", "Common", null],
        ["block", "Block", "BLOCK"],
      ]),
    );
  });

  it("a listed type is offered once; User Defined takes a name and suggests its key", async () => {
    const withBlock: Definition = {
      sections: [
        ...COMMON_ONLY.sections,
        { sectionKey: "block", name: "Block", subcatType: "BLOCK", minItems: 1, inputs: [] },
      ],
    };
    base({ draft: withBlock });
    const body = captureDraftSave();
    renderTab(system({ draftVersionId: 11 }));
    const dialog = await addGroup("User Defined", "Repository List");
    expect(within(dialog).getByLabelText("Section Key")).toHaveValue("repository_list");
    expect(within(dialog).getByText("SECTION_KEY = 'repository_list'")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByLabelText("Item Type"));
    const block = (await screen.findAllByTitle("Block")).at(-1)!.closest(".ant-select-item")!;
    expect(block).toHaveClass("ant-select-item-option-disabled");
    expect(within(block as HTMLElement).getByText("이미 있음")).toBeInTheDocument();
    await userEvent.click((await screen.findAllByTitle("User Defined")).at(-1)!);
    await userEvent.click(within(dialog).getByRole("button", ADD_GROUP));

    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));
    await waitFor(() =>
      expect(body.saved!.sections.map((s) => [s.sectionKey, s.subcatType, s.minItems])).toEqual([
        ["common", null, 0],
        ["block", "BLOCK", 1],
        ["repository_list", "USER_DEFINED", 1],
      ]),
    );
  });

  it("in the property panel, the key of a just-added input follows its label", async () => {
    base({ draft: COMMON_ONLY });
    renderTab(system({ draftVersionId: 11 }));
    const dialog = await openInput();
    await userEvent.type(within(dialog).getByLabelText("Input 이름"), "Spec");
    await userEvent.click(within(dialog).getByRole("button", ADD_INPUT));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /^위치와 Input Key/ }));
    await userEvent.type(screen.getByLabelText("Input 이름"), " Path");
    expect(screen.getByLabelText("Input Key")).toHaveValue("spec_path");
    await userEvent.type(screen.getByLabelText("Input Key"), "s");
    await userEvent.type(screen.getByLabelText("Input 이름"), " X");
    expect(screen.getByLabelText("Input Key")).toHaveValue("spec_paths");
  });

  it("a P System cannot pick an Item Type that needs a Revision", async () => {
    base({ draft: COMMON_ONLY });
    renderTab(system({ scope: "P", draftVersionId: 11 }));
    const dialog = await openGroup();
    await userEvent.click(within(dialog).getByRole("radio", { name: /Item마다 같은 Input 받기/ }));
    expect(dialog).toHaveTextContent("원하는 Item Type이 없으면 기준 정보에서 추가하세요.");
    await userEvent.click(within(dialog).getByLabelText("Item Type"));
    const block = (await screen.findByTitle("Block")).closest(".ant-select-item")!;
    expect(block).toHaveClass("ant-select-item-option-disabled");
    expect(within(block as HTMLElement).getByText("P System에서 쓸 수 없음")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "기준 정보" })).toHaveAttribute(
      "href",
      "/admin/settings?tab=subcat",
    );
  });

  it("shows why saving was refused and marks the item", async () => {
    base({ draft: V1 });
    server.use(
      http.put(`${API}/admin/systems/1/draft`, () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "x",
            fields: [
              { sectionKey: "common", inputKey: "jira_key", reason: "TYPE_CHANGED", detail: null },
            ],
          },
          { status: 409 },
        ),
      ),
    );
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(await screen.findByText("Jira Key", { selector: "span" }));
    await userEvent.type(screen.getByLabelText("Input 이름"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));
    // Named by the Input as it is now called, with the keys in the tooltip (P9zx).
    const refusal = await screen.findByRole("button", {
      name: "Jira Key! · 발행한 Input의 타입은 바꿀 수 없습니다. 새 Input으로 추가하세요.",
    });
    expect(refusal).toHaveAttribute("title", "common › jira_key · TYPE_CHANGED");
    expect(screen.getByText("설정 확인 필요")).toBeInTheDocument();
    expect(screen.getByText("저장하지 않은 변경")).toBeInTheDocument();
  });

  describe("오류 목록 바로가기 (P9zk)", () => {
    const OS: Definition = {
      sections: [
        {
          ...V1.sections[0],
          inputs: [
            ...V1.sections[0].inputs,
            {
              inputKey: "os",
              type: "DROPDOWN",
              label: "OS",
              required: false,
              attrs: [
                { key: "option_source", values: ["QUERY"] },
                { key: "option_query_id", values: ["89"] },
              ],
              options: [],
            },
          ],
        },
      ],
    };
    function refusePublish() {
      server.use(
        http.get(`${API}/admin/queries`, () =>
          HttpResponse.json([
            { id: 89, purpose: "OPTION", sqlText: "SELECT a VALUE, b LABEL FROM <YOUR_TABLE>" },
          ]),
        ),
        http.post(`${API}/admin/systems/1/draft/publish`, () =>
          HttpResponse.json(
            {
              code: "QUERY_REJECTED",
              message: "x",
              fields: [
                {
                  sectionKey: "common",
                  inputKey: "os",
                  reason: "TEMPLATE_PLACEHOLDER",
                  detail: "<YOUR_TABLE>",
                },
              ],
            },
            { status: 422 },
          ),
        ),
      );
    }

    it("takes the ADMIN from a refusal to the Input, its area and its SQL dialog", async () => {
      base({ draft: OS });
      refusePublish();
      renderTab(system({ draftVersionId: 11 }));
      await screen.findByRole("button", { name: "Jira Key", pressed: true });
      await publishViaReview("v2 발행하기");
      expect(await screen.findByText("발행하지 못했습니다")).toBeInTheDocument();
      const link = await screen.findByRole("button", {
        name: "OS · 예제에서 바꿀 곳: <YOUR_TABLE>",
      });
      await userEvent.click(link);
      expect(screen.getByRole("button", { name: "OS", pressed: true })).toBeInTheDocument();
      // A Dropdown's option settings are never folded (P9zw).
      expect(screen.getByRole("region", { name: "선택지 설정" })).toBeVisible();
      // The closed review dialog stays in the DOM; dialog names collide in tests (one id).
      expect(
        await screen.findByText("OS · 조회 쿼리", { selector: ".ant-modal-title" }),
      ).toBeInTheDocument();
    });

    it("opens the settings Drawer first on a narrow screen", async () => {
      vi.mocked(useCompactEditor).mockReturnValue(true);
      base({ draft: OS });
      refusePublish();
      renderTab(system({ draftVersionId: 11 }));
      await screen.findByRole("button", { name: "Jira Key", pressed: true });
      await publishViaReview("v2 발행하기");
      await userEvent.click(
        await screen.findByRole("button", { name: "OS · 예제에서 바꿀 곳: <YOUR_TABLE>" }),
      );
      // Both dialogs are open; their accessible names collide in tests (one aria-labelledby id).
      expect(await screen.findByText("OS 설정", { selector: ".ant-drawer-title" })).toBeVisible();
      expect(
        await screen.findByText("OS · 조회 쿼리", { selector: ".ant-modal-title" }),
      ).toBeInTheDocument();
    });
  });

  it("saves an edited option query first and points the input at it", async () => {
    base({ draft: { sections: [{ ...V1.sections[0], inputs: [] }] } });
    const calls: string[] = [];
    let body: Definition | undefined;
    server.use(
      http.post(`${API}/admin/queries`, async ({ request }) => {
        calls.push(`POST ${JSON.stringify(await request.json())}`);
        return HttpResponse.json({ id: 99 }, { status: 201 });
      }),
      http.put(`${API}/admin/systems/1/draft`, async ({ request }) => {
        body = (await request.json()) as Definition;
        calls.push("PUT draft");
        return HttpResponse.json(version(body, { versionId: 11, versionNo: null, state: "DRAFT" }));
      }),
    );
    renderTab(system({ draftVersionId: 11 }));
    const dialog = await openInput();
    await userEvent.type(within(dialog).getByLabelText("Input 이름"), "Mode Name");
    await userEvent.click(within(dialog).getByRole("radio", { name: /Dropdown/ }));
    await userEvent.click(within(dialog).getByRole("button", ADD_INPUT));

    await userEvent.click(screen.getByLabelText("옵션 출처"));
    await userEvent.click(await screen.findByTitle("쿼리"));
    // The SQL box starts with the example; the ADMIN replaces it in the SQL dialog (P9zk).
    await userEvent.click(screen.getByRole("button", { name: "조회 쿼리 작성" }));
    const sqlDialog = await screen.findByRole("dialog", { name: "Mode Name · 조회 쿼리" });
    const sql = within(sqlDialog).getByLabelText("SQL");
    expect(sql).toHaveValue(
      "SELECT <CODE_COLUMN> AS VALUE, <NAME_COLUMN> AS LABEL\nFROM <YOUR_TABLE>\nWHERE PROJECT = :project_code AND REVISION = :revision",
    );
    await userEvent.clear(sql);
    await userEvent.click(sql);
    await userEvent.paste("SELECT 1 VALUE, 1 LABEL FROM DUAL");
    await userEvent.keyboard("{Escape}");
    // The edit stays in the Draft after the dialog closes: the panel shows its first line.
    expect(
      screen.getAllByText("SELECT 1 VALUE, 1 LABEL FROM DUAL").some((e) => !sqlDialog.contains(e)),
    ).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));

    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[0]).toBe(
      `POST ${JSON.stringify({ purpose: "OPTION", sqlText: "SELECT 1 VALUE, 1 LABEL FROM DUAL" })}`,
    );
    expect(body!.sections[0].inputs[0].attrs).toEqual([
      { key: "option_source", values: ["QUERY"] },
      { key: "option_query_id", values: ["99"] },
    ]);
  });

  it("publishing saves unsaved edits first, then reports the result", async () => {
    base({ draft: V1 });
    const calls: string[] = [];
    server.use(
      http.put(`${API}/admin/systems/1/draft`, async ({ request }) => {
        calls.push("PUT");
        return HttpResponse.json(
          version((await request.json()) as Definition, {
            versionId: 11,
            versionNo: null,
            state: "DRAFT",
          }),
        );
      }),
      http.post(`${API}/admin/systems/1/draft/publish`, () => {
        calls.push("PUBLISH");
        return HttpResponse.json({
          versionId: 11,
          versionNo: 2,
          changes: [{ kind: "DISPLAY_CHANGED", sectionKey: "common", inputKey: "jira_key" }],
          warnings: [
            {
              sectionKey: "common",
              inputKey: "jira_key",
              reason: "LINK_SOURCE_OPTIONAL",
              detail: "JIRA.out_path",
            },
          ],
        });
      }),
    );
    const { onPublished } = renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(await screen.findByText("Jira Key", { selector: "span" }));
    await userEvent.type(screen.getByLabelText("Input 이름"), "!");
    // Opening the review sends nothing (screens.md → 발행 전 검토 대화상자).
    await userEvent.click(screen.getByRole("button", { name: "발행 전 검토 →" }));
    const review = await screen.findByRole("dialog", { name: "발행 전 검토" });
    expect(within(review).getByText("Jira Key!")).toBeInTheDocument();
    expect(
      within(review).getByText("저장하지 않은 변경은 발행할 때 저장된 뒤 반영됩니다"),
    ).toBeInTheDocument();
    expect(calls).toEqual([]);
    await clickLast("v2 발행하기");
    // No result dialog: a message, then straight to the Versions tab (P9zx, 2026-11-13).
    expect(await screen.findByText("v2를 발행했습니다")).toBeInTheDocument();
    await waitFor(() => expect(onPublished).toHaveBeenCalledWith(2));
    expect(calls).toEqual(["PUT", "PUBLISH"]);
    expect(
      screen.queryByText("v2를 발행했습니다", { selector: ".ant-modal-title" }),
    ).not.toBeInTheDocument();
  });

  it("guides a first form step by step (P9zx)", async () => {
    base({ draft: COMMON_ONLY });
    renderTab(system({ latestVersionId: null, latestVersionNo: null, draftVersionId: 11 }));
    const guide = () => screen.getByRole("status", { name: "다음 할 일" });
    expect(
      await screen.findByText("사용자에게 받을 정보를 Input으로 추가하세요."),
    ).toBeInTheDocument();
    await userEvent.click(within(guide()).getByRole("button", { name: "Input 추가" }));
    const dialog = await screen.findByRole("dialog", { name: "Input 추가" });
    await userEvent.type(within(dialog).getByLabelText("Input 이름"), "실행 환경");
    // A Korean-only name makes no key: type it (screens.md → 추가).
    await userEvent.type(within(dialog).getByLabelText("Input Key"), "env");
    await userEvent.click(within(dialog).getByRole("radio", { name: /Dropdown/ }));
    await clickLast(ADD_INPUT.name);
    expect(
      await screen.findByText(
        "실행 환경 · 선택지를 직접 작성할지, 쿼리나 API로 가져올지 고르세요.",
      ),
    ).toBeInTheDocument();
    expect(within(guide()).getByRole("button", { name: "설정 이어하기" })).toBeInTheDocument();
  });

  it("has no first-form guide on a published System's Draft (P9zx)", async () => {
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    await screen.findByRole("button", { name: "Jira Key", pressed: true });
    expect(screen.queryByRole("status", { name: "다음 할 일" })).not.toBeInTheDocument();
  });

  it("leads from a problem in the review to the Input's settings (P9zx)", async () => {
    const env = {
      inputKey: "env",
      type: "DROPDOWN" as const,
      label: "실행 환경",
      required: true,
      attrs: [],
      options: [],
    };
    base({ draft: { sections: [{ ...V1.sections[0], inputs: [...V1.sections[0].inputs, env] }] } });
    renderTab(system({ draftVersionId: 11 }));
    await screen.findByRole("button", { name: "Jira Key", pressed: true });
    await userEvent.click(screen.getByRole("button", { name: "발행 전 검토 →" }));
    const review = await screen.findByRole("dialog", { name: "발행 전 검토" });
    expect(within(review).getByText("1가지 설정을 먼저 확인해 주세요")).toBeInTheDocument();
    expect(
      within(review).getByText("선택지를 직접 작성할지, 쿼리나 API로 가져올지 고르세요."),
    ).toBeInTheDocument();
    await clickLast("수정하기 ›");
    expect(
      await screen.findByRole("button", { name: "실행 환경", pressed: true }),
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "선택지 설정" })).toBeVisible();
  });

  it("tells about an empty Input Group in the review instead of asking again (P9zx 결정 2)", async () => {
    base({ draft: COMMON_ONLY });
    const calls: string[] = [];
    server.use(
      http.put(`${API}/admin/systems/1/draft`, async ({ request }) => {
        calls.push("PUT");
        return HttpResponse.json(
          version((await request.json()) as Definition, {
            versionId: 11,
            versionNo: null,
            state: "DRAFT",
          }),
        );
      }),
      http.post(`${API}/admin/systems/1/draft/publish`, () => {
        calls.push("PUBLISH");
        return HttpResponse.json({ versionId: 11, versionNo: 2, changes: [], warnings: [] });
      }),
    );
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(within(await addInputGroup("QA")).getByRole("button", ADD_GROUP));
    await userEvent.click(screen.getByRole("button", { name: "발행 전 검토 →" }));
    const review = await screen.findByRole("dialog", { name: "발행 전 검토" });
    expect(within(review).getByText("Input이 없는 Group 1개")).toBeInTheDocument();
    await clickLast("v2 발행하기");
    await waitFor(() => expect(calls).toEqual(["PUT", "PUBLISH"]));
    expect(
      screen.queryByText(/Input이 없는 Input Group은 저장되지 않습니다/),
    ).not.toBeInTheDocument();
  });

  it("reloads the Draft after publishing, since the tab stays mounted (P9zv)", async () => {
    base({ draft: V1 });
    let published = false;
    server.use(
      http.get(`${API}/admin/systems/1/draft`, () =>
        published
          ? HttpResponse.json(
              { code: "NOT_FOUND", message: "Draft이(가) 없습니다", fields: [] },
              { status: 404 },
            )
          : HttpResponse.json(version(V1, { versionId: 11, versionNo: null, state: "DRAFT" })),
      ),
      http.post(`${API}/admin/systems/1/draft/publish`, () => {
        published = true;
        return HttpResponse.json({ versionId: 11, versionNo: 2, changes: [], warnings: [] });
      }),
    );
    renderTab(system({ draftVersionId: 11 }));
    await publishViaReview("v2 발행하기");
    expect(await screen.findByRole("button", { name: "편집 시작" })).toBeInTheDocument();
  });

  it("saves label edits on the published version directly", async () => {
    base({ draft: null });
    let body: unknown;
    server.use(
      http.patch(`${API}/admin/versions/10/display`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(version(V1, {}));
      }),
    );
    renderTab(system());
    await userEvent.click(await screen.findByText("Jira Key", { selector: "span" }));
    await userEvent.clear(screen.getByLabelText("Input 이름"));
    await userEvent.type(screen.getByLabelText("Input 이름"), "Jira Project Key");
    await userEvent.click(screen.getByRole("button", { name: "표시 정보 저장" }));
    await waitFor(() =>
      expect(body).toEqual({
        sections: [],
        inputs: [{ inputKey: "jira_key", label: "Jira Project Key", description: null }],
      }),
    );
  });

  it("saves Item guidance edits on the published version directly, null when cleared", async () => {
    base({ draft: null });
    const ud = {
      sectionKey: "ud",
      name: "Dashboards",
      subcatType: "USER_DEFINED",
      minItems: 1,
      itemLabel: null,
      itemDescription: null,
      itemPlaceholder: "예: ABC",
      inputs: [{ ...V1.sections[0].inputs[0], inputKey: "jql", label: "JQL" }],
    };
    const v1 = { sections: [V1.sections[0], ud] };
    let body: unknown;
    server.use(
      http.get(`${API}/admin/versions/10`, () => HttpResponse.json(version(v1, {}))),
      http.patch(`${API}/admin/versions/10/display`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(version(v1, {}));
      }),
    );
    renderTab(system());
    await userEvent.click(
      await screen.findByRole("button", { name: "Dashboards", pressed: false }),
    );
    await userEvent.type(screen.getByLabelText(/^Item 명칭/), "Dashboard");
    await userEvent.clear(screen.getByLabelText(/^이름 입력 예시/));
    await userEvent.click(screen.getByRole("button", { name: "표시 정보 저장" }));
    await waitFor(() =>
      expect(body).toEqual({
        sections: [{ sectionKey: "ud", itemLabel: "Dashboard", itemPlaceholder: null }],
        inputs: [],
      }),
    );
  });

  it("with a Draft open, the published version can still be shown for label edits", async () => {
    base({ draft: V1 });
    let patched = false;
    server.use(
      http.patch(`${API}/admin/versions/10/display`, () => {
        patched = true;
        return HttpResponse.json(version(V1, {}));
      }),
    );
    renderTab(system({ draftVersionId: 11 }));
    expect(await screen.findByText(/^ ?Draft 저장됨/)).toBeInTheDocument();
    await userEvent.click(screen.getByText("발행 버전 v1"));
    expect(await screen.findByText("v1 · 발행됨")).toBeInTheDocument();
    await userEvent.click(await screen.findByText("Jira Key", { selector: "span" }));
    await userEvent.type(screen.getByLabelText("Input 이름"), "!");
    await userEvent.click(screen.getByRole("button", { name: "표시 정보 저장" }));
    await waitFor(() => expect(patched).toBe(true));
    await userEvent.click(screen.getByText("Draft"));
    expect(await screen.findByText(/^ ?Draft 저장됨/)).toBeInTheDocument();
  });

  it("cannot switch views while the Draft has unsaved edits", async () => {
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(await screen.findByText("Jira Key", { selector: "span" }));
    await userEvent.type(screen.getByLabelText("Input 이름"), "!");
    const published = screen.getByText("발행 버전 v1").closest("label")!;
    expect(published).toHaveClass("ant-segmented-item-disabled");
  });

  it("warns before removing an Input a successor links to", async () => {
    base({ draft: V1 });
    server.use(
      http.get(`${API}/admin/systems/1/dependents`, () =>
        HttpResponse.json({
          successors: [{ systemId: 5, systemCode: "PERF", systemName: "Perf", scope: "PR" }],
          references: [
            {
              systemId: 5,
              systemCode: "PERF",
              systemName: "Perf",
              version: "v2",
              inputKey: "jira",
              sourceInputKey: "jira_key",
              mode: "LINK",
            },
          ],
        }),
      ),
    );
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(await screen.findByText("Jira Key", { selector: "span" }));
    expect(await screen.findByText("후행이 참조합니다: Perf.jira (LINK)")).toBeInTheDocument();
    await menuAction("Jira Key", "삭제");
    expect(
      await screen.findByText(
        "Perf.jira이(가) 이 Input을 연결 원본으로 씁니다. 지우면 그 연결이 끊깁니다.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(screen.getByText("Jira Key", { selector: "span" })).toBeInTheDocument();
    await menuAction("Jira Key", "삭제");
    // The first dialog stays in the DOM, closing. The newest one takes no clicks
    // (pointer-events: none) until its appear motion starts, which can take over a second
    // when the whole suite runs, so retry the click on it for longer than the default.
    await waitFor(
      async () => {
        await userEvent.click(screen.getAllByRole("button", { name: "지우기" }).at(-1)!);
      },
      { timeout: 5000 },
    );
    await waitFor(() =>
      expect(screen.queryByText("Jira Key", { selector: "span" })).not.toBeInTheDocument(),
    );
  });

  it("links an Input to a predecessor's Input and saves it in the Draft", async () => {
    base({ draft: V1 });
    const box = captureDraftSave();
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(await screen.findByText("Jira Key", { selector: "span" }));
    await userEvent.click(screen.getByRole("button", { name: /^선행 연결/ }));
    await userEvent.click(await screen.findByLabelText("연결 원본"));
    await userEvent.click(await screen.findByTitle("Jira · 출력 (out_path)"));
    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));
    await waitFor(() =>
      expect(box.saved?.sections[0].inputs[0].reuse).toEqual({
        mode: "LINK",
        systemCode: "JIRA",
        inputKey: "out_path",
      }),
    );
  });

  it("moves the selected Input from the settings' bottom row and deletes it (P9zw)", async () => {
    const jira = V1.sections[0].inputs[0];
    base({
      draft: {
        sections: [
          { ...V1.sections[0], inputs: [jira, { ...jira, inputKey: "url", label: "Project URL" }] },
        ],
      },
    });
    renderTab(system({ draftVersionId: 11 }));
    const settings = within(await screen.findByRole("region", { name: "설정 영역" }));
    const canvas = within(screen.getByRole("region", { name: "폼 구성 영역" }));
    const order = () =>
      canvas.getAllByRole("button", { name: /^(Jira Key|Project URL)$/ }).map((b) => b.textContent);
    expect(await settings.findByText("같은 구역 안에서 이동")).toBeVisible();
    expect(settings.getByRole("button", { name: "위로" })).toBeDisabled();
    await userEvent.click(settings.getByRole("button", { name: "아래로" }));
    expect(order()[0]).toMatch(/^Project URL/);
    expect(settings.getByRole("button", { name: "아래로" })).toBeDisabled();
    await userEvent.click(settings.getByRole("button", { name: "삭제" }));
    expect(await screen.findByRole("dialog", { name: "Jira Key 삭제" })).toBeInTheDocument();
    await clickLast("삭제");
    await waitFor(() => expect(order()).toHaveLength(1));
  });

  it("a plugin param offers this System's Inputs to put in as {{in.<key>}}", async () => {
    const checkbox = (attrKey: string, label: string, valueKind: string, sortOrder: number) => ({
      inputType: "CHECKBOX",
      attrKey,
      label,
      valueKind,
      required: false,
      multi: false,
      sortOrder,
    });
    const withPlugin: Definition = {
      sections: [
        {
          ...V1.sections[0],
          inputs: [
            ...V1.sections[0].inputs,
            {
              inputKey: "jira_ok",
              type: "CHECKBOX",
              label: "Jira 권한",
              required: false,
              attrs: [
                { key: "action_type", values: ["PLUGIN"] },
                { key: "action_key", values: ["jira_project_admin"] },
              ],
              options: [],
            },
          ],
        },
      ],
    };
    base({ draft: withPlugin });
    server.use(
      http.get(`${API}/lookups`, () =>
        HttpResponse.json({
          ...LOOKUPS,
          inputTypeAttrDefs: [
            ...LOOKUPS.inputTypeAttrDefs,
            checkbox("action_type", "Action 방식", "CODE", 1),
            checkbox("action_key", "플러그인", "TEXT", 3),
          ],
        }),
      ),
      http.get(`${API}/admin/action-plugins`, () =>
        HttpResponse.json([
          {
            key: "jira_project_admin",
            label: "Jira 프로젝트 admin 확인",
            params: [{ name: "project_key", label: "Jira 프로젝트 키", required: true }],
          },
        ]),
      ),
    );
    renderTab(system({ draftVersionId: 11 }));
    // The card names the plugin, not its key (P9zw).
    expect(
      await screen.findByText("Jira 프로젝트 admin 확인 연결 · 미리보기에서는 검증하지 않음"),
    ).toBeInTheDocument();
    await userEvent.click((await screen.findAllByText("Jira 권한", { selector: "span" }))[0]);
    await userEvent.click(
      await screen.findByRole("button", { name: "Jira 프로젝트 키에 Input 값 넣기" }),
    );
    await userEvent.click(await screen.findByText("Jira Key (jira_key)"));
    expect(screen.getByLabelText("Jira 프로젝트 키 *")).toHaveValue("{{in.jira_key}}");
  });
});

// Kept after the S8 block: a file's first test also pays the first render's warm-up (~1.7s),
// which on top of the longest flow here passed testTimeout under full-suite load.
describe("InputsTab · Input Group (P9zg)", () => {
  it("shows the Item group of an Item Input in its location (P9zk, P9zw)", async () => {
    const jira = V1.sections[0].inputs[0];
    base({
      draft: {
        sections: [
          V1.sections[0],
          {
            sectionKey: "block",
            name: "Block",
            subcatType: "BLOCK",
            minItems: 1,
            inputs: [{ ...jira, inputKey: "path", label: "Path" }],
          },
        ],
      },
    });
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(await screen.findByRole("button", { name: "Path" }));
    await userEvent.click(await screen.findByRole("button", { name: /^위치와 Input Key/ }));
    expect(await screen.findByText("Block · Item별 Input Group")).toBeInTheDocument();
  });

  it("confirms deleting an Item group with its Inputs and selects the neighboring Input", async () => {
    const jira = V1.sections[0].inputs[0];
    base({
      draft: {
        sections: [
          V1.sections[0],
          {
            sectionKey: "block",
            name: "Block",
            subcatType: "BLOCK",
            minItems: 1,
            inputs: [{ ...jira, inputKey: "path", label: "Path" }],
          },
          {
            sectionKey: "other",
            name: "Other",
            subcatType: "USER_DEFINED",
            minItems: 1,
            inputs: [{ ...jira, inputKey: "tail", label: "Tail" }],
          },
        ],
      },
    });
    renderTab(system({ draftVersionId: 11 }));
    await menuAction("Block", "삭제");
    expect(await screen.findByText("안의 Input도 함께 삭제합니다")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent("Input 1개");
    await clickLast("취소");
    expect(screen.getByRole("button", { name: "Path" })).toBeInTheDocument();
    await menuAction("Block", "삭제");
    await clickLast("삭제");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Path" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "Tail", pressed: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jira Key" })).toBeInTheDocument();
  });
  it("confirms Group deletion, keeps its Inputs at the end of Common and selects a neighbor", async () => {
    const jira = V1.sections[0].inputs[0];
    base({
      draft: {
        sections: [
          {
            ...COMMON_ONLY.sections[0],
            inputs: [
              jira,
              { ...jira, inputKey: "env", label: "Environment Path", inputGroup: "Env" },
            ],
          },
        ],
      },
    });
    const body = captureDraftSave();
    server.use(
      http.get(`${API}/admin/systems/1/dependents`, () =>
        HttpResponse.json({
          successors: [],
          references: [
            { sourceInputKey: "env", systemName: "Successor", inputKey: "path", mode: "LINK" },
          ],
        }),
      ),
    );
    renderTab(system({ draftVersionId: 11 }));
    await menuAction("Env", "삭제");
    expect(await screen.findByText("Input은 Common으로 이동합니다")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent("Input 1개");
    expect(screen.getByRole("dialog")).not.toHaveTextContent("그 연결이 끊깁니다");
    await clickLast("취소");
    expect(screen.getByRole("group", { name: "Env" })).toBeInTheDocument();
    await menuAction("Env", "삭제");
    await clickLast("삭제");
    await waitFor(() =>
      expect(screen.queryByRole("group", { name: "Env" })).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: "Environment Path", pressed: true }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));
    await waitFor(() =>
      expect(body.saved?.sections[0].inputs.map((i) => [i.inputKey, i.inputGroup ?? null])).toEqual(
        [
          ["jira_key", null],
          ["env", null],
        ],
      ),
    );
  });

  it("keeps an empty Group and unsaved edits when saving fails", async () => {
    base({ draft: V1 });
    server.use(
      http.put(`${API}/admin/systems/1/draft`, () =>
        HttpResponse.json({ code: "CONFLICT", message: "다시 시도하세요" }, { status: 409 }),
      ),
    );
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(within(await addInputGroup("QA")).getByRole("button", ADD_GROUP));
    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));
    await clickLast("저장");
    expect(await screen.findByText("다시 시도하세요")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "QA" })).toBeInTheDocument();
    expect(screen.getByText("저장하지 않은 변경")).toBeInTheDocument();
  });
  it("adds an Input Group by name, checked while typing, and an Input into it", async () => {
    base({ draft: { sections: [{ ...COMMON_ONLY.sections[0], inputs: V1.sections[0].inputs }] } });
    const body = captureDraftSave();
    renderTab(system({ draftVersionId: 11 }));
    const dialog = await addInputGroup("common");
    expect(
      within(dialog).getByText("Common은 Input Group이 없는 Input의 구역 이름이라 쓸 수 없습니다"),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", ADD_GROUP)).toBeDisabled();
    expect(within(dialog).queryByText(/한 번만 입력받는/)).not.toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText("Group 이름"));
    await userEvent.type(within(dialog).getByLabelText("Group 이름"), "Env");
    await userEvent.click(within(dialog).getByRole("button", ADD_GROUP));

    expect(await screen.findByRole("group", { name: "Env" })).toBeInTheDocument();
    // Making a Group does not go on to add an Input (P9zw).
    expect(screen.queryByRole("dialog", { name: "Input 추가" })).not.toBeInTheDocument();
    await userEvent.click(
      within(screen.getByRole("group", { name: "Env" })).getByRole("button", {
        name: "이 Group에 Input 추가",
      }),
    );
    const add = await screen.findByRole("dialog", { name: "Input 추가" });
    // Started from the Group, the dialog adds there without asking (P9zw).
    expect(within(add).getByText("이 Group의 Input으로 추가합니다.")).toBeInTheDocument();
    await userEvent.type(within(add).getByLabelText("Input 이름"), "Env Path");
    await userEvent.click(within(add).getByRole("button", ADD_INPUT));
    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));
    await waitFor(() =>
      expect(body.saved!.sections[0].inputs.map((i) => [i.inputKey, i.inputGroup ?? null])).toEqual(
        [
          ["jira_key", null],
          ["env_path", "Env"],
        ],
      ),
    );
  });

  it("asks before saving drops an Input Group without Inputs", async () => {
    base({ draft: COMMON_ONLY });
    const body = captureDraftSave();
    renderTab(system({ draftVersionId: 11 }));
    const dialog = await addInputGroup("QA");
    await userEvent.click(within(dialog).getByRole("button", ADD_GROUP));
    const question = "Input이 없는 Input Group은 저장되지 않습니다: QA";
    await userEvent.click(await screen.findByRole("button", { name: "Draft 저장" }));
    expect((await screen.findAllByText(question)).length).toBeGreaterThan(0);
    await clickLast("취소");
    // the closing animation never ends in jsdom, so the question stays in the DOM: check effects
    await new Promise((r) => setTimeout(r, 300));
    expect(body.saved).toBeUndefined();
    expect(screen.getByRole("group", { name: "QA" })).toBeInTheDocument();

    const saves = screen.queryAllByRole("button", { name: "저장" }).length;
    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "저장" })).toHaveLength(saves + 1),
    );
    await clickLast("저장"); // the newest question's
    await waitFor(() => expect(body.saved).toBeDefined());
    await waitFor(() =>
      expect(screen.queryByRole("group", { name: "QA" })).not.toBeInTheDocument(),
    );
  });

  it("an Item별 Input Group cannot be named Common", async () => {
    base({ draft: COMMON_ONLY });
    renderTab(system({ draftVersionId: 11 }));
    const dialog = await addGroup("User Defined", "COMMON");
    expect(
      within(dialog).getByText("Common은 Input Group이 없는 Input의 구역 이름이라 쓸 수 없습니다"),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", ADD_GROUP)).toBeDisabled();
  });

  it("moves an Input into an Input Group and renames the Input Group from the property panel", async () => {
    base({ draft: { sections: [{ ...COMMON_ONLY.sections[0], inputs: V1.sections[0].inputs }] } });
    const body = captureDraftSave();
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(within(await addInputGroup("Env")).getByRole("button", ADD_GROUP));
    const tree = () => within(screen.getByRole("region", { name: "폼 구성 영역" }));
    await userEvent.click(await tree().findByText("Jira Key"));
    await userEvent.click(screen.getByRole("button", { name: /^위치와 Input Key/ }));
    await userEvent.click(screen.getByLabelText("Input 위치"));
    await userEvent.click((await screen.findAllByTitle("Env")).at(-1)!);
    expect(within(tree().getByRole("group", { name: "Env" })).getByText("Jira Key")).toBeVisible();

    await userEvent.click(within(tree().getByRole("group", { name: "Env" })).getByText("Env"));
    const field = screen.getByLabelText("Group 이름");
    await userEvent.clear(field);
    await userEvent.type(field, "Environment{Enter}");
    expect(await tree().findByRole("group", { name: "Environment" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));
    await waitFor(() => expect(body.saved!.sections[0].inputs[0].inputGroup).toBe("Environment"));
  });

  it("moves an Input Group from the form editor, and the preview follows", async () => {
    const jira = V1.sections[0].inputs[0];
    base({
      draft: {
        sections: [
          {
            ...COMMON_ONLY.sections[0],
            inputs: [
              { ...jira, inputGroup: "Regression" },
              { ...jira, inputKey: "env", label: "Env", inputGroup: "Environment" },
            ],
          },
        ],
      },
    });
    renderTab(system({ draftVersionId: 11 }));
    const groups = () =>
      screen
        .getAllByRole("group")
        .map((g) => g.getAttribute("aria-label"))
        .filter((n) => n !== "Common");
    await menuAction("Environment", "위로");
    expect(groups()).toEqual(["Environment", "Regression"]);
    await switchTo("미리보기");
    expect(groups()).toEqual(["Environment", "Regression"]);
  });
});
