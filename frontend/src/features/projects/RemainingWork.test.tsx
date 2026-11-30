import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import type { NeedAdd, NeedInput } from "./hubRows";
import { RemainingWork } from "./RemainingWork";

const add = (
  name: string,
  revisionId: number | null,
  target: string | null,
  daysLeft: number,
  systemId: number,
): NeedAdd => ({
  systemId,
  name,
  group: null,
  revisionId,
  target,
  reason: daysLeft < 0 ? "Add by ML2 (26-03-15) · D+3" : "Add by ML3 (26-12-01) · D-14",
  daysLeft,
});

const input = (
  name: string,
  revisionId: number | null,
  target: string | null,
  registrationId: number,
  missing = 2,
): NeedInput => ({
  systemId: registrationId + 100,
  name,
  group: null,
  revisionId,
  target,
  registrationId,
  reason: `${missing} required fields left`,
});

function show(needInput: NeedInput[], needAdd: NeedAdd[]) {
  render(
    <MemoryRouter>
      <RemainingWork needInput={needInput} needAdd={needAdd} addPath="/projects/1/systems/new" />
    </MemoryRouter>,
  );
  return screen.getByRole("region", { name: "To-do" });
}

const ADDS = [add("Wiki", null, null, 14, 8), add("Bus Config", 11, "EVT0", -3, 2)];
const INPUTS = [input("Jira", null, null, 20), input("Zed", 12, "EVT1", 41, 1)];
const lines = (panel: HTMLElement) =>
  within(within(panel).getByRole("list")).getAllByRole("listitem");

describe("RemainingWork (S3 남은 일 패널)", () => {
  it("titles the panel and counts 입력 필요 first and 추가 필요 second", () => {
    const panel = show(INPUTS, ADDS);
    expect(within(panel).getByRole("heading", { name: "To-do" })).toBeInTheDocument();
    const stats = within(panel).getByRole("group", { name: "To-do counts" });
    expect(stats.textContent).toBe("Needs input2Needs adding2");
  });

  it("lists 입력 필요 lines before 추가 필요 lines in one list", () => {
    const panel = show(INPUTS.slice(0, 1), ADDS.slice(0, 1));
    expect(lines(panel).map((li) => li.textContent)).toEqual([
      "Jira2 required fields leftEdit",
      "WikiAdd by ML3 (26-12-01) · D-14Add",
    ]);
  });

  it("opens the input screen from an 입력 필요 line's [수정]", () => {
    const panel = show(INPUTS, []);
    expect(within(panel).getByRole("link", { name: "Edit Jira" })).toHaveAttribute(
      "href",
      "/registrations/20",
    );
    expect(within(panel).getByRole("link", { name: "Edit Zed EVT1" })).toHaveAttribute(
      "href",
      "/registrations/41",
    );
  });

  it("opens System 추가 with the System and Revision chosen from [추가하기]", () => {
    const panel = show([], ADDS);
    expect(within(panel).getByRole("link", { name: "Add Wiki" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?system=8",
    );
    expect(within(panel).getByRole("link", { name: "Add Bus Config EVT0" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=11&system=2",
    );
  });

  it("names the Revision of a Revision별 line and nothing for a Project 공통 one", () => {
    const panel = show(INPUTS.slice(0, 1), ADDS);
    const bus = lines(panel).find((li) => li.textContent?.startsWith("Bus Config"))!;
    expect(within(bus).getByText("EVT0")).toBeInTheDocument();
    expect(panel).not.toHaveTextContent("Per Project");
  });

  it("writes the alarm sentence and marks an overdue one", () => {
    const panel = show([], ADDS);
    expect(within(panel).getByText("Add by ML3 (26-12-01) · D-14")).toHaveAttribute(
      "data-due",
      "soon",
    );
    expect(within(panel).getByText("Add by ML2 (26-03-15) · D+3")).toHaveAttribute(
      "data-due",
      "overdue",
    );
  });

  it("writes a missing predecessor in plain orange, without a due mark", () => {
    const pom: NeedAdd = {
      systemId: 13,
      name: "POM",
      group: null,
      revisionId: 11,
      target: "EVT0",
      reason: "Required by Portal",
      daysLeft: null,
    };
    const panel = show([], [pom]);
    const reason = within(panel).getByText("Required by Portal");
    expect(reason).toHaveAttribute("data-due", "predecessor");
    expect(reason).toHaveStyle({ fontWeight: 400 });
  });

  it("shows three lines or fewer without a fold button", () => {
    const panel = show(INPUTS, ADDS.slice(0, 1));
    expect(lines(panel)).toHaveLength(3);
    expect(within(panel).getByText("Showing 3 of 3")).toBeInTheDocument();
    expect(within(panel).queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the first three of more lines and opens and closes the rest", () => {
    const panel = show(INPUTS, [add("Wiki", null, null, 14, 8), add("Perf", 11, "EVT0", 5, 3)]);
    expect(lines(panel)).toHaveLength(3);
    expect(within(panel).getByText("Showing 3 of 4")).toBeInTheDocument();
    const more = within(panel).getByRole("button", { name: "Show all (4)" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    expect(lines(panel)).toHaveLength(4);
    expect(within(panel).getByText("Showing 4 of 4")).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Show less" }));
    expect(lines(panel)).toHaveLength(3);
  });

  it("names the overdue lines the fold hides, and only those", () => {
    const hidden = show(INPUTS, ADDS); // Wiki third, Bus Config (overdue) hidden
    expect(
      within(hidden).getByRole("button", { name: "Show all (4 · 1 overdue)" }),
    ).toBeInTheDocument();
  });

  it("does not name an overdue line that is already shown", () => {
    const panel = show(INPUTS.slice(0, 1), [ADDS[1], ADDS[0], add("Perf", 11, "EVT0", 5, 3)]);
    expect(within(panel).getByRole("button", { name: "Show all (4)" })).toBeInTheDocument();
  });

  it("says no request is left without declaring the work done, and hides 추가 필요 at 0", () => {
    const panel = show([], []);
    expect(within(panel).getByText("Nothing to enter or add right now")).toBeInTheDocument();
    expect(within(panel).getByRole("group", { name: "To-do counts" })).toHaveTextContent(
      "Needs input0",
    );
    expect(within(panel).queryByText(/Needs adding/)).not.toBeInTheDocument();
    expect(within(panel).queryByRole("list")).not.toBeInTheDocument();
    expect(panel).not.toHaveTextContent(/끝났|완료|all done|complete/i);
  });
});
