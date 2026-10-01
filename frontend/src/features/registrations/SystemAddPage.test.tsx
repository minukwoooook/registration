import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import type { Form, Hub, SystemCandidate } from "../../api/types";
import { server } from "../../mocks/server";
import { CARD, LOOKUPS } from "../../test/projectFixtures";
import { API, newQueryClient } from "../../test/render";
import { SystemAddPage } from "./SystemAddPage";

const HUB: Hub = {
  project: { ...CARD, id: 1 },
  revisions: [
    { id: 5, name: "EVT1", mto: null, milestones: [] },
    { id: 6, name: "EVT2", mto: null, milestones: [] },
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
    ownerNames: ["김하늘"],
    registrationId: null,
    status: null,
    mine: true,
  },
  {
    systemId: 4,
    code: "JIRA",
    name: "Jira",
    description: null,
    scope: "P",
    ownerNames: [],
    registrationId: 20,
    status: "IN_PROGRESS",
    mine: false,
  },
];

const NEW_FORM: Form = {
  registration: null,
  versionId: 12,
  predecessors: [],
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

function show(path: string) {
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/projects/1/hub`, () => HttpResponse.json(HUB)),
    http.get(`${API}/projects/1/system-candidates`, () => HttpResponse.json(CANDIDATES)),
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
  it("lists Systems with description and owners, and dims the ones already registered", async () => {
    show("/projects/1/systems/new");
    const jira = (await screen.findByText("Jira")).closest("tr")!;
    expect(within(jira).getByText("지원 중")).toBeInTheDocument();
    expect(within(jira).queryByRole("radio")).not.toBeInTheDocument();
    const bus = screen.getByText("Bus Config").closest("tr")!;
    expect(within(bus).getByText("Bus 설정")).toBeInTheDocument();
    expect(within(bus).getByText("김하늘")).toBeInTheDocument();
    expect(within(bus).getByRole("radio", { name: "Bus Config 선택" })).toBeInTheDocument();
  });

  it("filters by name, Scope and 내가 담당", async () => {
    show("/projects/1/systems/new");
    await screen.findByText("Jira");
    await userEvent.type(screen.getByLabelText("System 이름 검색"), "bus");
    expect(screen.queryByText("Jira")).not.toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("System 이름 검색"));
    await userEvent.click(screen.getByLabelText("등록 단위"));
    await userEvent.click(await screen.findByTitle("Project 공통"));
    expect(screen.queryByText("Bus Config")).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("등록 단위"));
    await userEvent.click(await screen.findByTitle("등록 단위 전체"));
    await userEvent.click(screen.getByTitle("내가 담당 1"));
    expect(screen.getByText("Bus Config")).toBeInTheDocument();
    expect(screen.queryByText("Jira")).not.toBeInTheDocument();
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
    await userEvent.click(screen.getByRole("button", { name: "저장하고 등록" }));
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

  it("plans the pick in the side panel and asks a PR System for its Revision", async () => {
    const router = show("/projects/1/systems/new");
    await userEvent.click(await screen.findByRole("radio", { name: "Bus Config 선택" }));
    const plan = screen.getByRole("region", { name: "등록 계획" });
    expect(within(plan).getByText("Bus Config")).toBeInTheDocument();
    expect(within(plan).getByText("Revision을 고르세요")).toBeInTheDocument();
    expect(within(plan).getByRole("button", { name: "다음" })).toBeDisabled();
    await userEvent.click(within(plan).getByLabelText("Revision"));
    await userEvent.click(await screen.findByTitle("EVT2"));
    await userEvent.click(within(plan).getByRole("button", { name: "다음" }));
    expect(router.state.location.search).toBe("?system=3&revision=6");
  });

  it("says in plain words whether a System is registered once or per Revision", async () => {
    const lib = { ...CANDIDATES[0], systemId: 8, code: "LIB", name: "LibMgr", scope: "P" };
    server.use(
      http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
      http.get(`${API}/projects/1/hub`, () => HttpResponse.json(HUB)),
      http.get(`${API}/projects/1/system-candidates`, () =>
        HttpResponse.json([...CANDIDATES, lib]),
      ),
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
    const bus = (await screen.findByText("Bus Config")).closest("tr")!;
    expect(within(bus).getByText("Revision별")).toBeInTheDocument();
    expect(
      within(screen.getByText("LibMgr").closest("tr")!).getByText("Project 공통"),
    ).toBeInTheDocument();

    const plan = screen.getByRole("region", { name: "등록 계획" });
    await userEvent.click(screen.getByRole("radio", { name: "LibMgr 선택" }));
    expect(within(plan).getByText("Project 전체에 한 번 등록합니다")).toBeInTheDocument();
    expect(within(plan).queryByLabelText("Revision")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Bus Config 선택" }));
    expect(within(plan).getByText("Revision마다 따로 등록합니다")).toBeInTheDocument();
    expect(within(plan).getByLabelText("Revision")).toBeInTheDocument();
  });

  it("adds a missing Revision from the plan panel and picks it", async () => {
    let added = false;
    const created = { id: 7, name: "EVT0", mto: null, milestones: [] };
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
    const plan = screen.getByRole("region", { name: "등록 계획" });
    expect(within(plan).getByText("이 Project에는 아직 Revision이 없습니다")).toBeInTheDocument();
    await userEvent.click(within(plan).getByRole("button", { name: "+ 새 Revision 추가" }));
    const dialog = await screen.findByRole("dialog"); // the only one; ids collide under test
    await userEvent.click(within(dialog).getByRole("radio", { name: "직접 입력" }));
    await userEvent.type(within(dialog).getByLabelText("Revision 이름"), "evt0");
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
    await waitFor(() => expect(within(plan).getByRole("button", { name: "다음" })).toBeEnabled());
    await userEvent.click(within(plan).getByRole("button", { name: "다음" }));
    expect(router.state.location.search).toBe("?system=3&revision=7");
  });

  it("marks a deactivated registration and reactivates it with 해제", async () => {
    let reactivated = false;
    const deactivated = { ...CANDIDATES[1], status: "DEACTIVATED" };
    server.use(
      http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
      http.get(`${API}/projects/1/hub`, () => HttpResponse.json(HUB)),
      http.get(`${API}/projects/1/system-candidates`, () =>
        HttpResponse.json(reactivated ? CANDIDATES : [CANDIDATES[0], deactivated]),
      ),
      http.post(`${API}/registrations/20/reactivate`, () => {
        reactivated = true;
        return HttpResponse.json({ status: "IN_PROGRESS", missingCount: 0 });
      }),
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
    const jira = (await screen.findByText("Jira")).closest("tr")!;
    expect(within(jira).getByText("비활성")).toBeInTheDocument();
    await userEvent.click(within(jira).getByRole("button", { name: "Jira 해제" }));
    expect(await within(jira).findByText("지원 중")).toBeInTheDocument();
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
    const plan = screen.getByRole("region", { name: "등록 계획" });
    expect(within(plan).getByText(/A칩 \/ EVT1/)).toBeInTheDocument();
    expect(within(plan).getByRole("button", { name: "다음" })).toBeEnabled();
  });
});
