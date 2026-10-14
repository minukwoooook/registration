import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import type { Hub, Me } from "../../api/types";
import { server } from "../../mocks/server";
import { ADMIN_ME, API, meHandler, PM_ME, renderAt } from "../../test/render";
import { CARD, LOOKUPS } from "../../test/projectFixtures";
import { C } from "../../app/theme";
import { ProjectHubPage } from "./ProjectHubPage";

const HUB: Hub = {
  project: CARD,
  revisions: [{ id: 11, name: "EVT1", mto: "2026-07-22", milestones: [] }],
  commonSystems: [],
  revisionMatrix: [],
  recommendedOnly: [],
};

// Registered Jira (P) and DVFS, Perf (PR), with recommendations mixed in as the API sends them.
const MIXED: Hub = {
  ...HUB,
  revisions: [
    { id: 11, name: "EVT1", mto: null, milestones: [] },
    { id: 12, name: "EVT2", mto: null, milestones: [] },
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
      recommend: [{ kind: "DEFAULT_SYSTEM", predecessors: [] }],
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
              predecessors: [],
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
          recommend: [{ kind: "SUCCESSOR_OF_REGISTERED", predecessors: ["DVFS"] }],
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
    expect(await screen.findByText("A칩")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← Project System 현황" })).toHaveAttribute(
      "href",
      "/overview",
    );
    const steps = screen.getAllByRole("listitem").map((s) => s.getAttribute("data-done"));
    expect(steps).toEqual(["true", "true", "false"]);
    expect(screen.getByText("EVT1")).toBeInTheDocument();
    expect(screen.getByText("Project 공통 System")).toBeInTheDocument();
    expect(screen.getByText("등록된 공통 System이 없습니다")).toBeInTheDocument();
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
    expect(within(common).getByRole("link", { name: "입력 완료" })).toHaveAttribute(
      "href",
      "/registrations/20",
    );
    expect(within(common).queryByText("LibMgr")).not.toBeInTheDocument();

    const matrix = card("Revision별 System");
    expect(heads(matrix).slice(0, 2)).toEqual(["System Group", "System"]);
    expect(within(matrix).getByRole("cell", { name: "Power" })).toHaveAttribute("rowspan", "2");
    expect(within(matrix).getByRole("link", { name: /입력 필요 2/ })).toHaveAttribute(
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
    expect(within(matrix).getByText("등록 2")).toBeInTheDocument();

    // One way in, whatever the System's Scope (spec.md → Project 허브).
    expect(screen.getByRole("link", { name: "+ System 추가" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new",
    );
    const steps = screen.getAllByRole("listitem").map((s) => s.getAttribute("data-done"));
    expect(steps).toEqual(["true", "true", "true"]);
    expect(screen.getByText("Revision (2)")).toBeInTheDocument();
    expect(screen.getByText("System (3)")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("System 찾기"), "zz");
    expect(within(matrix).queryByText("DVFS")).not.toBeInTheDocument();
  });

  it("gathers recommendations in their own card, one row per System with its targets", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    const rec = card("추천 System · 아직 등록되지 않음");
    expect(within(rec).getByText("3")).toBeInTheDocument();
    expect(heads(rec)).toEqual(["System Group", "System", "대상", "추천 사유"]);
    expect(within(rec).getByRole("link", { name: "LibMgr Project 공통 등록" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?system=9",
    );
    const perf = within(rec).getByRole("link", { name: "Perf EVT2 등록" });
    expect(perf).toHaveAttribute("href", "/projects/1/systems/new?revision=12&system=7");
    // the chip names the target only; the reason column says what the alarm means
    const overdue = "EVT2 ML2(26-09-29)까지 추가 필요 · 3일 지남";
    expect(perf).toHaveTextContent(/^!EVT2$/);
    expect(perf).toHaveAttribute("data-due", "overdue");
    expect(perf).toHaveAttribute("title", overdue);
    expect(within(rec).getByText(overdue)).toBeInTheDocument();
    expect(within(rec).getByRole("link", { name: "PowerSim EVT1 등록" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=11&system=11",
    );
    expect(within(rec).getByText("DVFS(선행시스템) 등록됨")).toBeInTheDocument();
    expect(within(rec).getByText("기본 System")).toBeInTheDocument();
    expect(within(rec).getByRole("cell", { name: "미분류" })).toBeInTheDocument();
  });

  it("offers 관리 of teams and aliases to an ADMIN only", async () => {
    show(HUB, ADMIN_ME);
    expect(await screen.findAllByRole("button", { name: "관리" })).toHaveLength(2);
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
        return HttpResponse.json({ id: 13, name: "EVT0", mto: null }, { status: 201 });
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
    await waitFor(() => expect(body).toEqual({ name: "EVT0", mto: null }));
    await waitFor(() => expect(hubCalls).toBe(2));
  });

  it("marks the Revision step open when there is no Revision", async () => {
    show({ ...HUB, revisions: [] });
    await screen.findByText("A칩");
    const steps = screen.getAllByRole("listitem").map((s) => s.getAttribute("data-done"));
    expect(steps).toEqual(["true", "false", "false"]);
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
