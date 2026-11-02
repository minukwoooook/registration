import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import type { Hub, Me } from "../../api/types";
import { server } from "../../mocks/server";
import { API, meHandler, PM_ME, renderAt } from "../../test/render";
import { CARD, LOOKUPS } from "../../test/projectFixtures";
import { C } from "../../app/theme";
import { ProjectHubPage } from "./ProjectHubPage";

const HUB: Hub = {
  project: CARD,
  revisions: [{ id: 11, name: "EVT1", milestones: [] }],
  commonSystems: [],
  revisionMatrix: [],
  recommendedOnly: [],
};

// Registered Jira (P) and DVFS, Perf (PR), with recommendations mixed in as the API sends them.
const MIXED: Hub = {
  ...HUB,
  revisions: [
    { id: 11, name: "EVT1", milestones: [] },
    { id: 12, name: "EVT2", milestones: [] },
  ],
  commonSystems: [
    {
      systemId: 4,
      name: "Jira",
      group: "Infra",
      description: "Jira 프로젝트 연동",
      registrationId: 20,
      status: "IN_PROGRESS",
      missingCount: 0,
    },
    {
      systemId: 9,
      name: "LibMgr",
      group: null,
      registrationId: null,
      recommend: [{ kind: "DEFAULT_SYSTEM", successors: [] }],
    },
  ],
  revisionMatrix: [
    {
      systemId: 3,
      name: "DVFS",
      group: "Power",
      predecessors: [],
      defaultSystem: false,
      cells: { "11": { registrationId: 30, status: "INCOMPLETE", missingCount: 2 } },
    },
    {
      systemId: 7,
      name: "Perf",
      group: "Power",
      predecessors: ["DVFS"],
      defaultSystem: true,
      cells: {
        "11": { registrationId: 33, status: "IN_PROGRESS", missingCount: 0 },
        "12": {
          registrationId: null,
          daysLeft: -3,
          recommend: [
            {
              kind: "ALARM_DUE",
              milestone: "ML2",
              milestoneDate: "2026-09-29",
              daysLeft: -3,
              successors: [],
            },
          ],
        },
      },
    },
  ],
  recommendedOnly: [
    {
      systemId: 11,
      name: "PowerSim",
      group: "Power",
      predecessors: ["DVFS"],
      defaultSystem: false,
      cells: {
        "11": {
          registrationId: null,
          recommend: [{ kind: "DEFAULT_SYSTEM", successors: [] }],
        },
      },
    },
  ],
};

