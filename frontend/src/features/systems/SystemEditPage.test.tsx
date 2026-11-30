import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { server } from "../../mocks/server";
import { ADMIN_ME, API, meHandler, newQueryClient } from "../../test/render";
import { SystemEditPage } from "./SystemEditPage";

vi.mock("./useCompactEditor", () => ({ useCompactEditor: vi.fn(() => false) }));
const SYS = {
  id: 1,
  systemCode: "BUSCFG",
  systemName: "Bus Config",
  description: null,
  scope: "PR",
  use: true,
  owners: [],
  latestVersionId: null,
  latestVersionNo: null,
  draftVersionId: 3,
  healthCheck: false,
  registrations: { ongoing: 2, total: 3 },
  sync: { use: false, stopped: false, unresolvedFailures: 0 },
  updatedBy: "adm01",
  updatedAt: "2026-09-29T00:00:00",
};

/** The Sync tab's requests: Sync not used, no statements yet. */
function syncMocks() {
  server.use(
    http.get(`${API}/admin/systems/1/sync-query`, () =>
      HttpResponse.json({
        use: false,
        statements: [],
        problems: [],
        stop: null,
        updatedBy: null,
        updatedAt: null,
      }),
    ),
    http.get(`${API}/admin/systems/1/draft`, () => HttpResponse.json({ sections: [] })),
    http.get(`${API}/admin/systems/1/sync-query/binds`, () =>
      HttpResponse.json({ registrationId: null, binds: [], items: {} }),
    ),
    http.get(`${API}/projects`, () => HttpResponse.json([])),
    http.get(`${API}/admin/systems/1/sync-states`, () =>
      HttpResponse.json({ counts: { all: 0, fail: 0 }, entries: [], nextCursor: null }),
    ),
    http.get(`${API}/admin/systems/1/sync-query/history`, () =>
      HttpResponse.json({ entries: [], nextCursor: null }),
    ),
  );
}

/** The Input definition tab's requests: a Draft (version 3) with one Text Input. */
function inputsMocks() {
  server.use(
    meHandler(ADMIN_ME),
    http.get(`${API}/lookups`, () =>
      HttpResponse.json({
        systems: [],
        systemGroups: [],
        productTypes: [],
        codes: { INPUT_TYPE: [{ code: "TEXT", name: "Text" }] },
        subcatTypes: [],
        inputTypeAttrDefs: [],
        projectAttrDefs: [],
        teams: [],
      }),
    ),
    http.get(`${API}/admin/queries`, () => HttpResponse.json([])),
    http.get(`${API}/admin/systems/1/dependents`, () =>
      HttpResponse.json({ successors: [], references: [] }),
    ),
    http.get(`${API}/admin/systems/1/predecessors`, () => HttpResponse.json({ predecessors: [] })),
    http.get(`${API}/admin/systems`, () => HttpResponse.json([SYS])),
    http.get(`${API}/admin/systems/1/draft`, () =>
      HttpResponse.json({
        versionId: 3,
        systemId: 1,
        versionNo: null,
        state: "DRAFT",
        changes: [],
        warnings: [],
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
                required: false,
                attrs: [],
                options: [],
              },
            ],
          },
        ],
      }),
    ),
  );
}

