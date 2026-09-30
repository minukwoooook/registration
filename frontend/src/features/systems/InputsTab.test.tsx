import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { Definition, Lookups, SystemInfo, VersionDefinition } from "../../api/types";
import { server } from "../../mocks/server";
import { API, newQueryClient } from "../../test/render";
import { InputsTab } from "./InputsTab";

const LOOKUPS: Lookups = {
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
  ],
  inputTypeAttrDefs: [
    {
      inputType: "TEXT",
      attrKey: "regex",
      label: "정규식",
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
  description: null,
  scope: "PR",
  use: true,
  owners: [],
  latestVersionId: 10,
  latestVersionNo: 1,
  draftVersionId: null,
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
  ...defn,
  ...over,
});

function base({ draft }: { draft: Definition | null }) {
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/admin/queries`, () =>
      HttpResponse.json([
        { id: 88, purpose: "OPTION", sqlText: "SELECT 'x' VALUE, 'x' LABEL FROM DUAL" },
      ]),
    ),
    http.get(`${API}/admin/versions/10`, () => HttpResponse.json(version(V1, {}))),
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

async function addTextInput(sectionKey: string, key: string, label: string) {
  await userEvent.click(screen.getByRole("button", { name: `${sectionKey}에 Input 추가` }));
  const dialog = await screen.findByRole("dialog", { name: "Input 추가" });
  await userEvent.type(within(dialog).getByLabelText("Input Key"), key);
  await userEvent.type(within(dialog).getByLabelText("라벨"), label);
  await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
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
    expect(screen.queryByRole("button", { name: "Section 추가" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "편집 시작" }));
    await waitFor(() => expect(posted).toBe(true));
    expect(onChanged).toHaveBeenCalled();
  });

  it("adds a section and an input, and saves the whole Draft", async () => {
    base({ draft: { sections: [] } });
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
    await userEvent.click(await screen.findByRole("button", { name: "Section 추가" }));
    const dialog = await screen.findByRole("dialog", { name: "Section 추가" });
    await userEvent.type(within(dialog).getByLabelText("Section Key"), "common");
    await userEvent.type(within(dialog).getByLabelText("이름"), "공통");
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
    await addTextInput("common", "spec_path", "Spec 경로");

    expect(screen.getByText("저장 안 됨")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(body).toEqual({
        sections: [
          {
            sectionKey: "common",
            name: "공통",
            subcatType: null,
            minItems: 0,
            inputs: [
              {
                inputKey: "spec_path",
                type: "TEXT",
                label: "Spec 경로",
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
    await userEvent.click(await screen.findByRole("button", { name: "common에 Input 추가" }));
    const dialog = await screen.findByRole("dialog", { name: "Input 추가" });
    await userEvent.type(within(dialog).getByLabelText("Input Key"), "dd");
    await userEvent.click(within(dialog).getByLabelText("타입"));
    await userEvent.click(await screen.findByTitle("Dropdown"));
    await userEvent.type(within(dialog).getByLabelText("라벨"), "DD");
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));

    await userEvent.click(screen.getByLabelText("옵션 출처"));
    await userEvent.click(await screen.findByTitle("쿼리"));
    await userEvent.click(screen.getByLabelText("SQL"));
    await userEvent.paste("SELECT 1 VALUE, 1 LABEL FROM DUAL");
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
        });
      }),
    );
    const { onPublished } = renderTab(system({ draftVersionId: 11 }));
    await userEvent.click(await screen.findByText("Jira Key", { selector: "span" }));
    await userEvent.type(screen.getByLabelText("라벨"), "!");
    await userEvent.click(screen.getByRole("button", { name: "버전 발행" }));
    expect(await screen.findByRole("dialog", { name: "v2를 발행했습니다" })).toBeInTheDocument();
    expect(calls).toEqual(["PUT", "PUBLISH"]);
    await userEvent.click(screen.getByRole("button", { name: "확인" }));
    expect(onPublished).toHaveBeenCalled();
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
});
