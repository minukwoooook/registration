import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import type { Form, Hub, RegistrationPlan, SystemCandidate } from "../../api/types";
import { server } from "../../mocks/server";
import { CARD, LOOKUPS, PRED } from "../../test/projectFixtures";
import { API, newQueryClient } from "../../test/render";
import { SystemAddPage } from "./SystemAddPage";

const HUB: Hub = {
  project: { ...CARD, id: 1 },
  revisions: [
    { id: 5, name: "EVT1", milestones: [] },
    { id: 6, name: "EVT2", milestones: [] },
  ],
  commonSystems: [],
  revisionMatrix: [],
  recommendedOnly: [],
};

const CANDIDATES: SystemCandidate[] = [
  {
    systemId: 3,
    code: "BUSCFG",
    name: "Bus Config",
    description: "Bus 설정",
    scope: "PR",
    group: "Infra",
    ownerNames: ["김하늘"],
    registrationId: null,
    status: null,
    mine: true,
    recommend: [],
    predecessors: [],
  },
  {
    systemId: 4,
    code: "JIRA",
    name: "Jira",
    description: null,
    scope: "P",
    group: null,
    ownerNames: [],
    registrationId: 20,
    status: "IN_PROGRESS",
    mine: false,
    recommend: [],
    predecessors: [],
  },
];

// Recommended by an alarm, with one predecessor registered (INCOMPLETE) and one not (P7).
const PERF: SystemCandidate = {
  systemId: 7,
  code: "PERF",
  name: "Perf",
  description: "성능 측정 자동화",
  scope: "PR",
  group: "Perf",
  ownerNames: ["이준서"],
  registrationId: null,
  status: null,
  mine: false,
  recommend: [
    {
      kind: "ALARM_DUE",
      milestone: "ML2",
      milestoneDate: "2026-05-15",
      daysLeft: 14,
      successors: [],
    },
  ],
  daysLeft: 14,
  predecessors: [
    {
      ...PRED,
      systemId: 3,
      name: "DVFS",
      registrationId: 31,
      status: "INCOMPLETE",
      missingCount: 1,
    },
    {
      ...PRED,
      systemId: 9,
      name: "TraceX",
      registrationId: null,
      status: null,
      missingCount: null,
    },
  ],
};

const NEW_FORM: Form = {
  registration: null,
  versionId: 12,
  predecessors: [],
  linkIssues: [],
  sections: [
    {
      sectionKey: "common",
      name: "공통",
      subcatType: null,
      minItems: 0,
      inputs: [
        {
          inputKey: "a",
          type: "TEXT",
          label: "A 값",
          required: true,
          attrs: [],
          options: [],
          dependsOn: [],
        },
      ],
    },
  ],
  items: [],
  values: [],
  missing: [],
};

// A plan with no predecessors: just the picked System (POST /registration-plans).
const targetOnly = http.post(`${API}/registration-plans`, async ({ request }) => {
  const b = (await request.json()) as { systemId: number; revisionId: number | null };
  return HttpResponse.json({
    steps: [{ systemId: b.systemId, systemName: "-", scope: "PR", revisionId: b.revisionId }],
    unavailable: [],
    noRevision: [],
  });
});

