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

describe("ProjectHubPage (S3 상세 모드)", () => {
  it("shows the steps, the project card and the Revision columns", async () => {
    show();
    expect(await screen.findByText("A칩")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← 등록 현황" })).toHaveAttribute("href", "/overview");
    const steps = screen.getAllByRole("listitem").map((s) => s.getAttribute("data-done"));
    expect(steps).toEqual(["true", "true", "false"]);
    expect(screen.getByText("EVT1")).toBeInTheDocument();
    expect(screen.getByText("Project 공통 System")).toBeInTheDocument();
  });

  it("shows registered Systems and links empty cells to System 추가", async () => {
    show({
      ...HUB,
      revisions: [
        { id: 11, name: "EVT1", mto: null, milestones: [] },
        { id: 12, name: "EVT2", mto: null, milestones: [] },
      ],
      commonSystems: [
        { systemId: 4, name: "Jira", registrationId: 20, status: "IN_PROGRESS", missingCount: 0 },
      ],
      revisionMatrix: [
        {
          systemId: 3,
          name: "DVFS",
          predecessors: [],
          defaultSystem: false,
          cells: { "11": { registrationId: 30, status: "INCOMPLETE", missingCount: 2 } },
        },
      ],
    });
    const jira = await screen.findByRole("link", { name: /Jira/ });
    expect(jira).toHaveAttribute("href", "/registrations/20");
    expect(screen.getByRole("link", { name: /입력 필요 2/ })).toHaveAttribute(
      "href",
      "/registrations/30",
    );
    expect(screen.getByRole("link", { name: "DVFS EVT2 + 추가" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=12&system=3",
    );
    // One way in, whatever the System's Scope (spec.md → Project 허브).
    expect(screen.getByRole("link", { name: "+ System 추가" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new",
    );
    const steps = screen.getAllByRole("listitem").map((s) => s.getAttribute("data-done"));
    expect(steps).toEqual(["true", "true", "true"]);
    expect(screen.getByText("Revision (2)")).toBeInTheDocument();
    expect(screen.getByText("System (2)")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("System 찾기"), "zz");
    expect(screen.queryByText("DVFS")).not.toBeInTheDocument();
  });

  it("shows recommended Systems as dashed chips and cells (P7)", async () => {
    show({
      ...HUB,
      revisions: [
        { id: 11, name: "EVT0", mto: null, milestones: [] },
        { id: 12, name: "EVT1", mto: null, milestones: [] },
      ],
      commonSystems: [
        {
          systemId: 9,
          name: "LibMgr",
          registrationId: null,
          recommend: [{ kind: "DEFAULT_SYSTEM", predecessors: [] }],
        },
      ],
      revisionMatrix: [
        {
          systemId: 7,
          name: "Perf",
          predecessors: ["DVFS"],
          defaultSystem: true,
          cells: {
            "11": { registrationId: 33, status: "IN_PROGRESS", missingCount: 0 },
            "12": {
              registrationId: null,
              daysLeft: 14,
              recommend: [{ kind: "ALARM_DUE", milestone: "ML2", daysLeft: 14, predecessors: [] }],
            },
          },
        },
      ],
      recommendedOnly: [
        {
          systemId: 11,
          name: "PowerSim",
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
    });
    expect(await screen.findByRole("link", { name: "LibMgr 추천: 기본 System" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?system=9",
    );
    expect(screen.getByRole("link", { name: "추천: 알람 ML2 D-14" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=12&system=7",
    );
    expect(screen.getAllByText("선행 DVFS")).toHaveLength(2);
    expect(screen.getByText("기본")).toBeInTheDocument();
    expect(screen.getByText("추천 · 아직 어느 Revision에도 없음")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "추천: DVFS의 후행" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=11&system=11",
    );
    // the empty EVT1 cell of PowerSim still offers + 추가
    expect(screen.getByRole("link", { name: "PowerSim EVT1 + 추가" })).toBeInTheDocument();
    expect(screen.getByText("등록 1 · 추천 2")).toBeInTheDocument();
  });

  it("offers 관리 of teams and aliases to an ADMIN only", async () => {
    show(HUB, ADMIN_ME);
    expect(await screen.findAllByRole("button", { name: "관리" })).toHaveLength(2);
  });

  it("returns to the remembered overview list", async () => {
    sessionStorage.setItem("reg:overview", "/overview?team=all&scroll=300");
    show();
    expect(await screen.findByRole("link", { name: "← 등록 현황" })).toHaveAttribute(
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
