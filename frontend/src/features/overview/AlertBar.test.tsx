import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { OverviewAlert } from "../../api/types";
import { C } from "../../app/theme";
import { renderAt } from "../../test/render";
import { AlertBar } from "./AlertBar";

const due = (n: number, daysLeft: number): OverviewAlert => ({
  kind: "DUE_SOON",
  projectId: 1,
  revisionId: 5,
  systemId: n,
  registrationId: null,
  label: `A칩/EVT1 · S${n}`,
  missingCount: null,
  daysLeft,
  successors: [],
  target: { screen: "S4" },
});

const incomplete: OverviewAlert = {
  kind: "INCOMPLETE",
  projectId: 1,
  revisionId: null,
  systemId: 3,
  registrationId: 31,
  label: "A칩 · BusCfg",
  missingCount: 2,
  daysLeft: 7,
  successors: [],
  target: { screen: "S5" },
};

const missing: OverviewAlert = {
  kind: "MISSING_PREDECESSOR",
  projectId: 1,
  revisionId: 5,
  systemId: 8,
  registrationId: null,
  label: "A칩/EVT1 · dv dashboard",
  missingCount: null,
  daysLeft: null,
  successors: ["Bus Config", "Sim"],
  target: { screen: "S4" },
};

describe("AlertBar (Project 알림)", () => {
  it("names the bar and adds the filter scope after it in grey", () => {
    const { unmount } = renderAt(<AlertBar alerts={[]} scope={[]} />);
    expect(screen.getByText("Project 알림")).toBeInTheDocument();
    expect(screen.queryByText(/·/)).not.toBeInTheDocument();
    unmount();
    renderAt(<AlertBar alerts={[]} scope={["내 팀", "Power 그룹", "Perf"]} />);
    expect(screen.getByText("Project 알림")).toBeInTheDocument();
    expect(screen.getByText("· 내 팀 · Power 그룹 · Perf")).toHaveStyle({ color: C.muted });
  });

  it("links 추가 필요 to S4, 입력 필요 to S5", () => {
    renderAt(<AlertBar alerts={[due(7, 14), incomplete]} scope={[]} />);
    expect(screen.getByRole("link", { name: "A칩/EVT1 · S7 D-14" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=5&system=7",
    );
    expect(screen.getByRole("link", { name: "A칩 · BusCfg 입력 필요 2 · D-7" })).toHaveAttribute(
      "href",
      "/registrations/31",
    );
  });

  it("has no head counts, divider or text symbols: the summary panel holds the counts", () => {
    renderAt(<AlertBar alerts={[due(7, 14), incomplete, missing]} scope={[]} />);
    expect(screen.queryByText("추가 필요")).not.toBeInTheDocument();
    expect(screen.queryByText("입력 필요")).not.toBeInTheDocument();
    expect(screen.queryByText("|")).not.toBeInTheDocument();
    for (const link of screen.getAllByRole("link")) expect(link.textContent).not.toMatch(/[◐!]/);
  });

  it("names a missing predecessor after its successors and links it to S4", () => {
    renderAt(<AlertBar alerts={[missing]} scope={[]} />);
    const link = screen.getByRole("link", {
      name: "A칩/EVT1 · dv dashboard · Bus Config, Sim의 선행 시스템",
    });
    expect(link).toHaveAttribute("href", "/projects/1/systems/new?revision=5&system=8");
    expect(link).toHaveStyle({ color: "#a85524", border: "1px solid #a85524" });
  });

  it("shows both PM actions in the same orange: 입력 필요 filled, 추가 필요 outlined", () => {
    renderAt(<AlertBar alerts={[due(7, 14), incomplete]} scope={[]} />);
    expect(screen.getByRole("link", { name: "A칩 · BusCfg 입력 필요 2 · D-7" })).toHaveStyle({
      color: "#a85524",
      background: "#fdf0e8",
    });
    expect(screen.getByRole("link", { name: "A칩/EVT1 · S7 D-14" })).toHaveStyle({
      color: "#a85524",
      border: "1px solid #a85524",
    });
  });

  it("links a P System without a Revision", () => {
    renderAt(
      <AlertBar alerts={[{ ...due(9, 3), revisionId: null, label: "A칩 · JIRA" }]} scope={[]} />,
    );
    expect(screen.getByRole("link", { name: "A칩 · JIRA D-3" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?system=9",
    );
  });

  it("shows five chips, then all on [모두 보기]", async () => {
    renderAt(<AlertBar alerts={[1, 2, 3, 4, 5, 6, 7].map((n) => due(n, n))} scope={[]} />);
    expect(screen.getAllByRole("link")).toHaveLength(5);
    await userEvent.click(screen.getByRole("button", { name: "모두 보기 (7)" }));
    expect(screen.getAllByRole("link")).toHaveLength(7);
    expect(screen.getByRole("button", { name: "접기" })).toBeInTheDocument();
  });

  it("says when there is nothing to do", () => {
    renderAt(<AlertBar alerts={[]} scope={[]} />);
    expect(screen.getByText("처리할 알림이 없습니다")).toBeInTheDocument();
  });
});