function show(path: string, candidates = CANDIDATES) {
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/projects/1/hub`, () => HttpResponse.json(HUB)),
    http.get(`${API}/projects/1/system-candidates`, () => HttpResponse.json(candidates)),
    targetOnly,
  );
  const router = createMemoryRouter(
    [
      { path: "/projects/:pid/systems/new", element: <SystemAddPage /> },
      { path: "/registrations/:regId", element: <p>입력 화면</p> },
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

describe("SystemAddPage (S4)", () => {
  it("starts on 전체 with recommend reasons in the status column; 추천 shows only those", async () => {
    show("/projects/1/systems/new?revision=5", [...CANDIDATES, PERF]);
    const row = (await screen.findByRole("radio", { name: "Perf 선택" })).closest("tr")!;
    // no cards, no side panel, no 내가 담당 (screens.md → S4)
    expect(screen.queryByRole("region", { name: "추천 System" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "선택한 System" })).not.toBeInTheDocument();
    expect(screen.queryByText(/내가 담당/)).not.toBeInTheDocument();
    expect(screen.getByText("Jira")).toBeInTheDocument();
    expect(within(row).getByText("추가 전")).toBeInTheDocument();
    // the alarm as a dated sentence; the Revision is already chosen on this screen
    expect(within(row).getByText("ML2(26-05-15)까지 추가 필요 · 14일 남음")).toHaveStyle({
      color: "#a85524",
    });
    expect(row).not.toHaveTextContent("알람 ML2");
    expect(within(row).getByText("DVFS, TraceX")).toBeInTheDocument();
    expect(screen.getByText("전체 3개 중 3개 표시")).toBeInTheDocument();

    await userEvent.click(screen.getByTitle("추천 1"));
    expect(screen.queryByText("Jira")).not.toBeInTheDocument();
    expect(screen.queryByText("Bus Config")).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Perf 선택" })).toBeInTheDocument();
    expect(screen.getByText("전체 3개 중 1개 표시")).toBeInTheDocument();
    await userEvent.click(screen.getByTitle("전체 3"));
    expect(screen.getByText("Jira")).toBeInTheDocument();
  });

  it("recommends a missing predecessor of a registered successor in the status column", async () => {
    const trace: SystemCandidate = {
      ...PERF,
      systemId: 15,
      name: "TraceX",
      predecessors: [],
      daysLeft: null,
      recommend: [{ kind: "PREDECESSOR_OF_REGISTERED", successors: ["Perf"] }],
    };
    show("/projects/1/systems/new?revision=5", [...CANDIDATES, trace]);
    const row = (await screen.findByRole("radio", { name: "TraceX 선택" })).closest("tr")!;
    expect(within(row).getByText("Perf의 선행 시스템")).toBeInTheDocument();
  });

  it("starts on 전체 when nothing is recommended", async () => {
    show("/projects/1/systems/new");
    await screen.findByText("Jira");
    expect(screen.getByTitle("추천 0")).toBeInTheDocument();
    expect(screen.getByText("Bus Config")).toBeInTheDocument();
  });

  it("at 820px keeps cells on one line: the table scrolls, header rows wrap (style.md → 반응형)", async () => {
    show("/projects/1/systems/new");
    await screen.findByText("Jira");
    expect(screen.getByRole("table")).toHaveStyle({ width: "max-content" });
    expect(screen.getByRole("heading", { name: "System 추가" }).parentElement).toHaveClass(
      "reg-card-head",
    );
  });

  it("lists Systems with description and owners; a registered one is dim and opens its S5", async () => {
    const router = show("/projects/1/systems/new");
    const jira = (await screen.findByText("Jira")).closest("tr")!;
    expect(within(jira).getByText("등록 완료")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "상태" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "System · 설명" })).toBeInTheDocument();
    expect(within(jira).queryByRole("radio")).not.toBeInTheDocument();
    const bus = screen.getByText("Bus Config").closest("tr")!;
    expect(within(bus).getByText("Bus 설정")).toBeInTheDocument();
    expect(within(bus).getByText("김하늘")).toBeInTheDocument();
    expect(within(bus).getByRole("radio", { name: "Bus Config 선택" })).toBeInTheDocument();
    await userEvent.click(jira);
    expect(await screen.findByText("입력 화면")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/registrations/20");
  });

  it("filters by name and Scope, and says when nothing matches", async () => {
    show("/projects/1/systems/new");
    await screen.findByText("Jira");
    await userEvent.type(screen.getByLabelText("System 이름 검색"), "bus");
    expect(screen.queryByText("Jira")).not.toBeInTheDocument();
    expect(screen.getByText("전체 2개 중 1개 표시")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("System 이름 검색"));
    await userEvent.click(screen.getByLabelText("추가 단위"));
    await userEvent.click(await screen.findByTitle("Project 공통"));
    expect(screen.queryByText("Bus Config")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("System 이름 검색"), "bus");
    expect(screen.getByText("조건에 맞는 System이 없습니다")).toBeInTheDocument();
    expect(
      screen.getByText("System 이름이나 추가 단위·그룹 필터를 바꿔보세요."),
    ).toBeInTheDocument();
  });

  it("shows the System Group in the table and filters the whole list by it", async () => {
    show("/projects/1/systems/new?revision=5", [...CANDIDATES, PERF]);
    const jira = (await screen.findByText("Jira")).closest("tr")!;
    expect(within(jira).getByText("미분류")).toBeInTheDocument();
    const bus = screen.getByText("Bus Config").closest("tr")!;
    expect(within(bus).getByText("Infra")).toBeInTheDocument();

    const pick = async (label: string) => {
      await userEvent.click(screen.getByLabelText("System Group 필터"));
      await userEvent.click(await screen.findByTitle(label));
    };
    await pick("Infra");
    expect(screen.queryByText("Jira")).not.toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Perf 선택" })).not.toBeInTheDocument();
    // the recommended one is filtered too (no cards outside the filter any more)
    await userEvent.click(screen.getByTitle("추천 1"));
    expect(screen.getByText("조건에 맞는 System이 없습니다")).toBeInTheDocument();
    await userEvent.click(screen.getByTitle("전체 3"));
    await pick("미분류");
    expect(screen.getByText("Jira")).toBeInTheDocument();
    expect(screen.queryByText("Bus Config")).not.toBeInTheDocument();
  });

  it("drops the pick when a filter hides it, and says so", async () => {
    show("/projects/1/systems/new?revision=5");
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    expect(screen.getByRole("region", { name: "Bus Config 추가 설정" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("System 이름 검색"), "bus c");
    expect(screen.getByRole("region", { name: "Bus Config 추가 설정" })).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("System 이름 검색"));
    await userEvent.type(screen.getByLabelText("System 이름 검색"), "jira");
    expect(screen.queryByRole("region", { name: "Bus Config 추가 설정" })).not.toBeInTheDocument();
    expect(screen.getByText("필터에서 제외된 System의 선택을 해제했습니다.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("System 이름 검색"));
    expect(screen.getByRole("radio", { name: "Bus Config 선택" })).not.toBeChecked();
  });

  it("opens the picked one from a link that names a Revision별 System without a Revision", async () => {
    show("/projects/1/systems/new?system=3");
    const settings = await screen.findByRole("region", { name: "Bus Config 추가 설정" });
    expect(screen.getByRole("radio", { name: "Bus Config 선택" })).toBeChecked();
    expect(within(settings).getByText("Revision을 고르세요")).toBeInTheDocument();
  });

  it("goes to the input step with System and Revision picked, then creates and opens it", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/systems/3/new-form`, ({ request }) => {
        const q = new URL(request.url).searchParams;
        expect([q.get("projectId"), q.get("revisionId")]).toEqual(["1", "5"]);
        return HttpResponse.json(NEW_FORM);
      }),
      http.post(`${API}/registrations`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          {
            id: 9,
            status: "IN_PROGRESS",
            missingCount: 0,
            invalidated: [],
            linkedUpdated: 0,
            warnings: [],
          },
          { status: 201 },
        );
      }),
    );
    show("/projects/1/systems/new?revision=5&system=3");
    await userEvent.type(await screen.findByLabelText(/A 값/), "x");
    await userEvent.click(screen.getByRole("button", { name: "저장하고 추가" }));
    await waitFor(() =>
      expect(body).toEqual({
        systemId: 3,
        projectId: 1,
        revisionId: 5,
        changes: [{ inputKey: "a", item: null, values: ["x"] }],
        itemsAdded: [],
        itemsRemoved: [],
      }),
    );
    expect(await screen.findByText("입력 화면")).toBeInTheDocument();
  });

  it("warns when the server unchecked a failed check while adding", async () => {
    server.use(
      http.get(`${API}/systems/3/new-form`, () => HttpResponse.json(NEW_FORM)),
      http.post(`${API}/registrations`, () =>
        HttpResponse.json(
          {
            id: 9,
            status: "INCOMPLETE",
            missingCount: 1,
            invalidated: [
              { inputKey: "a", item: null, reason: "ACTION_FAIL", message: "권한 없음" },
            ],
            linkedUpdated: 0,
            warnings: [],
          },
          { status: 201 },
        ),
      ),
    );
    show("/projects/1/systems/new?revision=5&system=3");
    await userEvent.type(await screen.findByLabelText(/A 값/), "x");
    await userEvent.click(screen.getByRole("button", { name: "저장하고 추가" }));
    expect(
      await screen.findByText("확인에 실패한 체크 1건을 해제하고 추가했습니다"),
    ).toBeInTheDocument();
  });

  it("links to its Project's hub by name, without a back arrow, on the picker and the input step", async () => {
    show("/projects/1/systems/new?revision=5&system=3");
    server.use(http.get(`${API}/systems/3/new-form`, () => HttpResponse.json(NEW_FORM)));
    await screen.findByLabelText(/A 값/);
    const hub = screen.getByRole("link", { name: "A칩 Project 현황으로 이동" });
    expect(hub).toHaveAttribute("href", "/projects/1");
    expect(hub).not.toHaveTextContent("←");
    // the step back to the System list keeps its arrow: it really goes back
    await userEvent.click(screen.getByRole("button", { name: "← System 선택" }));
    await screen.findByRole("heading", { name: "System 목록" });
    expect(screen.getByRole("link", { name: "A칩 Project 현황으로 이동" })).toHaveAttribute(
      "href",
      "/projects/1",
    );
  });

  it("says how the page works under the title, and that saving is what registers", async () => {
    show("/projects/1/systems/new");
    expect(
      await screen.findByText(
        "추가할 System을 고르세요. Revision별 System은 Revision도 고릅니다. [정보 입력으로]를 누르면 입력 화면이 열리고, 저장해야 추가됩니다.",
      ),
    ).toBeInTheDocument();
  });

  it("shows no settings or button until a System is picked", async () => {
    show("/projects/1/systems/new");
    await screen.findByRole("radio", { name: "Bus Config 선택" });
    expect(screen.queryByRole("region", { name: /추가 설정$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "정보 입력으로 →" })).not.toBeInTheDocument();
  });

  it("drops the reason once a System and its Revision are chosen", async () => {
    show("/projects/1/systems/new?revision=5");
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    const plan = screen.getByRole("region", { name: "Bus Config 추가 설정" });
    expect(within(plan).getByRole("button", { name: "정보 입력으로 →" })).toBeEnabled();
    expect(within(plan).queryByText(/을 고르세요|먼저 추가/)).not.toBeInTheDocument();
  });

  it("asks a PR System for its Revision right under its row", async () => {
    const router = show("/projects/1/systems/new");
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    const plan = screen.getByRole("region", { name: "Bus Config 추가 설정" });
    // the settings row comes right after the picked row
    expect(plan.closest("tr")!.previousElementSibling).toBe(
      screen.getByText("Bus Config").closest("tr"),
    );
    expect(within(plan).getByText("Revision을 고르세요")).toBeInTheDocument();
    expect(within(plan).getByRole("button", { name: "정보 입력으로 →" })).toBeDisabled();
    await userEvent.click(within(plan).getByRole("radio", { name: "EVT2" }));
    expect(within(plan).getByText("A칩 · EVT2에 추가합니다")).toBeInTheDocument();
    await userEvent.click(within(plan).getByRole("button", { name: "정보 입력으로 →" }));
    expect(router.state.location.search).toBe("?system=3&revision=6");
  });

  it("says in plain words whether a System is registered once or per Revision, one at a time", async () => {
    const lib = { ...CANDIDATES[0], systemId: 8, code: "LIB", name: "LibMgr", scope: "P" };
    const router = show("/projects/1/systems/new", [...CANDIDATES, lib]);
    const bus = (await screen.findByText("Bus Config")).closest("tr")!;
    expect(within(bus).getByText("Revision별")).toBeInTheDocument();
    const libRow = screen.getByText("LibMgr").closest("tr")!;
    expect(within(libRow).getByText("Project 공통")).toBeInTheDocument();

    await userEvent.click(libRow); // the row picks too, not only its radio
    const p = screen.getByRole("region", { name: "LibMgr 추가 설정" });
    expect(
      within(p).getByText("Project 전체에 한 번 추가합니다. Revision을 선택할 필요가 없습니다."),
    ).toBeInTheDocument();
    expect(within(p).getByText("A칩 · Project 공통")).toBeInTheDocument();
    expect(within(p).queryByRole("radio")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Bus Config 선택" }));
    expect(screen.queryByRole("region", { name: "LibMgr 추가 설정" })).not.toBeInTheDocument();
    const pr = screen.getByRole("region", { name: "Bus Config 추가 설정" });
    expect(within(pr).getByRole("group", { name: /Revision 선택/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "LibMgr 선택" }));
    await userEvent.click(
      within(screen.getByRole("region", { name: "LibMgr 추가 설정" })).getByRole("button", {
        name: "정보 입력으로 →",
      }),
    );
    expect(router.state.location.search).toBe("?system=8");
  });

  it("adds a missing Revision inside the row and picks it", async () => {
    let added = false;
    const created = { id: 7, name: "EVT0", milestones: [] };
    server.use(
      http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
      http.get(`${API}/projects/1/hub`, () =>
        HttpResponse.json({ ...HUB, revisions: added ? [created] : [] }),
      ),
      http.get(`${API}/projects/1/system-candidates`, () => HttpResponse.json(CANDIDATES)),
      http.get(`${API}/erp/projects/:code/revisions`, () => HttpResponse.json([])),
      http.post(`${API}/projects/1/revisions`, () => {
        added = true;
        return HttpResponse.json(created, { status: 201 });
      }),
      targetOnly,
    );
    const router = createMemoryRouter(
      [{ path: "/projects/:pid/systems/new", element: <SystemAddPage /> }],
      { initialEntries: ["/projects/1/systems/new"] },
    );
    render(
      <QueryClientProvider client={newQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    const plan = screen.getByRole("region", { name: "Bus Config 추가 설정" });
    expect(within(plan).getByText("이 Project에는 아직 Revision이 없습니다")).toBeInTheDocument();
    expect(within(plan).getByText("Revision을 먼저 추가하세요")).toBeInTheDocument();
    await userEvent.click(within(plan).getByRole("button", { name: "Revision 추가" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); // inside the row, no dialog
    await userEvent.type(within(plan).getByLabelText("목록에 없으면 입력"), "evt0");
    await userEvent.click(within(plan).getByRole("button", { name: "추가하고 선택" }));
    await waitFor(() =>
      expect(within(plan).getByRole("button", { name: "정보 입력으로 →" })).toBeEnabled(),
    );
    expect(within(plan).getByRole("radio", { name: "EVT0" })).toBeChecked();
    expect(within(plan).queryByLabelText("목록에 없으면 입력")).not.toBeInTheDocument();
    await userEvent.click(within(plan).getByRole("button", { name: "정보 입력으로 →" }));
    expect(router.state.location.search).toBe("?system=3&revision=7");
  });

  it("offers EVT0, EVT1 and the ERP Revisions inside the row; Escape and 취소 close it", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/erp/projects/:code/revisions`, () =>
        HttpResponse.json([{ name: "PVT0", erpName: "PVT0" }]),
      ),
      http.post(`${API}/projects/1/revisions`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 8, name: "PVT0", milestones: [] }, { status: 201 });
      }),
    );
    show("/projects/1/systems/new");
    // the ERP Project (fromErp) of the fixture asks the ERP for its Revisions
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    const plan = screen.getByRole("region", { name: "Bus Config 추가 설정" });
    await userEvent.click(within(plan).getByRole("button", { name: "Revision 추가" }));
    const input = within(plan).getByLabelText("목록에 없으면 입력");
    await userEvent.type(input, "x{Escape}");
    expect(within(plan).queryByLabelText("목록에 없으면 입력")).not.toBeInTheDocument();
    await userEvent.click(within(plan).getByRole("button", { name: "Revision 추가" }));
    expect(within(plan).getByLabelText("목록에 없으면 입력")).toHaveValue("");
    await userEvent.click(within(plan).getByRole("button", { name: "취소" }));
    expect(within(plan).queryByLabelText("목록에 없으면 입력")).not.toBeInTheDocument();

    await userEvent.click(within(plan).getByRole("button", { name: "Revision 추가" }));
    const choices = within(plan).getByRole("radiogroup", { name: "추가할 Revision" });
    expect(within(choices).getByRole("radio", { name: "EVT0" })).toBeEnabled();
    expect(within(choices).getByRole("radio", { name: /EVT1 · 추가됨/ })).toBeDisabled();
    await userEvent.click(await within(choices).findByRole("radio", { name: "PVT0" }));
    await userEvent.click(within(plan).getByRole("button", { name: "추가하고 선택" }));
    await waitFor(() => expect(body).toEqual({ name: "PVT0" }));
  });

  it("never asks for system-candidates with a null Revision after adding the first Revision", async () => {
    let added = false;
    const created = { id: 7, name: "EVT0", milestones: [] };
    const asked: (string | null)[] = [];
    server.use(
      http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
      http.get(`${API}/projects/1/hub`, () =>
        HttpResponse.json({ ...HUB, revisions: added ? [created] : [] }),
      ),
      http.get(`${API}/projects/1/system-candidates`, ({ request }) => {
        const rev = new URL(request.url).searchParams.get("revisionId");
        asked.push(rev);
        return rev === "null"
          ? HttpResponse.json(
              { code: "VALIDATION_FAILED", message: "", fields: [] },
              { status: 400 },
            )
          : HttpResponse.json(CANDIDATES);
      }),
      http.get(`${API}/erp/projects/:code/revisions`, () => HttpResponse.json([])),
      http.post(`${API}/projects/1/revisions`, () => {
        added = true;
        return HttpResponse.json(created, { status: 201 });
      }),
      targetOnly,
    );
    const router = createMemoryRouter(
      [{ path: "/projects/:pid/systems/new", element: <SystemAddPage /> }],
      { initialEntries: ["/projects/1/systems/new"] },
    );
    render(
      <QueryClientProvider client={newQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    const plan = screen.getByRole("region", { name: "Bus Config 추가 설정" });
    await userEvent.click(within(plan).getByRole("button", { name: "Revision 추가" }));
    await userEvent.type(within(plan).getByLabelText("목록에 없으면 입력"), "evt0");
    await userEvent.click(within(plan).getByRole("button", { name: "추가하고 선택" }));
    await waitFor(() =>
      expect(within(plan).getByRole("button", { name: "정보 입력으로 →" })).toBeEnabled(),
    );
    expect(asked).not.toContain("null");
    expect(asked).toContain("7");
  });

  describe("a System that is already registered", () => {
    const DEACTIVATED: SystemCandidate = {
      ...CANDIDATES[1],
      status: "DEACTIVATED",
      deactivatedBy: "김하늘",
      deactivatedAt: "2026-10-10T01:00:00",
    };
    // Bus Config (PR) is registered only in EVT3 (id 7), as an auto-registered Default System
    const BUS_IN_EVT3: SystemCandidate = {
      ...CANDIDATES[0],
      registrationId: 55,
      status: "INCOMPLETE",
    };
    const BUS_OFF_IN_EVT3: SystemCandidate = {
      ...BUS_IN_EVT3,
      status: "DEACTIVATED",
      deactivatedBy: "김하늘",
      deactivatedAt: "2026-10-10T01:00:00",
    };

    // `byRevision` answers system-candidates?revisionId= (the mock otherwise ignores it).
    function showByRevision(
      byRevision: (revisionId: string | null) => SystemCandidate[] | Promise<SystemCandidate[]>,
      hub: Hub = HUB,
      path = "/projects/1/systems/new",
    ) {
      const reactivated: number[] = [];
      server.use(
        http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
        http.get(`${API}/projects/1/hub`, () => HttpResponse.json(hub)),
        http.get(`${API}/projects/1/system-candidates`, async ({ request }) =>
          HttpResponse.json(await byRevision(new URL(request.url).searchParams.get("revisionId"))),
        ),
        http.post(`${API}/registrations/:id/reactivate`, ({ params }) => {
          reactivated.push(Number(params.id));
          return HttpResponse.json({ status: "IN_PROGRESS", missingCount: 0 });
        }),
        targetOnly,
      );
      const router = createMemoryRouter(
        [
          { path: "/projects/:pid/systems/new", element: <SystemAddPage /> },
          { path: "/registrations/:regId", element: <p>입력 화면</p> },
        ],
        { initialEntries: [path] },
      );
      render(
        <QueryClientProvider client={newQueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );
      return { router, reactivated };
    }

    const confirm = async (name: string) =>
      waitFor(
        async () => {
          await userEvent.click(screen.getAllByRole("button", { name }).at(-1)!);
        },
        { timeout: 5000 },
      );

    it("asks who deactivated it before 해제, then reactivates and opens its S5", async () => {
      const { router, reactivated } = showByRevision(() => [CANDIDATES[0], DEACTIVATED]);
      const jira = (await screen.findByText("Jira")).closest("tr")!;
      expect(within(jira).getByText("비활성")).toBeInTheDocument();
      await userEvent.click(within(jira).getByRole("button", { name: "Jira 해제" }));
      expect(
        await screen.findByText(
          "Jira: 김하늘님이 2026-10-10에 비활성화했습니다. 해제하고 입력할까요?",
        ),
      ).toBeInTheDocument();
      expect(reactivated).toEqual([]); // nothing happens before the answer
      await confirm("해제하고 입력");
      expect(await screen.findByText("입력 화면")).toBeInTheDocument();
      expect(reactivated).toEqual([20]);
      expect(router.state.location.pathname).toBe("/registrations/20");
    });

    it("does nothing when the 해제 question is cancelled", async () => {
      const { router, reactivated } = showByRevision(() => [CANDIDATES[0], DEACTIVATED]);
      const jira = (await screen.findByText("Jira")).closest("tr")!;
      await userEvent.click(within(jira).getByRole("button", { name: "Jira 해제" }));
      await screen.findByText(/해제하고 입력할까요/);
      await confirm("취소");
      // the closing animation never ends in jsdom, so the question stays in the DOM: check effects
      await new Promise((r) => setTimeout(r, 300));
      expect(reactivated).toEqual([]);
      expect(router.state.location.pathname).toBe("/projects/1/systems/new");
    });

    it("sends 정보 입력으로 to the Registration a new Revision already got from a Default System", async () => {
      const created = { id: 7, name: "EVT3", milestones: [] };
      let added = false;
      const { router } = showByRevision((rev) =>
        rev === "7" ? [BUS_IN_EVT3, CANDIDATES[1]] : CANDIDATES,
      );
      server.use(
        http.get(`${API}/projects/1/hub`, () =>
          HttpResponse.json({
            ...HUB,
            revisions: added ? [...HUB.revisions, created] : HUB.revisions,
          }),
        ),
        http.get(`${API}/erp/projects/:code/revisions`, () => HttpResponse.json([])),
        http.post(`${API}/projects/1/revisions`, () => {
          added = true;
          return HttpResponse.json(created, { status: 201 });
        }),
      );
      await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
      const plan = screen.getByRole("region", { name: "Bus Config 추가 설정" });
      await userEvent.click(within(plan).getByRole("button", { name: "Revision 추가" }));
      await userEvent.type(within(plan).getByLabelText("목록에 없으면 입력"), "evt3");
      await userEvent.click(within(plan).getByRole("button", { name: "추가하고 선택" }));
      const next = within(plan).getByRole("button", { name: "정보 입력으로 →" });
      await waitFor(() => expect(next).toBeEnabled());
      await userEvent.click(next);
      expect(await screen.findByText("입력 화면")).toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/registrations/55");
      expect(router.state.location.state).toEqual({ autoRegistered: true });
    });

    it("keeps 정보 입력으로 off while the picked Revision's registrations are being fetched", async () => {
      let release!: (c: SystemCandidate[]) => void;
      const gate = new Promise<SystemCandidate[]>((r) => (release = r));
      showByRevision((rev) => (rev === "6" ? gate : CANDIDATES));
      await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
      const plan = screen.getByRole("region", { name: "Bus Config 추가 설정" });
      await userEvent.click(within(plan).getByRole("radio", { name: "EVT2" }));
      expect(within(plan).getByRole("button", { name: "정보 입력으로 →" })).toBeDisabled();
      release([CANDIDATES[0], CANDIDATES[1]]);
      await waitFor(() =>
        expect(within(plan).getByRole("button", { name: "정보 입력으로 →" })).toBeEnabled(),
      );
    });

    it("also opens the Registration of a Revision picked from the list", async () => {
      const { router } = showByRevision((rev) => (rev === "6" ? [BUS_IN_EVT3] : CANDIDATES));
      await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
      const plan = screen.getByRole("region", { name: "Bus Config 추가 설정" });
      await userEvent.click(within(plan).getByRole("radio", { name: "EVT2" }));
      const next = within(plan).getByRole("button", { name: "정보 입력으로 →" });
      await waitFor(() => expect(next).toBeEnabled());
      await userEvent.click(next);
      expect(await screen.findByText("입력 화면")).toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/registrations/55");
    });

    it("blocks 정보 입력으로 for a deactivated one and offers the same 해제 question", async () => {
      const { router, reactivated } = showByRevision((rev) =>
        rev === "6" ? [BUS_OFF_IN_EVT3] : CANDIDATES,
      );
      await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
      const plan = screen.getByRole("region", { name: "Bus Config 추가 설정" });
      await userEvent.click(within(plan).getByRole("radio", { name: "EVT2" }));
      expect(await within(plan).findByText("이 Revision에서는 비활성입니다")).toBeInTheDocument();
      expect(within(plan).getByRole("button", { name: "정보 입력으로 →" })).toBeDisabled();
      await userEvent.click(within(plan).getByRole("button", { name: "해제" }));
      expect(
        await screen.findByText(
          "Bus Config: 김하늘님이 2026-10-10에 비활성화했습니다. 해제하고 입력할까요?",
        ),
      ).toBeInTheDocument();
      await confirm("해제하고 입력");
      expect(await screen.findByText("입력 화면")).toBeInTheDocument();
      expect(reactivated).toEqual([55]);
      expect(router.state.location.pathname).toBe("/registrations/55");
    });
  });

  it("runs query options of the input step against the latest version", async () => {
    let body: unknown;
    const form: Form = {
      ...NEW_FORM,
      sections: [
        {
          ...NEW_FORM.sections[0],
          inputs: [
            {
              inputKey: "pd",
              type: "DROPDOWN",
              label: "Power Domain",
              required: false,
              attrs: [{ key: "option_source", values: ["QUERY"] }],
              options: [],
              dependsOn: [],
            },
          ],
        },
      ],
    };
    server.use(
      http.get(`${API}/systems/3/new-form`, () => HttpResponse.json(form)),
      http.post(`${API}/runtime/options`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          options: [{ value: "PD_MAIN", label: "Main" }],
          truncated: false,
        });
      }),
    );
    show("/projects/1/systems/new?revision=5&system=3");
    await userEvent.click(await screen.findByLabelText(/Power Domain/));
    expect(await screen.findByTitle("Main")).toBeInTheDocument();
    expect(body).toEqual({
      systemId: 3,
      versionId: 12,
      projectId: 1,
      revisionId: 5,
      inputKey: "pd",
      item: null,
      formValues: { common: {}, item: {} },
    });
  });

  it("takes the Revision from the hub cell into the plan", async () => {
    show("/projects/1/systems/new?revision=5");
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    const plan = screen.getByRole("region", { name: "Bus Config 추가 설정" });
    expect(within(plan).getByText("A칩 · EVT1에 추가합니다")).toBeInTheDocument();
    expect(within(plan).getByRole("button", { name: "정보 입력으로 →" })).toBeEnabled();
  });
});

// Z (P) → A (PR) → Bus Config (PR), none registered (spec.md → 선행 System 순차 등록).
describe("SystemAddPage (S4) · registration plan", () => {
  const Z = { ...CANDIDATES[1], systemId: 11, code: "Z", name: "Zeta", registrationId: null };
  const A = { ...CANDIDATES[0], systemId: 10, code: "A", name: "Alpha", mine: false };
  const PLAN = {
    steps: [
      { systemId: 11, systemName: "Zeta", scope: "P", revisionId: null },
      { systemId: 10, systemName: "Alpha", scope: "PR", revisionId: 5 },
      { systemId: 3, systemName: "Bus Config", scope: "PR", revisionId: 5 },
    ],
    unavailable: [{ systemId: 12, systemName: "Yotta", reason: "NOT_PUBLISHED" }],
    noRevision: [],
  };
  const CREATED = { status: "INCOMPLETE", missingCount: 1, invalidated: [], linkedUpdated: 0 };

  function showPlan(
    path: string,
    posted: unknown[] = [],
    candidates: SystemCandidate[] = [CANDIDATES[0], Z, A],
    plan: RegistrationPlan = PLAN,
  ) {
    server.use(
      http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
      http.get(`${API}/projects/1/hub`, () => HttpResponse.json(HUB)),
      http.get(`${API}/projects/1/system-candidates`, () => HttpResponse.json(candidates)),
      http.post(`${API}/registration-plans`, () => HttpResponse.json(plan)),
      http.get(`${API}/systems/:sid/new-form`, () => HttpResponse.json(NEW_FORM)),
      http.post(`${API}/registrations`, async ({ request }) => {
        posted.push(await request.json());
        return HttpResponse.json(
          { ...CREATED, id: 90 + posted.length, warnings: [] },
          {
            status: 201,
          },
        );
      }),
    );
    const router = createMemoryRouter(
      [
        { path: "/projects/:pid/systems/new", element: <SystemAddPage /> },
        { path: "/registrations/:regId", element: <p>입력 화면</p> },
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

  // A newly opened antd dialog can sit in its zoom-appear state under load: retry the click.
  const clickInDialog = (name: string) =>
    waitFor(
      async () => {
        const dialog = screen.getByRole("dialog");
        await userEvent.click(within(dialog).getByRole("button", { name }));
      },
      { timeout: 5000 },
    );

  async function pickBusConfig(path = "/projects/1/systems/new?revision=5") {
    const router = showPlan(path);
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    const panel = screen.getByRole("region", { name: "Bus Config 추가 설정" });
    await within(panel).findByText(/아직 추가되어 있지 않습니다/);
    return { router, panel };
  }

  it("only tells in the row which predecessors are missing and that it will ask", async () => {
    const { panel } = await pickBusConfig();
    expect(
      within(panel).getByText(
        "선행 System Zeta/Alpha가 아직 추가되어 있지 않습니다. 정보 입력으로를 누르면 함께 추가할지 묻습니다",
      ),
    ).toBeInTheDocument();
    expect(
      within(panel).getByText("Yotta: 발행된 버전이 없어 함께 추가할 수 없습니다"),
    ).toBeInTheDocument();
    expect(within(panel).queryByRole("checkbox")).not.toBeInTheDocument();
    expect(within(panel).queryByRole("list", { name: "진행 순서" })).not.toBeInTheDocument();
  });

  it("opens a dialog on [정보 입력으로 →] that explains why and lists what is added together", async () => {
    const { router, panel } = await pickBusConfig();
    await userEvent.click(within(panel).getByRole("button", { name: "정보 입력으로 →" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("함께 추가할 System을 선택하세요")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Bus Config가 정상적으로 동작하려면 아래 System도 A칩에 추가되어 있어야 합니다.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("checkbox", { name: /^Zeta/ })).toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: /^Alpha \(EVT1\)/ })).toBeChecked();
    const target = within(dialog).getByRole("checkbox", { name: /^Bus Config \(EVT1\)/ });
    expect(target).toBeChecked();
    expect(target).toBeDisabled();
    expect(
      within(dialog).getByText("Yotta: 추가할 수 없음 (발행된 버전이 없음)"),
    ).toBeInTheDocument();
    // Nothing moves until the dialog is confirmed.
    expect(router.state.location.search).toBe("?revision=5");
  });

  it("starts the input step with every checked System, predecessors first", async () => {
    const { router, panel } = await pickBusConfig();
    await userEvent.click(within(panel).getByRole("button", { name: "정보 입력으로 →" }));
    await screen.findByRole("dialog");
    await clickInDialog("정보 입력으로 →");
    await waitFor(() =>
      expect(router.state.location.search).toBe(
        "?system=3&revision=5&plan=11%2C10%3A5%2C3%3A5&step=0",
      ),
    );
  });

  it("warns when a predecessor is unchecked and leaves it out of the plan", async () => {
    const { router, panel } = await pickBusConfig();
    await userEvent.click(within(panel).getByRole("button", { name: "정보 입력으로 →" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByText(/정상 동작하지 않을 수 있습니다/)).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /^Zeta/ }));
    expect(
      within(dialog).getByText(
        "Zeta를 추가하지 않으면 Bus Config가 정상 동작하지 않을 수 있습니다. 해당 System은 나중에 추가할 수도 있습니다.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /^Alpha/ }));
    expect(
      within(dialog).getByText(/^Zeta\/Alpha를 추가하지 않으면 Bus Config가 정상 동작/),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /^Alpha/ }));
    await clickInDialog("정보 입력으로 →");
    await waitFor(() =>
      expect(router.state.location.search).toBe("?system=3&revision=5&plan=10%3A5%2C3%3A5&step=0"),
    );
  });

  it("goes to the input step of the picked System alone when every predecessor is unchecked", async () => {
    const { router, panel } = await pickBusConfig();
    await userEvent.click(within(panel).getByRole("button", { name: "정보 입력으로 →" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /^Zeta/ }));
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /^Alpha/ }));
    await clickInDialog("정보 입력으로 →");
    await waitFor(() => expect(router.state.location.search).toBe("?system=3&revision=5"));
  });

  it("keeps the pick as it was when the dialog is cancelled", async () => {
    const { router, panel } = await pickBusConfig();
    await userEvent.click(within(panel).getByRole("button", { name: "정보 입력으로 →" }));
    await screen.findByRole("dialog");
    await clickInDialog("취소");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(router.state.location.search).toBe("?revision=5");
    expect(panel).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Bus Config 선택" })).toBeChecked();
    expect(within(panel).getByRole("button", { name: "정보 입력으로 →" })).toBeEnabled();
  });

  it("opens the same dialog from a deep link that already names the System and Revision", async () => {
    showPlan("/projects/1/systems/new?revision=5");
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    const panel = screen.getByRole("region", { name: "Bus Config 추가 설정" });
    await userEvent.click(await within(panel).findByRole("button", { name: "정보 입력으로 →" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("goes straight to the input step when no predecessor is missing", async () => {
    const router = showPlan("/projects/1/systems/new?revision=5", [], [CANDIDATES[0]], {
      steps: [{ systemId: 3, systemName: "Bus Config", scope: "PR", revisionId: 5 }],
      unavailable: [],
      noRevision: [],
    });
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    const panel = screen.getByRole("region", { name: "Bus Config 추가 설정" });
    expect(within(panel).queryByText(/아직 추가되어 있지 않습니다/)).not.toBeInTheDocument();
    await userEvent.click(await within(panel).findByRole("button", { name: "정보 입력으로 →" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(router.state.location.search).toBe("?system=3&revision=5");
  });

  it("asks nothing when the only predecessor cannot be added", async () => {
    const router = showPlan("/projects/1/systems/new?revision=5", [], [CANDIDATES[0]], {
      steps: [{ systemId: 3, systemName: "Bus Config", scope: "PR", revisionId: 5 }],
      unavailable: [{ systemId: 12, systemName: "Yotta", reason: "NOT_PUBLISHED" }],
      noRevision: [],
    });
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    const panel = screen.getByRole("region", { name: "Bus Config 추가 설정" });
    await userEvent.click(await within(panel).findByRole("button", { name: "정보 입력으로 →" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(router.state.location.search).toBe("?system=3&revision=5");
  });

  it("walks the steps: save and next, later, then the last one opens S5", async () => {
    const posted: unknown[] = [];
    const router = showPlan(
      "/projects/1/systems/new?system=3&revision=5&plan=11,10,3&step=0",
      posted,
    );
    const steps = await screen.findByRole("list", { name: "함께 추가" });
    expect(
      within(steps)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["1Zeta (선행)", "2Alpha (선행)", "3Bus Config"]);
    expect(screen.getByRole("heading", { name: "Zeta" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/A 값/), "z");
    await userEvent.click(screen.getByRole("button", { name: "저장하고 다음" }));
    await waitFor(() => expect(router.state.location.search).toContain("step=1"));
    expect(posted[0]).toEqual({
      systemId: 11,
      projectId: 1,
      revisionId: null,
      origin: "PREDECESSOR",
      changes: [{ inputKey: "a", item: null, values: ["z"] }],
      itemsAdded: [],
      itemsRemoved: [],
    });

    expect(await screen.findByRole("heading", { name: "Alpha" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "나중에 입력" }));
    await waitFor(() => expect(router.state.location.search).toContain("step=2"));
    expect(posted[1]).toEqual({ systemId: 10, projectId: 1, revisionId: 5, origin: "PREDECESSOR" });

    expect(await screen.findByRole("heading", { name: "Bus Config" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "이 System 제외" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "저장하고 추가" }));
    expect(await screen.findByText("입력 화면")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/registrations/93");
    // S5 opens with the save-result banner (screens.md → S5).
    expect(router.state.location.state).toEqual({
      saved: { status: "INCOMPLETE", missingCount: 1 },
    });
  });

  it("says on the input step that nothing is registered until it is saved", async () => {
    showPlan("/projects/1/systems/new?system=3&revision=5&plan=11,10,3&step=0");
    expect(await screen.findByText("아직 저장 전입니다. 저장해야 추가됩니다")).toBeInTheDocument();
  });

  it("says on a predecessor step why this System comes up, and not on the last step", async () => {
    showPlan("/projects/1/systems/new?system=3&revision=5&plan=11,10,3&step=0");
    expect(
      await screen.findByText(
        "Bus Config를 추가하려고 선택하셨습니다. 먼저 함께 추가하기로 한 Zeta를 입력합니다(1/3)",
      ),
    ).toBeInTheDocument();
  });

  it("names the step that is current in that sentence", async () => {
    showPlan("/projects/1/systems/new?system=3&revision=5&plan=11,10,3&step=1");
    expect(
      await screen.findByText(/먼저 함께 추가하기로 한 Alpha를 입력합니다\(2\/3\)$/),
    ).toBeInTheDocument();
  });

  it("does not say it on the picked System's own step", async () => {
    showPlan("/projects/1/systems/new?system=3&revision=5&plan=11,10,3&step=2");
    await screen.findByRole("heading", { name: "Bus Config" });
    expect(screen.queryByText(/추가하려고 선택하셨습니다/)).not.toBeInTheDocument();
  });

  it("does not say it when there is no plan", async () => {
    showPlan("/projects/1/systems/new?system=3&revision=5");
    await screen.findByRole("heading", { name: "Bus Config" });
    expect(screen.queryByText(/추가하려고 선택하셨습니다/)).not.toBeInTheDocument();
  });

  it("drops an excluded System from the plan without registering it", async () => {
    const posted: unknown[] = [];
    const router = showPlan(
      "/projects/1/systems/new?system=3&revision=5&plan=11,10,3&step=0",
      posted,
    );
    await userEvent.click(await screen.findByRole("button", { name: "이 System 제외" }));
    expect(router.state.location.search).toBe("?system=3&revision=5&plan=10%3A5%2C3%3A5&step=0");
    expect(posted).toEqual([]);
  });

  describe("a PR predecessor of a P System (spec.md → PR 선행 → P 후행)", () => {
    const POM = { ...CANDIDATES[0], systemId: 13, code: "POM", name: "POM", mine: false };
    const PORTAL = { ...CANDIDATES[1], systemId: 14, code: "PORTAL", name: "Portal" };
    const P_PLAN = {
      steps: [
        { systemId: 13, systemName: "POM", scope: "PR", revisionId: 5 },
        { systemId: 13, systemName: "POM", scope: "PR", revisionId: 6 },
        { systemId: 14, systemName: "Portal", scope: "P", revisionId: null },
      ],
      unavailable: [],
      noRevision: [],
    };
    const PORTAL_ONLY = {
      steps: [P_PLAN.steps[2]],
      unavailable: [],
      noRevision: [{ systemId: 13, systemName: "POM" }],
    };

    const showP = (path: string, plan: RegistrationPlan = P_PLAN, posted: unknown[] = []) =>
      showPlan(path, posted, [{ ...PORTAL, registrationId: null, status: null }, POM], plan);

    it("asks for it in each Revision without it and plans the steps per Revision", async () => {
      const router = showP("/projects/1/systems/new");
      await userEvent.click(await screen.findByRole("radio", { name: "Portal 선택" }));
      const plan = screen.getByRole("region", { name: "Portal 추가 설정" });
      expect(
        await within(plan).findByText(
          "선행 System POM이 아직 추가되어 있지 않습니다. 정보 입력으로를 누르면 함께 추가할지 묻습니다",
        ),
      ).toBeInTheDocument();
      await userEvent.click(within(plan).getByRole("button", { name: "정보 입력으로 →" }));
      const dialog = await screen.findByRole("dialog");
      // The body names the Project only: the Revision is on each line.
      expect(
        within(dialog).getByText(
          "Portal이 정상적으로 동작하려면 아래 System도 A칩에 추가되어 있어야 합니다.",
        ),
      ).toBeInTheDocument();
      const evt1 = within(dialog).getByRole("checkbox", { name: /^POM \(EVT1\)/ });
      expect(within(dialog).getByRole("checkbox", { name: /^POM \(EVT2\)/ })).toBeChecked();
      expect(within(dialog).getByRole("checkbox", { name: /^Portal/ })).toBeDisabled();
      await userEvent.click(evt1);
      await clickInDialog("정보 입력으로 →");
      await waitFor(() =>
        expect(router.state.location.search).toBe("?system=14&plan=13%3A6%2C14&step=0"),
      );
    });

    it("names it when the Project has no Revision yet", async () => {
      showP("/projects/1/systems/new", PORTAL_ONLY);
      await userEvent.click(await screen.findByRole("radio", { name: "Portal 선택" }));
      const plan = screen.getByRole("region", { name: "Portal 추가 설정" });
      expect(
        await within(plan).findByText(
          "POM은 Revision별 System입니다. Revision이 생기면 Revision마다 추가해야 합니다",
        ),
      ).toBeInTheDocument();
      expect(within(plan).queryByText("등록할 선행 System이 없습니다")).not.toBeInTheDocument();
    });

    it("fits the particle of the no-Revision note to the name", async () => {
      showP("/projects/1/systems/new", {
        ...PORTAL_ONLY,
        noRevision: [{ systemId: 13, systemName: "Jira" }],
      });
      await userEvent.click(await screen.findByRole("radio", { name: "Portal 선택" }));
      expect(await screen.findByText(/^Jira는 Revision별 System입니다/)).toBeInTheDocument();
    });

    it("registers each step in its own Revision and excludes only that step", async () => {
      const posted: unknown[] = [];
      const router = showP(
        "/projects/1/systems/new?system=14&plan=13:5,13:6,14&step=0",
        P_PLAN,
        posted,
      );
      expect(await screen.findByText(/\/ EVT1$/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "나중에 입력" }));
      await waitFor(() => expect(router.state.location.search).toContain("step=1"));
      expect(posted[0]).toEqual({
        systemId: 13,
        projectId: 1,
        revisionId: 5,
        origin: "PREDECESSOR",
      });
      expect(await screen.findByText(/\/ EVT2$/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "이 System 제외" }));
      expect(router.state.location.search).toBe("?system=14&plan=13%3A5%2C14&step=1");
    });
  });
});
