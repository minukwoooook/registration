import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import type { Hub, Me } from "../../api/types";
import { server } from "../../mocks/server";
import { hangulIn } from "../../test/hangul";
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

afterEach(() => sessionStorage.clear());

describe("ProjectHubPage (S3 상세 모드)", () => {
  it("shows the steps, the project card and the Revision columns", async () => {
    show();
    expect(await screen.findByRole("heading", { name: "A-Chip Platform" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Project Systems" })).toHaveAttribute(
      "href",
      "/overview",
    );
    // no step indicator: the order is not a sequence (screens.md → 전역 레이아웃)
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
    expect(screen.getByText("EVT1")).toBeInTheDocument();
    expect(screen.getByText("Per-Project Systems")).toBeInTheDocument();
    expect(screen.getByText("No per-Project Systems added")).toBeInTheDocument();
    // nothing recommended: no recommendation card
    expect(screen.queryByText(/추천 System/)).not.toBeInTheDocument();
  });

  it("shows registered Systems only, in two tables of the same shape", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    const common = card("Per-Project Systems");
    expect(heads(common)).toEqual(["System Group", "System", "Status", "Action"]);
    expect(within(common).getByRole("cell", { name: "Infra" })).toBeInTheDocument();
    expect(within(common).getByText("Jira 프로젝트 연동")).toBeInTheDocument();
    expect(within(common).getByText("Registered")).toBeInTheDocument();
    expect(within(common).getByRole("link", { name: "Edit Jira Per Project" })).toHaveAttribute(
      "href",
      "/registrations/20",
    );
    expect(within(common).queryByText("LibMgr")).not.toBeInTheDocument();

    const matrix = card("Per-Revision Systems");
    expect(heads(matrix).slice(0, 2)).toEqual(["System Group", "System"]);
    expect(within(matrix).getByRole("cell", { name: "Power" })).toHaveAttribute("rowspan", "2");
    expect(within(matrix).getByRole("link", { name: "Edit DVFS EVT1" })).toHaveAttribute(
      "href",
      "/registrations/30",
    );
    expect(within(matrix).getByText("2 required")).toBeInTheDocument();
    expect(within(matrix).getByRole("link", { name: "Add DVFS EVT2" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=12&system=3",
    );
    // a recommended cell is a plain [+ 추가] here; the alarm is in the 남은 일 panel
    const perfEvt2 = within(matrix).getByRole("link", { name: "Add Perf EVT2" });
    expect(perfEvt2).toHaveAttribute("href", "/projects/1/systems/new?revision=12&system=7");
    expect(within(matrix).queryByText(/추천|D\+3/)).not.toBeInTheDocument();
    expect(within(matrix).queryByText("PowerSim")).not.toBeInTheDocument();
    expect(within(matrix).queryByText(/^등록 \d/)).not.toBeInTheDocument();

    // One way in, whatever the System's Scope (spec.md → Project 허브).
    expect(screen.getByRole("link", { name: "+ Add System" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new",
    );
  });

  it("finds Systems in both tables at once, counts what it shows and clears", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    const counts = screen.getByRole("status");
    expect(counts).toHaveTextContent("1 per Project · 2 per Revision");
    expect(within(card("Per-Project Systems")).getByText("1")).toBeInTheDocument();
    expect(within(card("Per-Revision Systems")).getByText("2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();

    const search = screen.getByLabelText("Find System");
    await userEvent.type(search, "PERF");
    expect(counts).toHaveTextContent("0 per Project · 1 per Revision");
    expect(
      within(card("Per-Project Systems")).getByText("No per-Project Systems match"),
    ).toBeInTheDocument();
    const matrix = card("Per-Revision Systems");
    expect(within(matrix).queryByText("DVFS")).not.toBeInTheDocument();
    expect(within(matrix).getByText("Perf")).toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.type(search, "zz");
    expect(within(matrix).getByText("No per-Revision Systems match")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(counts).toHaveTextContent("1 per Project · 2 per Revision");
  });

  it("draws each registered cell as a badge and a separate action: 보기 for 비활성", async () => {
    const off: Hub = {
      ...MIXED,
      revisionMatrix: [
        {
          ...MIXED.revisionMatrix[0],
          cells: {
            ...MIXED.revisionMatrix[0].cells,
            "12": { registrationId: 31, status: "DEACTIVATED", missingCount: 0 },
          },
        },
        MIXED.revisionMatrix[1],
      ],
    };
    show(off);
    await screen.findByText("Jira");
    const matrix = card("Per-Revision Systems");
    expect(within(matrix).getByRole("link", { name: "View DVFS EVT2" })).toHaveAttribute(
      "href",
      "/registrations/31",
    );
    // the badges are not links: the buttons beside them are
    for (const name of ["Registered", "Needs input", "Deactivated"])
      expect(screen.queryByRole("link", { name: new RegExp(name) })).not.toBeInTheDocument();
    expect(screen.queryByText(/입력하기/)).not.toBeInTheDocument();
  });

  it("counts every Registration of the Revision a delete removes, whatever 'System 찾기' shows", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    // the search leaves only Perf; DVFS and Perf are both in EVT1
    await userEvent.type(screen.getByLabelText("Find System"), "Perf");
    await userEvent.click(screen.getByRole("button", { name: "EVT1 menu" }));
    await userEvent.click(await screen.findByText("Delete"));
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "2 added Systems and their values are deleted too. This can't be undone.",
    );
  });

  it("counts the common and the Revision Registrations a Project delete removes", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    // Jira (common) + DVFS and Perf in EVT1; LibMgr is only recommended
    await userEvent.click(screen.getByRole("button", { name: "Project menu" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete Project" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "3 added Systems and their values are deleted too. This can't be undone.",
    );
  });

  it("has no recommendation card: only a due alarm shows, in the 남은 일 panel", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    expect(screen.queryByText(/추천 System/)).not.toBeInTheDocument();
    // a 기본 System recommendation without an alarm is not on the hub
    expect(screen.queryByText("Default System")).not.toBeInTheDocument();
    expect(screen.queryByText("LibMgr")).not.toBeInTheDocument();
    expect(screen.queryByText("PowerSim")).not.toBeInTheDocument();
    const panel = screen.getByRole("region", { name: "To-do" });
    expect(within(panel).getByRole("group", { name: "To-do counts" })).toHaveTextContent(
      "Needs input1Needs adding1",
    );
    // the alarm sentence names no Revision: the target says it
    expect(within(panel).getByText("Add by ML2 (26-09-29) · D+3")).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "Add Perf EVT2" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=12&system=7",
    );
    // 입력 필요 is a line of its own, before the 추가 필요 line
    expect(within(panel).getByText("2 required fields left")).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "Edit DVFS EVT1" })).toHaveAttribute(
      "href",
      "/registrations/30",
    );
  });

  it("puts the add buttons right under the Project card, above the 남은 일 panel and tables", async () => {
    show(MIXED);
    const panel = await screen.findByRole("region", { name: "To-do" });
    const before = (a: Element, b: Element) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
    const addRevision = screen.getByRole("button", { name: "+ Add Revision" });
    const addSystem = screen.getByRole("link", { name: "+ Add System" });
    expect(
      before(screen.getByRole("heading", { name: "A-Chip Platform" }), addRevision),
    ).toBeTruthy();
    expect(before(addSystem, panel)).toBeTruthy();
    expect(before(panel, card("Per-Project Systems"))).toBeTruthy();
  });

  it("draws the two add buttons the same size", async () => {
    show(MIXED);
    const addRevision = await screen.findByRole("button", { name: "+ Add Revision" });
    const addSystem = screen.getByRole("link", { name: "+ Add System" });
    for (const prop of ["height", "padding", "fontSize", "borderRadius"] as const) {
      expect(addRevision.style[prop]).toBe(addSystem.style[prop]);
      expect(addRevision.style[prop]).not.toBe("");
    }
  });

  it("marks a support end with required input left as 미완료 종료 in both tables", async () => {
    show({
      ...MIXED,
      commonSystems: [{ ...MIXED.commonSystems[0], status: "DONE", missingCount: 1 }],
      revisionMatrix: [
        {
          ...MIXED.revisionMatrix[0],
          cells: { "11": { registrationId: 30, status: "DONE", missingCount: 2 } },
        },
      ],
    });
    await screen.findByText("Jira");
    expect(within(card("Per-Project Systems")).getByText("Ended incomplete")).toBeInTheDocument();
    expect(within(card("Per-Revision Systems")).getByText("Ended incomplete")).toBeInTheDocument();
  });

  it("says no request is left on a Project with no registrations", async () => {
    show();
    const panel = await screen.findByRole("region", { name: "To-do" });
    expect(within(panel).getByText("Nothing to enter or add right now")).toBeInTheDocument();
  });

  it("brings back the pressed button and the scroll once when the hub opens again", async () => {
    show(MIXED);
    await screen.findByText("Jira");
    const matrix = card("Per-Revision Systems");
    const edit = within(matrix).getByRole("link", { name: "Edit DVFS EVT1" });
    const scroller = screen.getByRole("region", { name: "Per-Revision Systems table, scrollable" });
    scroller.scrollLeft = 40;
    scroller.scrollTop = 25;
    edit.addEventListener("click", (e) => e.preventDefault());
    await userEvent.click(edit);
    expect(JSON.parse(sessionStorage.getItem("reg:hub:1")!)).toMatchObject({
      focus: "table:3:11",
      matrix: { left: 40, top: 25 },
    });
  });

  it("restores the remembered button, or the same cell's button, then forgets it", async () => {
    // an [+ 추가] pressed before; the cell is registered now, so its [수정] takes the focus
    sessionStorage.setItem(
      "reg:hub:1",
      JSON.stringify({ focus: "work:add:7:12", page: 0, matrix: { left: 0, top: 0 } }),
    );
    show({
      ...MIXED,
      revisionMatrix: [
        MIXED.revisionMatrix[0],
        {
          ...MIXED.revisionMatrix[1],
          cells: {
            ...MIXED.revisionMatrix[1].cells,
            "12": { registrationId: 34, status: "INCOMPLETE", missingCount: 1 },
          },
        },
      ],
    });
    await screen.findByText("Jira");
    const matrix = card("Per-Revision Systems");
    const edit = within(matrix).getByRole("link", { name: "Edit Perf EVT2" });
    await waitFor(() => expect(edit).toHaveFocus());
    expect(sessionStorage.getItem("reg:hub:1")).toBeNull();
  });

  it("puts the focus on the 남은 일 title when the remembered button is gone", async () => {
    sessionStorage.setItem(
      "reg:hub:1",
      JSON.stringify({ focus: "table:99:11", page: 0, matrix: { left: 0, top: 0 } }),
    );
    show(MIXED);
    const title = await screen.findByRole("heading", { name: "To-do" });
    await waitFor(() => expect(title).toHaveFocus());
  });

  it("returns to the remembered overview list", async () => {
    sessionStorage.setItem("reg:overview", "/overview?team=all&scroll=300");
    show();
    expect(await screen.findByRole("link", { name: "Go to Project Systems" })).toHaveAttribute(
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
    const addRevision = await screen.findByRole("button", { name: "+ Add Revision" });
    const addSystem = screen.getByRole("link", { name: "+ Add System" });
    expect(
      addRevision.compareDocumentPosition(addSystem) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(addRevision).toHaveClass("ant-btn-primary");
    expect(addSystem).toHaveStyle({ background: C.primary });

    await userEvent.click(addRevision);
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(await within(dialog).findByRole("radio", { name: /EVT0/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(body).toEqual({ name: "EVT0" }));
    await waitFor(() => expect(hubCalls).toBe(2));
  });

  it("says in one line under each card what its Systems are", async () => {
    show({ ...HUB, revisions: [] });
    await screen.findByRole("heading", { name: "A-Chip Platform" });
    expect(screen.getByText("Added once per Project, regardless of Revision")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Added for each build such as EVT0 or EVT1. If there's no Revision yet, create one with [+ Add Revision].",
      ),
    ).toBeInTheDocument();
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

// P9zze (ADR-0040): the hub is in English. Data keeps its own language: the display name, the
// ADMIN's attribute label and System description, team names.
describe("ProjectHubPage in English (P9zze)", () => {
  const DATA = ["A칩", "담당 사업부", "Jira 프로젝트 연동", "SoC개발팀", "검증팀"];
  const OLD: Hub = {
    ...MIXED,
    project: {
      ...CARD,
      praDate: "2020-01-01",
      erpDiff: [{ field: "praDate", ours: "2020-01-01", erp: "2027-01-31" }],
    },
  };

  it("shows no Korean on the page, its menus and its dialogs", async () => {
    show(OLD);
    await screen.findByText("Jira");
    expect(hangulIn(document.body, DATA)).toEqual([]);

    await userEvent.click(screen.getByRole("button", { name: "Project menu" }));
    await screen.findByRole("menuitem", { name: "Delete Project" });
    await userEvent.click(screen.getByRole("button", { name: "EVT1 menu" }));
    await screen.findByRole("menuitem", { name: "Rename" });
    expect(hangulIn(document.body, DATA)).toEqual([]);
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: "Compare & resync" }));
    await screen.findByRole("dialog", { name: "Compare with ERP" });
    expect(hangulIn(document.body, DATA)).toEqual([]);
    await userEvent.click(screen.getAllByRole("button", { name: "Cancel" }).at(-1)!);

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await screen.findByRole("dialog", { name: "Edit Project details" });
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });

  it("shows no Korean in the Add Revision dialog", async () => {
    show();
    await userEvent.click(await screen.findByRole("button", { name: "+ Add Revision" }));
    await screen.findByRole("dialog", { name: "Add Revision" });
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });
});
