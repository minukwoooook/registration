import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { OverviewRow, OverviewSystemRow, OverviewTask } from "../../api/types";
import { renderAt } from "../../test/render";
import { ProjectTable, SystemTable } from "./OverviewTables";

const ALARM = {
  kind: "ALARM_DUE",
  milestone: "ML2",
  milestoneDate: "2026-05-15",
  daysLeft: 14,
  successors: [],
};
const task = (t: Partial<OverviewTask>): OverviewTask => ({
  kind: "ADD_NEEDED",
  systemId: 7,
  systemName: "Perf",
  revisionId: 5,
  revisionName: "EVT1",
  registrationId: null,
  missingCount: null,
  daysLeft: 14,
  recommend: [ALARM],
  ...t,
});

const ROW: OverviewRow = {
  projectId: 1,
  code: "PRJ1",
  displayName: "A칩",
  plmName: "A-Chip Platform",
  productType: "SOC",
  status: "ONGOING",
  revisionCount: 2,
  praDate: "2099-07-22",
  revisions: [
    { revisionId: 4, name: "EVT0" },
    { revisionId: 5, name: "EVT1" },
  ],
  counts: { registered: 9, inProgress: 6, incomplete: 2, addNeeded: 1 },
  tasks: [
    task({}),
    task({
      kind: "INCOMPLETE",
      systemId: 3,
      systemName: "BusCfg",
      revisionId: null,
      revisionName: null,
      registrationId: 31,
      missingCount: 2,
      daysLeft: null,
      recommend: [],
    }),
  ],
};
const EMPTY: OverviewRow = {
  ...ROW,
  projectId: 4,
  code: "PRJ4",
  displayName: "D커스텀",
  plmName: null,
  productType: null,
  status: "CLOSED",
  revisionCount: 0,
  praDate: null,
  revisions: [],
  counts: { registered: 0, inProgress: 0, incomplete: 0, addNeeded: 0 },
  tasks: [],
};
const ptype = (code: string) => (code === "SOC" ? "SoC" : code);

function showProjects(
  rows: OverviewRow[],
  props: { onPreview?: () => void; onLeave?: () => void } = {},
) {
  return renderAt(
    <ProjectTable
      rows={rows}
      productType={ptype}
      onLeave={props.onLeave ?? vi.fn()}
      onPreview={props.onPreview ?? vi.fn()}
      empty={<p>빈 결과</p>}
    />,
  );
}