function show(hub: Hub = HUB, me: Me = PM_ME) {
  server.use(
    meHandler(me),
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/projects/1/hub`, () => HttpResponse.json(hub)),
  );
  renderAt(
    <Routes>
      <Route path="/projects/:pid" element={<ProjectHubPage />} />
    </Routes>,
    "/projects/1",
  );
}

const card = (title: string) => screen.getByText(title).closest(".ant-card") as HTMLElement;
const heads = (el: HTMLElement) =>
  within(el)
    .getAllByRole("columnheader")
    .map((h) => h.textContent);

describe("ProjectHubPage (S3 상세 모드)", () => {
  it("shows the steps, the project card and the Revision columns", async () => {
    show();
    expect(await screen.findByRole("heading", { name: "A-Chip Platform" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← Project System 현황" })).toHaveAttribute(
      "href",
      "/overview",
    );
    // no step indicator: the order is not a sequence (screens.md → 전역 레이아웃)
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
    expect(screen.getByText("EVT1")).toBeInTheDocument();
    expect(screen.getByText("Project 공통 System")).toBeInTheDocument();
    expect(screen.getByText("추가된 공통 System이 없습니다")).toBeInTheDocument();
    // nothing recommended: no recommendation card
    expect(screen.queryByText(/추천 System/)).not.toBeInTheDocument();
  });

  it("shows registered Systems only, in two tables of the same shape", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    const common = card("Project 공통 System");
    expect(heads(common)).toEqual(["System Group", "System", "상태"]);
    expect(within(common).getByRole("cell", { name: "Infra" })).toBeInTheDocument();
    expect(within(common).getByText("Jira 프로젝트 연동")).toBeInTheDocument();
    expect(within(common).getByRole("link", { name: "등록 완료" })).toHaveAttribute(
      "href",
      "/registrations/20",
    );
    expect(within(common).queryByText("LibMgr")).not.toBeInTheDocument();

    const matrix = card("Revision별 System");
    expect(heads(matrix).slice(0, 2)).toEqual(["System Group", "System"]);
    expect(within(matrix).getByRole("cell", { name: "Power" })).toHaveAttribute("rowspan", "2");
    expect(within(matrix).getByRole("link", { name: "입력하기 · 필수 2 ›" })).toHaveAttribute(
      "href",
      "/registrations/30",
    );
    expect(within(matrix).getByRole("link", { name: "DVFS EVT2 + 추가" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=12&system=3",
    );
    // a recommended cell is a plain grey + 추가 here; the recommendation is in its own card
    const perfEvt2 = within(matrix).getByRole("link", { name: "Perf EVT2 + 추가" });
    expect(perfEvt2).toHaveAttribute("href", "/projects/1/systems/new?revision=12&system=7");
    expect(perfEvt2).toHaveStyle({ color: C.faint });
    expect(within(matrix).queryByText(/추천|D\+3/)).not.toBeInTheDocument();
    expect(within(matrix).queryByText("PowerSim")).not.toBeInTheDocument();
    expect(within(matrix).queryByText(/^등록 \d/)).not.toBeInTheDocument();

    // One way in, whatever the System's Scope (spec.md → Project 허브).
    expect(screen.getByRole("link", { name: "+ System 추가" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new",
    );

    await userEvent.type(screen.getByLabelText("System 찾기"), "zz");
    expect(within(matrix).queryByText("DVFS")).not.toBeInTheDocument();
  });

  it("counts every Registration of the Revision a delete removes, whatever 'System 찾기' shows", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    // the search leaves only Perf; DVFS and Perf are both in EVT1
    await userEvent.type(screen.getByLabelText("System 찾기"), "Perf");
    await userEvent.click(screen.getByRole("button", { name: "EVT1 메뉴" }));
    await userEvent.click(await screen.findByText("삭제"));
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "추가된 System 2건과 입력값도 함께 지워지며 되돌릴 수 없습니다.",
    );
  });

  it("counts the common and the Revision Registrations a Project delete removes", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    // Jira (common) + DVFS and Perf in EVT1; LibMgr is only recommended
    await userEvent.click(screen.getByRole("button", { name: "Project 메뉴" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Project 삭제" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "추가된 System 3건과 입력값도 함께 지워지며 되돌릴 수 없습니다.",
    );
  });

  it("has no recommendation card: only a due alarm shows, in the 남은 일 panel", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    expect(screen.queryByText(/추천 System/)).not.toBeInTheDocument();
    // a 기본 System recommendation without an alarm is not on the hub
    expect(screen.queryByText("기본 System")).not.toBeInTheDocument();
    expect(screen.queryByText("LibMgr")).not.toBeInTheDocument();
    expect(screen.queryByText("PowerSim")).not.toBeInTheDocument();
    const panel = screen.getByRole("region", { name: "남은 일" });
    expect(within(panel).getByRole("group", { name: "남은 일 집계" })).toHaveTextContent(
      "입력 필요1추가 필요1",
    );
    // 추가 필요 is open from the start; the alarm sentence names no Revision: the target says it
    expect(within(panel).getByText("ML2(26-09-29)까지 추가 필요 · 3일 지남")).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "Perf EVT2 추가하기" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=12&system=7",
    );
    // 입력 필요 points at the table's button instead of listing DVFS EVT1
    expect(within(panel).getByRole("group", { name: "입력 필요" })).toHaveTextContent(
      "입력 필요아래 표의 [입력하기] 버튼에서 입력하세요",
    );
  });

  it("puts the add buttons right under the Project card, above the 남은 일 panel and tables", async () => {
    show(MIXED);
    const panel = await screen.findByRole("region", { name: "남은 일" });
    const before = (a: Element, b: Element) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
    const addRevision = screen.getByRole("button", { name: "+ Revision 추가" });
    const addSystem = screen.getByRole("link", { name: "+ System 추가" });
    expect(
      before(screen.getByRole("heading", { name: "A-Chip Platform" }), addRevision),
    ).toBeTruthy();
    expect(before(addSystem, panel)).toBeTruthy();
    expect(before(panel, card("Project 공통 System"))).toBeTruthy();
  });

  it("draws the two add buttons the same size", async () => {
    show(MIXED);
    const addRevision = await screen.findByRole("button", { name: "+ Revision 추가" });
    const addSystem = screen.getByRole("link", { name: "+ System 추가" });
    for (const prop of ["height", "padding", "fontSize", "borderRadius"] as const) {
      expect(addRevision.style[prop]).toBe(addSystem.style[prop]);
      expect(addRevision.style[prop]).not.toBe("");
    }
  });

  it("says nothing needs input on a Project with no registrations", async () => {
    show();
    const panel = await screen.findByRole("region", { name: "남은 일" });
    expect(within(panel).getByText("입력이 필요한 System이 없습니다")).toBeInTheDocument();
  });

  it("returns to the remembered overview list", async () => {
    sessionStorage.setItem("reg:overview", "/overview?team=all&scroll=300");
    show();
    expect(await screen.findByRole("link", { name: "← Project System 현황" })).toHaveAttribute(
      "href",
      "/overview?team=all&scroll=300",
    );
    sessionStorage.clear();
  });

  it("puts [+ Revision 추가] before [+ System 추가], both primary, and adds a Revision", async () => {
    let hubCalls = 0;
    let body: unknown;
    server.use(
      http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
      http.get(`${API}/projects/1/hub`, () => {
        hubCalls++;
        return HttpResponse.json({ ...HUB, revisions: [] });
      }),
      http.get(`${API}/erp/projects/PRJ1/revisions`, () =>
        HttpResponse.json([{ name: "EVT0", erpName: "EVT0", added: false, milestones: [] }]),
      ),
      http.post(`${API}/projects/1/revisions`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 13, name: "EVT0", milestones: [] }, { status: 201 });
      }),
    );
    renderAt(
      <Routes>
        <Route path="/projects/:pid" element={<ProjectHubPage />} />
      </Routes>,
      "/projects/1",
    );
    const addRevision = await screen.findByRole("button", { name: "+ Revision 추가" });
    const addSystem = screen.getByRole("link", { name: "+ System 추가" });
    expect(
      addRevision.compareDocumentPosition(addSystem) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(addRevision).toHaveClass("ant-btn-primary");
    expect(addSystem).toHaveStyle({ background: C.primary });

    await userEvent.click(addRevision);
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(await within(dialog).findByRole("radio", { name: /EVT0/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
    await waitFor(() => expect(body).toEqual({ name: "EVT0" }));
    await waitFor(() => expect(hubCalls).toBe(2));
  });

  it("says in one line under each card what its Systems are", async () => {
    show({ ...HUB, revisions: [] });
    await screen.findByRole("heading", { name: "A-Chip Platform" });
    expect(
      screen.getByText("Revision과 관계없이 Project에 한 번 추가하는 System"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "EVT0, EVT1처럼 개발 차수마다 추가하는 System. Revision이 없으면 먼저 [+ Revision 추가]로 만드세요",
      ),
    ).toBeInTheDocument();
  });

  it("draws 입력 필요 in the table as a hoverable button; other statuses stay badges that hint on hover", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    const button = screen.getByText("입력하기 · 필수 2 ›");
    expect(button).toHaveStyle({ color: "#fff" });
    expect(button).toHaveClass("reg-need-btn");
    // the other statuses stay badges, marked so CSS underlines them and adds › on hover
    const done = within(card("Project 공통 System")).getByRole("link", { name: "등록 완료" });
    expect(done).toHaveClass("reg-status-link");
    expect(done).not.toHaveTextContent("입력하기");
    // no legend line: the panel's section titles explain the button
    expect(screen.queryByText(/^입력하기:/)).not.toBeInTheDocument();
  });

  it("shows a notice for a missing project", async () => {
    server.use(
      http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
      http.get(`${API}/projects/1/hub`, () =>
        HttpResponse.json(
          { code: "NOT_FOUND", message: "Project가 없습니다", fields: [] },
          { status: 404 },
        ),
      ),
    );
    renderAt(
      <Routes>
        <Route path="/projects/:pid" element={<ProjectHubPage />} />
      </Routes>,
      "/projects/1",
    );
    expect(await screen.findByText("Project가 없습니다")).toBeInTheDocument();
  });
});