function setup(path: string, system: () => object = () => SYS) {
  server.use(
    http.get(`${API}/admin/systems/1`, () => HttpResponse.json(system())),
    http.get(`${API}/admin/systems/1/versions`, () => HttpResponse.json([])),
  );
  const router = createMemoryRouter(
    [
      { path: "/admin/systems/:sid", element: <SystemEditPage /> },
      { path: "/admin/systems", element: <p>목록 화면</p> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

describe("SystemEditPage (S8)", () => {
  it("a narrow header wraps as a whole instead of squeezing the System name (style.md → 반응형)", async () => {
    setup("/admin/systems/1");
    const title = await screen.findByRole("heading", { name: "Bus Config" });
    expect(title.parentElement).toHaveClass("reg-card-head");
  });

  it("shows the system header and the tabs, starting on basic info", async () => {
    setup("/admin/systems/1");
    expect(await screen.findByText("Bus Config")).toBeInTheDocument();
    expect(screen.getByText("BUSCFG")).toBeInTheDocument();
    const head = screen.getByRole("heading", { name: "Bus Config" }).parentElement!;
    expect(within(head).getByText("PR")).toBeInTheDocument();
    // An unpublished System: an orange state tag, and nobody can use it yet (P9zx).
    expect(screen.getByText("미발행")).toBeInTheDocument();
    expect(
      screen.getByText("담당 없음 · 등록 3 · 아직 사용자가 사용할 수 없습니다"),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "기본 정보", selected: true })).toBeInTheDocument();
    for (const name of [
      "입력 정의",
      "선후행 · 연결",
      "기본 적용 · 알람",
      "상태 체크",
      "Sync",
      "버전 · 일괄 적용",
      "PIVOT SQL",
    ]) {
      expect(screen.getByRole("tab", { name })).toBeInTheDocument();
    }
  });

  it("shows a published System's version, group and stopped use in the header (P9zx)", async () => {
    setup("/admin/systems/1", () => ({
      ...SYS,
      systemGroup: "Infra",
      latestVersionId: 10,
      latestVersionNo: 2,
      use: false,
      owners: [{ userId: "adm01", name: "박서연" }],
    }));
    expect(await screen.findByText("발행 v2")).toBeInTheDocument();
    expect(screen.getByText("담당 박서연 · 등록 3 · Infra · 사용 중지")).toBeInTheDocument();
    expect(screen.queryByText("미발행")).not.toBeInTheDocument();
  });

  it("after the first publish, shows the published form from the versions tab (P9zx)", async () => {
    inputsMocks();
    const router = setup("/admin/systems/1", () => ({
      ...SYS,
      latestVersionId: 10,
      latestVersionNo: 1,
      draftVersionId: null,
    }));
    server.use(
      http.get(`${API}/admin/systems/1/versions`, () =>
        HttpResponse.json([
          {
            versionId: 10,
            versionNo: 1,
            state: "PUBLISHED",
            note: null,
            publishedBy: "adm01",
            publishedAt: "2026-11-12T10:00:00",
            registrationCount: 0,
          },
        ]),
      ),
      http.get(`${API}/admin/systems/1/draft`, () =>
        HttpResponse.json({ code: "NOT_FOUND", message: "x", fields: [] }, { status: 404 }),
      ),
      http.get(`${API}/admin/versions/10`, () =>
        HttpResponse.json({
          versionId: 10,
          systemId: 1,
          versionNo: 1,
          state: "PUBLISHED",
          changes: [],
          warnings: [],
          sections: [
            {
              sectionKey: "common",
              name: "Common",
              subcatType: null,
              minItems: 0,
              inputs: [
                {
                  inputKey: "memo",
                  type: "TEXT",
                  label: "메모",
                  required: false,
                  attrs: [],
                  options: [],
                },
              ],
            },
          ],
        }),
      ),
    );
    await screen.findByRole("heading", { name: "Bus Config" });
    // InputsTab publishes v1 and moves here with this state.
    await router.navigate("/admin/systems/1?tab=versions", { state: { firstPublished: true } });
    expect(await screen.findByText("첫 폼을 v1으로 발행했습니다")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "발행한 폼 확인" }));
    expect(
      await screen.findByRole("tab", { name: "입력 정의", selected: true }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("radio", { name: /미리보기/, checked: true }),
    ).toBeInTheDocument();

    // Coming back to the tab later shows no first-publish box.
    await userEvent.click(screen.getByRole("tab", { name: "버전 · 일괄 적용" }));
    await screen.findByRole("tab", { name: "버전 · 일괄 적용", selected: true });
    expect(screen.queryByText("첫 폼을 v1으로 발행했습니다")).not.toBeInTheDocument();
  });

  it("keeps the tab in the URL", async () => {
    const router = setup("/admin/systems/1?tab=versions");
    expect(
      await screen.findByRole("tab", { name: "버전 · 일괄 적용", selected: true }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "기본 정보" }));
    expect(router.state.location.search).toBe("?tab=basic");
  });

  it("marks the Sync tab while its settings are unsaved, without asking on a tab change (P9zv)", async () => {
    syncMocks();
    setup("/admin/systems/1?tab=sync");
    await userEvent.click(await screen.findByRole("button", { name: "+ 문장 추가" }));
    await userEvent.type(screen.getByLabelText("문장 1 SQL"), "DELETE FROM T");
    const syncTab = () => screen.getByRole("tab", { name: /^Sync/ });
    expect(within(syncTab()).getByLabelText("저장하지 않은 변경")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "PIVOT SQL" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(syncTab());
    expect(screen.getByLabelText("문장 1 SQL")).toHaveValue("DELETE FROM T");
  });

  it("puts the Sync tab right after the Health Check tab (P9zo)", async () => {
    syncMocks();
    setup("/admin/systems/1?tab=sync");
    expect(await screen.findByText("Sync Query")).toBeInTheDocument();
    const names = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(names.indexOf("Sync")).toBe(names.indexOf("상태 체크") + 1);
  });

  it("shows the PIVOT SQL tab", async () => {
    setup("/admin/systems/1?tab=pivot");
    expect(await screen.findByText("발행된 버전이 없습니다")).toBeInTheDocument();
  });

  it("keeps an unsaved basic-info edit across a tab change (P9zv)", async () => {
    setup("/admin/systems/1");
    await userEvent.type(await screen.findByLabelText("설명 · 선택"), "새 설명");
    await userEvent.click(screen.getByRole("tab", { name: "버전 · 일괄 적용" }));
    await userEvent.click(screen.getByRole("tab", { name: /^기본 정보/ }));
    expect(screen.getByLabelText("설명 · 선택")).toHaveValue("새 설명");
  });

  it("marks the basic-info tab while it has unsaved changes, until it is saved (P9zv)", async () => {
    let saved = { ...SYS, systemGroup: "Board" };
    setup("/admin/systems/1", () => saved);
    server.use(
      http.patch(`${API}/admin/systems/1`, async ({ request }) => {
        const body = (await request.json()) as object;
        saved = { ...saved, ...body, updatedAt: "2026-09-30T00:00:00" };
        return HttpResponse.json(saved);
      }),
    );
    const basic = () => screen.getByRole("tab", { name: /^기본 정보/ });
    expect(await screen.findByDisplayValue("Board")).toBeInTheDocument();
    expect(within(basic()).queryByLabelText("저장하지 않은 변경")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("설명 · 선택"), "새 설명");
    expect(within(basic()).getByLabelText("저장하지 않은 변경")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "기본 정보 저장" }));
    expect(
      await screen.findByText("기본 정보를 저장했습니다. Input Draft는 별도로 저장합니다."),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(within(basic()).queryByLabelText("저장하지 않은 변경")).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText("설명 · 선택")).toHaveValue("새 설명");
  });

  it("warns before leaving the page with unsaved basic info (P9zv)", async () => {
    const router = setup("/admin/systems/1");
    await userEvent.type(await screen.findByLabelText("설명 · 선택"), "새 설명");
    await userEvent.click(screen.getByRole("link", { name: "System 목록으로 이동" }));
    await waitFor(
      async () => {
        await userEvent.click(screen.getAllByRole("button", { name: "Keep editing" }).at(-1)!);
      },
      { timeout: 5000 },
    );
    expect(router.state.location.pathname).toBe("/admin/systems/1");
    expect(screen.getByLabelText("설명 · 선택")).toHaveValue("새 설명");
  });

  it("keeps the Input Draft edits and their mark while basic info is edited and saved (P9zv)", async () => {
    let saved = { ...SYS, systemGroup: "Board" };
    inputsMocks();
    server.use(
      http.patch(`${API}/admin/systems/1`, async ({ request }) => {
        saved = { ...saved, ...((await request.json()) as object), updatedAt: "2026-09-30" };
        return HttpResponse.json(saved);
      }),
    );
    setup("/admin/systems/1?tab=inputs", () => saved);
    const settings = within(await screen.findByRole("region", { name: "설정 영역" }));
    await userEvent.type(settings.getByLabelText("Input 이름"), " edited");
    const inputsTab = () => screen.getByRole("tab", { name: /^입력 정의/ });
    expect(within(inputsTab()).getByLabelText("저장하지 않은 변경")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: /^기본 정보/ }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const basic = within(screen.getByRole("tabpanel", { name: /^기본 정보/ }));
    await userEvent.type(basic.getByLabelText("설명 · 선택"), "새 설명");
    await userEvent.click(basic.getByRole("button", { name: "기본 정보 저장" }));
    await waitFor(() =>
      expect(
        within(screen.getByRole("tab", { name: /^기본 정보/ })).queryByLabelText(
          "저장하지 않은 변경",
        ),
      ).not.toBeInTheDocument(),
    );
    expect(saved.description).toBe("새 설명");

    await userEvent.click(inputsTab());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(settings.getByLabelText("Input 이름")).toHaveValue("Jira Key edited");
    expect(screen.getByRole("button", { name: "Jira Key edited", pressed: true })).toBeVisible();
    expect(within(inputsTab()).getByLabelText("저장하지 않은 변경")).toBeInTheDocument();
  });

  it("loads the tabs without edits to keep afresh each time they are shown (P9zv)", async () => {
    let loads = 0;
    setup("/admin/systems/1?tab=pivot");
    server.use(
      http.get(`${API}/admin/systems/1/versions`, () => {
        loads += 1;
        return HttpResponse.json([]);
      }),
    );
    expect(await screen.findByText("발행된 버전이 없습니다")).toBeInTheDocument();
    const first = loads;
    await userEvent.click(screen.getByRole("tab", { name: /^기본 정보/ }));
    await userEvent.click(screen.getByRole("tab", { name: "PIVOT SQL" }));
    await waitFor(() => expect(loads).toBeGreaterThan(first));
  });

  it("goes back to the list", async () => {
    setup("/admin/systems/1");
    await userEvent.click(await screen.findByRole("link", { name: "System 목록으로 이동" }));
    expect(await screen.findByText("목록 화면")).toBeInTheDocument();
  });
});