describe("ProjectTable (S1 Project 기준)", () => {
  it("has the five columns and no count, sort or progress column (ADR-0038)", () => {
    showProjects([ROW]);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Project",
      "Revision",
      "To-do",
      "PRA Date",
      "System",
    ]);
    expect(screen.queryByRole("img", { name: /진행:/ })).not.toBeInTheDocument();
  });

  it("links only the Project Code to the hub, with the display name, type and state below", async () => {
    const onLeave = vi.fn();
    showProjects([ROW, EMPTY], { onLeave });
    // The code, not the PLM name: Projects may share a PLM Project (ADR-0048).
    const name = screen.getByRole("link", { name: "PRJ1" });
    expect(name).toHaveAttribute("href", "/projects/1");
    const row = name.closest("tr")!;
    expect(within(row).getByText("A칩")).toHaveClass("reg-sub");
    expect(within(row).queryByText("A-Chip Platform")).not.toBeInTheDocument();
    expect(within(row).getByText("SoC")).toBeInTheDocument();
    expect(within(row).getByText("Ongoing")).toBeInTheDocument();
    // No PLM name (LOCAL): the same code and display name.
    const closed = screen.getByRole("link", { name: "PRJ4" }).closest("tr")!;
    expect(within(closed).getByText("D커스텀")).toHaveClass("reg-sub");
    expect(within(closed).getByText("Closed")).toBeInTheDocument();
    await userEvent.click(row.querySelector("td")!); // a cell is not a link
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("lists the Revision names, or says there is none", () => {
    showProjects([ROW, EMPTY]);
    const list = screen.getByRole("list", { name: "A칩 Revision" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["EVT0", "EVT1"]);
    expect(screen.getByText("No Revisions added")).toBeInTheDocument();
  });

  it("links each 남은 일 card to S4 or S5 with its reason", () => {
    showProjects([ROW]);
    const add = screen.getByRole("link", { name: "Add Perf EVT1" });
    expect(add).toHaveAttribute("href", "/projects/1/systems/new?revision=5&system=7");
    expect(add).toHaveTextContent("Add by ML2 (26-05-15) · D-14");
    const input = screen.getByRole("link", { name: "Enter details for BusCfg Per Project" });
    expect(input).toHaveAttribute("href", "/registrations/31");
    expect(input).toHaveTextContent("2 required fields left");
  });

  it("outlines an overdue card", () => {
    showProjects([
      { ...ROW, tasks: [task({ daysLeft: -3, recommend: [{ ...ALARM, daysLeft: -3 }] })] },
    ]);
    expect(screen.getByRole("link", { name: "Add Perf EVT1" })).toHaveClass(
      "reg-work-task-overdue",
    );
  });

  it("shows two cards, then all of them and back", async () => {
    const tasks = ["A", "B", "C"].map((n, i) => task({ systemId: i, systemName: n }));
    showProjects([{ ...ROW, tasks }]);
    expect(screen.queryByRole("link", { name: "Add C EVT1" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show all to-dos" }));
    expect(screen.getByRole("link", { name: "Add C EVT1" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show less" }));
    expect(screen.queryByRole("link", { name: "Add C EVT1" })).not.toBeInTheDocument();
  });

  it("says why a row has no card", () => {
    showProjects([{ ...ROW, tasks: [] }, EMPTY]);
    expect(screen.getByText("Nothing to enter or add in this range.")).toBeInTheDocument();
    expect(screen.getByText("No Systems added yet.")).toBeInTheDocument();
  });

  it("writes the PRA Date, PRA 미정 and PRA 경과", () => {
    showProjects([
      ROW,
      { ...EMPTY },
      {
        ...ROW,
        projectId: 9,
        code: "OLD9",
        displayName: "옛칩",
        plmName: null,
        praDate: "2020-01-01",
      },
    ]);
    expect(screen.getByText("2099-07-22")).toBeInTheDocument();
    expect(screen.getByText("PRA not set")).toBeInTheDocument();
    const old = screen.getByRole("link", { name: "OLD9" }).closest("tr")!;
    expect(within(old).getByText("PRA passed")).toBeInTheDocument();
    expect(screen.getAllByText("PRA passed")).toHaveLength(1);
  });

  it("explains PRA Date from the header's help button", async () => {
    showProjects([ROW]);
    await userEvent.hover(screen.getByRole("button", { name: "About PRA Date" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("PRA Date · default support end");
  });

  it("opens the System preview and links [+ System 추가] to S4", async () => {
    const onPreview = vi.fn();
    showProjects([ROW], { onPreview });
    await userEvent.click(screen.getByRole("button", { name: "View A칩 Systems" }));
    expect(onPreview).toHaveBeenCalledWith(ROW);
    expect(screen.getByRole("link", { name: "Add System to A칩" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new",
    );
  });

  it("shows the given empty result", () => {
    showProjects([]);
    expect(screen.getByText("빈 결과")).toBeInTheDocument();
  });
});

const SYSTEM: OverviewSystemRow = {
  systemId: 7,
  name: "Perf",
  scope: "PR",
  ownerNames: [],
  counts: { inProgress: 1, incomplete: 1, done: 0, deactivated: 0, addNeeded: 1 },
  chips: [
    {
      projectId: 1,
      displayName: "A칩",
      revisionId: 4,
      revisionName: "EVT0",
      registrationId: 33,
      status: "IN_PROGRESS",
    },
    {
      projectId: 1,
      displayName: "A칩",
      revisionId: 5,
      revisionName: "EVT1",
      registrationId: null,
      status: null,
      daysLeft: 14,
      recommend: [ALARM],
    },
    {
      projectId: 2,
      displayName: "B칩",
      revisionId: 8,
      revisionName: "EVT0",
      registrationId: 40,
      status: "INCOMPLETE",
      missingCount: 1,
    },
  ],
};

function showSystems(rows: OverviewSystemRow[], onPick = vi.fn()) {
  renderAt(
    <SystemTable
      rows={rows}
      groupOf={() => "Power"}
      onLeave={vi.fn()}
      onPick={onPick}
      empty={<p>빈 결과</p>}
    />,
  );
  return onPick;
}

describe("SystemTable (S1 System 기준)", () => {
  it("names the System (→ S12) with its group and scope, and offers [+ Project에 추가]", async () => {
    const onPick = showSystems([SYSTEM]);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "System",
      "Added to (Project · Revision)",
      "To-do",
    ]);
    expect(screen.getByRole("link", { name: "Perf" })).toHaveAttribute("href", "/systems/7");
    const cell = screen.getByRole("link", { name: "Perf" }).closest("td")!;
    expect(cell).toHaveTextContent("Power");
    expect(cell).toHaveTextContent("Per Revision");
    await userEvent.click(screen.getByRole("button", { name: "Add Perf to a Project" }));
    expect(onPick).toHaveBeenCalledWith(SYSTEM);
  });

  it("groups the Registrations by Project, each → S5", () => {
    showSystems([SYSTEM]);
    expect(screen.getByRole("link", { name: "A칩" })).toHaveAttribute("href", "/projects/1");
    expect(
      screen.getByRole("link", { name: "Enter details for Perf in A칩 EVT0" }),
    ).toHaveAttribute("href", "/registrations/33");
    // the unregistered cell is a 남은 일 card, not a Registration
    expect(
      screen.queryByRole("link", { name: "Enter details for Perf in A칩 EVT1" }),
    ).not.toBeInTheDocument();
  });

  it("lists its 남은 일 by Project", () => {
    showSystems([SYSTEM]);
    expect(screen.getByRole("link", { name: "Add A칩 EVT1" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=5&system=7",
    );
    expect(screen.getByRole("link", { name: "Enter details for B칩 EVT0" })).toHaveAttribute(
      "href",
      "/registrations/40",
    );
  });

  it("shows three Projects, then all of them", async () => {
    const chips = ["P1", "P2", "P3", "P4"].map((n, i) => ({
      projectId: i + 1,
      displayName: n,
      revisionId: 4,
      revisionName: "EVT0",
      registrationId: 100 + i,
      status: "IN_PROGRESS",
    }));
    showSystems([{ ...SYSTEM, chips }]);
    expect(screen.queryByRole("link", { name: "P4" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show all Projects" }));
    expect(screen.getByRole("link", { name: "P4" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show fewer Projects" })).toBeInTheDocument();
  });

  it("says when nothing is added or to do in range", () => {
    showSystems([{ ...SYSTEM, chips: [] }]);
    expect(screen.getByText("Not added to any Project in this range.")).toBeInTheDocument();
    expect(screen.getByText("Nothing to enter or add in this range.")).toBeInTheDocument();
  });
});
