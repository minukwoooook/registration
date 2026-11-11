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
  await userEvent.click(within(dialog).getByRole("radio", { name: /Item마다 입력받기/ }));
  await userEvent.click(within(dialog).getByLabelText("Item Type"));
  await userEvent.click(await screen.findByTitle(typeName));
  if (name) await userEvent.type(within(dialog).getByLabelText("이름"), name);
  return dialog;
}

/** Input Group dialog: a name only. */
async function addInputGroup(name: string) {
  const dialog = await openGroup();
  await userEvent.type(within(dialog).getByLabelText("이름"), name);
  return dialog;
}

async function openGroup() {
  await userEvent.click(await screen.findByRole("button", { name: "+ 추가" }));
  await userEvent.click(screen.getByRole("button", { name: "Group 추가" }));
  return screen.findByRole("dialog", { name: "Group 추가" });
}

async function openInput() {
  await userEvent.click(await screen.findByRole("button", { name: "+ 추가" }));
  await userEvent.click(screen.getByRole("button", { name: "Input 추가" }));
  return screen.findByRole("dialog", { name: "Input 추가" });
}

async function menuAction(label: string, action: string) {
  await userEvent.click(await screen.findByRole("button", { name: `${label} 더보기` }));
  await userEvent.click(await screen.findByRole("menuitem", { name: action }));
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
    expect(await screen.findByText(/v1 · 읽기 전용/)).toBeInTheDocument();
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
    expect(await screen.findByRole("tab", { name: "편집", selected: true })).toBeVisible();
    const canvas = within(screen.getByRole("region", { name: "폼 편집 영역" }));
    expect(canvas.getByRole("button", { name: "Jira Key", pressed: true })).toBeVisible();
    const settings = within(screen.getByRole("region", { name: "설정 영역" }));
    expect(settings.getByText("Input 설정")).toBeVisible();
    expect(settings.getByLabelText("라벨")).toHaveValue("Jira Key");
    expect(screen.getByText("Input 1개")).toBeVisible();
    expect(screen.queryByLabelText("샘플 Project")).not.toBeInTheDocument();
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
    expect(screen.getByLabelText("라벨")).toHaveValue("Project URL");
  });

  it("preserves unsaved labels, selection, sample and preview values across modes", async () => {
    base({ draft: V1 });
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]),
      ),
      http.get(`${API}/projects/1/hub`, () => HttpResponse.json({ revisions: [] })),
    );
    renderTab(system({ draftVersionId: 11 }));
    const settings = within(await screen.findByRole("region", { name: "설정 영역" }));
    await userEvent.type(settings.getByLabelText("라벨"), " edited");
    await userEvent.click(screen.getByRole("tab", { name: "미리보기" }));
    expect(screen.queryByRole("region", { name: "설정 영역" })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Group 바로가기" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /위로|아래로|Input 추가/ }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("샘플 Project"));
    await userEvent.click(await screen.findByTitle("PRJ1 · A칩"));
    const preview = within(screen.getByRole("tabpanel", { name: "미리보기" }));
    await userEvent.type(await preview.findByLabelText(/Jira Key edited/), "preview-only");
    await userEvent.click(screen.getByRole("tab", { name: "편집" }));
    expect(screen.getByRole("button", { name: "Jira Key edited", pressed: true })).toBeVisible();
    expect(settings.getByLabelText("라벨")).toHaveValue("Jira Key edited");
    await userEvent.click(screen.getByRole("tab", { name: "미리보기" }));
    expect(preview.getByLabelText(/Jira Key edited/)).toHaveValue("preview-only");
    expect(preview.getByTitle("PRJ1 · A칩")).toBeVisible();
  });

  it("restores the page scroll position in compact mode when returning from PM preview", async () => {
    vi.mocked(useCompactEditor).mockReturnValue(true);
    base({ draft: V1 });
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const y = vi.spyOn(window, "scrollY", "get").mockReturnValue(640);
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(await screen.findByRole("tab", { name: "미리보기" }));
    y.mockReturnValue(0);
    await userEvent.click(screen.getByRole("tab", { name: "편집" }));
    await waitFor(() =>
      expect(scroll).toHaveBeenCalledWith({ top: 640, left: 0, behavior: "instant" }),
    );
    scroll.mockRestore();
    y.mockRestore();
  });

  it("restores the form region scroll without moving the page when returning from PM preview", async () => {
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    const canvas = await screen.findByRole("region", { name: "폼 편집 영역" });
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    canvas.scrollTop = 480;
    await userEvent.click(screen.getByRole("tab", { name: "미리보기" }));
    canvas.scrollTop = 0;
    await userEvent.click(screen.getByRole("tab", { name: "편집" }));
    await waitFor(() => expect(canvas.scrollTop).toBe(480));
    expect(screen.getByRole("button", { name: "Jira Key", pressed: true })).toBeVisible();
    expect(scroll).not.toHaveBeenCalled();
    scroll.mockRestore();
  });

  it("returns focus to the add trigger after cancelling the choice dialog with Escape", async () => {
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    const add = await screen.findByRole("button", { name: "+ 추가" });
    await userEvent.click(add);
    const dialog = await screen.findByRole("dialog", { name: "무엇을 추가할까요?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Input 추가" }));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(add).toHaveFocus());
  });

  it("shows the empty definition and Common help without a name field", async () => {
    base({ draft: COMMON_ONLY });
    renderTab(system({ draftVersionId: 11 }));
    expect(await screen.findByText("아직 Input이 없습니다")).toBeVisible();
    expect(screen.getByText("폼에서 Input이나 Group을 고르세요")).toBeVisible();
    await userEvent.click(within(await addInputGroup("Env")).getByRole("button", { name: "추가" }));
    await userEvent.click(screen.getByRole("button", { name: "Common" }));
    const settings = within(screen.getByRole("region", { name: "설정 영역" }));
    expect(settings.getByText("Input Group이 없는 공통 Input입니다")).toBeVisible();
    expect(settings.queryByLabelText("이름")).not.toBeInTheDocument();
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
    await userEvent.type(within(drawer).getByLabelText("라벨"), " changed");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(selected).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(selected).toHaveFocus());
    await userEvent.click(selected);
    expect(await screen.findByRole("dialog", { name: "Jira Key changed 설정" })).toBeVisible();
    expect(within(screen.getByRole("dialog")).getByLabelText("라벨")).toHaveValue(
      "Jira Key changed",
    );
  });

  it("keeps edits and selection when switching between the side panel and Drawer", async () => {
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    const settings = within(await screen.findByRole("region", { name: "설정 영역" }));
    vi.mocked(useCompactEditor).mockReturnValue(true);
    await userEvent.type(settings.getByLabelText("라벨"), "!");
    expect(screen.queryByRole("region", { name: "설정 영역" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Jira Key!", pressed: true }));
    const drawer = within(await screen.findByRole("dialog", { name: "Jira Key! 설정" }));
    vi.mocked(useCompactEditor).mockReturnValue(false);
    await userEvent.type(drawer.getByLabelText("라벨"), "?");
    const wide = within(await screen.findByRole("region", { name: "설정 영역" }));
    expect(wide.getByLabelText("라벨")).toHaveValue("Jira Key!?");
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
    await userEvent.type(within(dialog).getByLabelText("라벨"), "Spec Path");
    expect(within(dialog).getByLabelText("Input Key")).toHaveValue("spec_path");
    expect(within(dialog).getByText(":in_spec_path")).toBeInTheDocument();
    expect(within(dialog).getByText("INPUT_KEY = 'spec_path'")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));

    expect(screen.getByText("저장 안 됨")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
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
    expect(await screen.findByText("저장됨")).toBeInTheDocument();
    expect(screen.getByText("변경 1건")).toBeInTheDocument();
  });

  it("adds a listed Item group without a name; from then on the tree shows Sections", async () => {
    base({ draft: COMMON_ONLY });
    const body = captureDraftSave();
    renderTab(system({ draftVersionId: 11 }));
    const dialog = await addGroup("Block");
    expect(within(dialog).queryByLabelText("이름")).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
    expect(await screen.findByRole("group", { name: "Block" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Common" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "저장" }));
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
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));

    await userEvent.click(screen.getByRole("button", { name: "저장" }));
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
    await userEvent.type(within(dialog).getByLabelText("라벨"), "Spec");
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /^Input Key/ }));
    await userEvent.type(screen.getByLabelText("라벨"), " Path");
    expect(screen.getByLabelText("Input Key")).toHaveValue("spec_path");
    await userEvent.type(screen.getByLabelText("Input Key"), "s");
    await userEvent.type(screen.getByLabelText("라벨"), " X");
    expect(screen.getByLabelText("Input Key")).toHaveValue("spec_paths");
  });

  it("a P System cannot pick an Item Type that needs a Revision", async () => {
    base({ draft: COMMON_ONLY });
    renderTab(system({ scope: "P", draftVersionId: 11 }));
    const dialog = await openGroup();
    await userEvent.click(within(dialog).getByRole("radio", { name: /Item마다 입력받기/ }));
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
    await userEvent.type(screen.getByLabelText("라벨"), "!");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(
      await screen.findByText("common › jira_key: 발행된 Input의 타입은 바꿀 수 없음"),
    ).toBeInTheDocument();
    expect(screen.getByText("오류")).toBeInTheDocument();
    expect(screen.getByText("저장 안 됨")).toBeInTheDocument();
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
      await userEvent.click(screen.getByRole("button", { name: "버전 발행" }));
      const link = await screen.findByRole("button", {
        name: "common › os: 예제에서 바꿀 곳: <YOUR_TABLE>",
      });
      await userEvent.click(link);
      expect(screen.getByRole("button", { name: "OS", pressed: true })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^값 규칙/ })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      expect(await screen.findByRole("dialog", { name: "OS · 옵션 쿼리" })).toBeInTheDocument();
    });

    it("opens the settings Drawer first on a narrow screen", async () => {
      vi.mocked(useCompactEditor).mockReturnValue(true);
      base({ draft: OS });
      refusePublish();
      renderTab(system({ draftVersionId: 11 }));
      await screen.findByRole("button", { name: "Jira Key", pressed: true });
      await userEvent.click(screen.getByRole("button", { name: "버전 발행" }));
      await userEvent.click(
        await screen.findByRole("button", { name: "common › os: 예제에서 바꿀 곳: <YOUR_TABLE>" }),
      );
      // Both dialogs are open; their accessible names collide in tests (one aria-labelledby id).
      expect(await screen.findByText("OS 설정", { selector: ".ant-drawer-title" })).toBeVisible();
      expect(
        await screen.findByText("OS · 옵션 쿼리", { selector: ".ant-modal-title" }),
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
    await userEvent.type(within(dialog).getByLabelText("라벨"), "Mode");
    await userEvent.clear(within(dialog).getByLabelText("Input Key"));
    await userEvent.type(within(dialog).getByLabelText("Input Key"), "dd");
    await userEvent.type(within(dialog).getByLabelText("라벨"), " Name"); // the edited key stays
    expect(within(dialog).getByLabelText("Input Key")).toHaveValue("dd");
    await userEvent.click(within(dialog).getByLabelText("타입"));
    await userEvent.click(await screen.findByTitle("Dropdown"));
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));

    await userEvent.click(screen.getByLabelText("옵션 출처"));
    await userEvent.click(await screen.findByTitle("쿼리"));
    // The SQL box starts with the example; the ADMIN replaces it in the SQL dialog (P9zk).
    await userEvent.click(screen.getByRole("button", { name: "SQL 편집 · 테스트" }));
    const sqlDialog = await screen.findByRole("dialog", { name: "Mode Name · 옵션 쿼리" });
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
    await userEvent.click(screen.getByRole("button", { name: "저장" }));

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
    await userEvent.type(screen.getByLabelText("라벨"), "!");
    await userEvent.click(screen.getByRole("button", { name: "버전 발행" }));
    const done = await screen.findByRole("dialog", { name: "v2를 발행했습니다" });
    expect(
      within(done).getByText(
        "common › jira_key: 필수인데 원본 JIRA.out_path가 선행에서 필수가 아닙니다",
      ),
    ).toBeInTheDocument();
    expect(calls).toEqual(["PUT", "PUBLISH"]);
    await userEvent.click(screen.getByRole("button", { name: "확인" }));
    expect(onPublished).toHaveBeenCalled();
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
    await userEvent.click(await screen.findByRole("button", { name: "버전 발행" }));
    await screen.findByRole("dialog", { name: "v2를 발행했습니다" });
    await waitFor(
      async () => {
        await userEvent.click(screen.getAllByRole("button", { name: "확인" }).at(-1)!);
      },
      { timeout: 5000 },
    );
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
    await userEvent.clear(screen.getByLabelText("라벨"));
    await userEvent.type(screen.getByLabelText("라벨"), "Jira Project Key");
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
    expect(await screen.findByText("저장됨")).toBeInTheDocument();
    await userEvent.click(screen.getByText("발행 버전 v1"));
    expect(await screen.findByText(/v1 · 읽기 전용/)).toBeInTheDocument();
    await userEvent.click(await screen.findByText("Jira Key", { selector: "span" }));
    await userEvent.type(screen.getByLabelText("라벨"), "!");
    await userEvent.click(screen.getByRole("button", { name: "표시 정보 저장" }));
    await waitFor(() => expect(patched).toBe(true));
    await userEvent.click(screen.getByText("Draft"));
    expect(await screen.findByText("저장됨")).toBeInTheDocument();
  });

  it("cannot switch views while the Draft has unsaved edits", async () => {
    base({ draft: V1 });
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(await screen.findByText("Jira Key", { selector: "span" }));
    await userEvent.type(screen.getByLabelText("라벨"), "!");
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
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(box.saved?.sections[0].inputs[0].reuse).toEqual({
        mode: "LINK",
        systemCode: "JIRA",
        inputKey: "out_path",
      }),
    );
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
  it("shows the Item group of an Item Input as its read-only 소속 (P9zk)", async () => {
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
    expect(await screen.findByLabelText("소속")).toHaveValue("Block");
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
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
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
    await userEvent.click(within(await addInputGroup("QA")).getByRole("button", { name: "추가" }));
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await clickLast("저장");
    expect(await screen.findByText("다시 시도하세요")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "QA" })).toBeInTheDocument();
    expect(screen.getByText("저장 안 됨")).toBeInTheDocument();
  });
  it("adds an Input Group by name, checked while typing, and an Input into it", async () => {
    base({ draft: { sections: [{ ...COMMON_ONLY.sections[0], inputs: V1.sections[0].inputs }] } });
    const body = captureDraftSave();
    renderTab(system({ draftVersionId: 11 }));
    const dialog = await addInputGroup("common");
    expect(
      within(dialog).getByText("Common은 Input Group이 없는 Input의 구역 이름이라 쓸 수 없습니다"),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "추가" })).toBeDisabled();
    expect(within(dialog).queryByText(/한 번만 입력받는/)).not.toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText("이름"));
    await userEvent.type(within(dialog).getByLabelText("이름"), "Env");
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));

    expect(await screen.findByRole("group", { name: "Env" })).toBeInTheDocument();
    await userEvent.click(
      within(screen.getByRole("group", { name: "Env" })).getByRole("button", {
        name: "첫 Input 추가",
      }),
    );
    const add = await screen.findByRole("dialog", { name: "Input 추가" });
    await userEvent.type(within(add).getByLabelText("라벨"), "Env Path");
    await userEvent.click(within(add).getByRole("button", { name: "추가" }));
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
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
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
    const question = "Input이 없는 Input Group은 저장되지 않습니다: QA";
    await userEvent.click(await screen.findByRole("button", { name: "저장" }));
    expect((await screen.findAllByText(question)).length).toBeGreaterThan(0);
    await clickLast("취소");
    // the closing animation never ends in jsdom, so the question stays in the DOM: check effects
    await new Promise((r) => setTimeout(r, 300));
    expect(body.saved).toBeUndefined();
    expect(screen.getByRole("group", { name: "QA" })).toBeInTheDocument();

    const saves = screen.getAllByRole("button", { name: "저장" }).length;
    await userEvent.click(screen.getAllByRole("button", { name: "저장" })[0]); // the Draft bar's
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
    expect(within(dialog).getByRole("button", { name: "추가" })).toBeDisabled();
  });

  it("moves an Input into an Input Group and renames the Input Group from the property panel", async () => {
    base({ draft: { sections: [{ ...COMMON_ONLY.sections[0], inputs: V1.sections[0].inputs }] } });
    const body = captureDraftSave();
    renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(within(await addInputGroup("Env")).getByRole("button", { name: "추가" }));
    const tree = () => within(screen.getByRole("region", { name: "폼 편집 영역" }));
    await userEvent.click(await tree().findByText("Jira Key"));
    await userEvent.click(screen.getByLabelText("Input Group"));
    await userEvent.click((await screen.findAllByTitle("Env")).at(-1)!);
    expect(within(tree().getByRole("group", { name: "Env" })).getByText("Jira Key")).toBeVisible();

    await userEvent.click(within(tree().getByRole("group", { name: "Env" })).getByText("Env"));
    const field = screen.getByLabelText("Input Group 이름");
    await userEvent.clear(field);
    await userEvent.type(field, "Environment{Enter}");
    expect(await tree().findByRole("group", { name: "Environment" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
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
    await userEvent.click(screen.getByRole("tab", { name: "미리보기" }));
    expect(groups()).toEqual(["Environment", "Regression"]);
  });
});
