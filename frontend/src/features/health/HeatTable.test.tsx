import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Heatmap } from "../../api/types";
import { renderAt } from "../../test/render";
import { HeatTable } from "./HeatTable";

const DATA: Heatmap = {
  summary: { ERROR: 1, WARNING: 0, INCOMPLETE: 0, OK: 2, DONE: 0, DEACTIVATED: 0 },
  columns: [
    { systemId: 3, name: "DVFS", scope: "PR" },
    { systemId: 1, name: "JIRA", scope: "P" },
    { systemId: 2, name: "BusCfg", scope: "P" },
  ],
  rows: [
    {
      projectId: 10,
      displayName: "A칩",
      productType: "SOC",
      cells: {
        "3": {
          state: "ERROR",
          detail: [
            {
              registrationId: 31,
              revisionName: "EVT1",
              state: "ERROR",
              message: "spec 경로 없음",
              streak: 3,
              checkedAt: "2026-10-05T14:00:00",
              noCheck: false,
            },
            {
              registrationId: 30,
              revisionName: "EVT0",
              state: "OK",
              message: "문제 없음",
              streak: 0,
              checkedAt: "2026-10-05T14:00:00",
              noCheck: false,
            },
          ],
        },
        "1": {
          state: "OK",
          detail: [
            {
              registrationId: 12,
              revisionName: null,
              state: "OK",
              message: null,
              streak: 0,
              checkedAt: null,
              noCheck: true,
            },
          ],
        },
      },
    },
  ],
  checkedAt: "2026-10-05T14:00:00",
  projectOptions: [{ projectId: 10, displayName: "A칩" }],
};

const ptype = (code: string) => ({ SOC: "SoC" })[code] ?? code;

describe("HeatTable (S6 히트맵)", () => {
  it("puts P Systems before PR Systems and marks each cell by its state", () => {
    renderAt(<HeatTable data={DATA} view="project" productType={ptype} onOpen={() => {}} />);
    const heads = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(heads).toEqual([
      "Project",
      "Per Project (P)",
      "Per Revision (PR)",
      "JIRAP",
      "BusCfgP",
      "DVFSPR",
    ]);
    expect(screen.getByRole("columnheader", { name: "Per Project (P)" })).toHaveAttribute(
      "colspan",
      "2",
    );
    // a column head opens the System's S12 page
    const dvfs = screen.getByRole("columnheader", { name: /^DVFS/ });
    expect(within(dvfs).getByRole("link", { name: "DVFS" })).toHaveAttribute("href", "/systems/3");
    const row = screen.getByRole("row", { name: /A칩/ });
    expect(within(row).getByText("SoC")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "A칩" })).toHaveAttribute("href", "/projects/10");
    expect(within(row).getByLabelText("DVFS: Error")).toBeInTheDocument();
    expect(within(row).getByLabelText("JIRA: Healthy")).toBeInTheDocument();
    expect(within(row).getByLabelText("BusCfg: Not added")).toBeInTheDocument();
    // the state is written in the cell, not shown by colour alone
    expect(within(row).getByLabelText("DVFS: Error")).toHaveTextContent("Error");
    expect(within(row).getByLabelText("BusCfg: Not added")).toHaveTextContent("Not added");
  });

  it("writes 공통 in the P cells of a Project's later Revision rows", () => {
    const data = {
      ...DATA,
      rows: [
        { ...DATA.rows[0], revisionId: 5, revisionName: "EVT0" },
        { ...DATA.rows[0], revisionId: 6, revisionName: "EVT1" },
      ],
    };
    renderAt(<HeatTable data={data} view="revision" productType={ptype} onOpen={() => {}} />);
    const second = screen.getAllByRole("row").at(-1)!;
    expect(within(second).getAllByText("Per Project")).toHaveLength(2);
    expect(within(second).getByLabelText("DVFS: Error")).toBeInTheDocument();
  });

  it("labels only the groups there are", () => {
    const data = { ...DATA, columns: DATA.columns.filter((c) => c.scope === "PR") };
    renderAt(<HeatTable data={data} view="project" productType={ptype} onOpen={() => {}} />);
    const heads = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(heads).toEqual(["Project", "Per Revision (PR)", "DVFSPR"]);
  });

  it("opens a registered cell", async () => {
    const onOpen = vi.fn();
    renderAt(<HeatTable data={DATA} view="project" productType={ptype} onOpen={onOpen} />);
    await userEvent.click(screen.getByLabelText("DVFS: Error"));
    expect(onOpen).toHaveBeenCalledWith(DATA.rows[0], DATA.columns[0]);
  });

  it("explains a cell on hover: results per Revision and no-check", async () => {
    renderAt(<HeatTable data={DATA} view="project" productType={ptype} onOpen={() => {}} />);
    await userEvent.hover(screen.getByLabelText("DVFS: Error"));
    const tip = await screen.findByRole("tooltip");
    expect(tip).toHaveTextContent("DVFS · A칩");
    expect(tip).toHaveTextContent("EVT1Error3 in a row · spec 경로 없음");
    expect(tip).toHaveTextContent("EVT0Healthy");
    expect(tip).toHaveTextContent("Last checked 10-05 14:00");
    await userEvent.hover(screen.getByLabelText("JIRA: Healthy"));
    expect(await screen.findByText("No check")).toBeInTheDocument();
  });

  it("shows the Revision in the Revision view", () => {
    const data = {
      ...DATA,
      rows: [{ ...DATA.rows[0], revisionId: 5, revisionName: "EVT0" }],
    };
    renderAt(<HeatTable data={data} view="revision" productType={ptype} onOpen={() => {}} />);
    expect(screen.getByRole("row", { name: /A칩.*EVT0/ })).toBeInTheDocument();
  });

  it("says when there is nothing to show", () => {
    renderAt(
      <HeatTable
        data={{ ...DATA, rows: [], columns: [] }}
        view="project"
        productType={ptype}
        onOpen={() => {}}
      />,
    );
    expect(screen.getByText("No Projects to show")).toBeInTheDocument();
  });
});
