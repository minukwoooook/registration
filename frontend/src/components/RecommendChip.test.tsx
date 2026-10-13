import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderAt } from "../test/render";
import { RecommendChip } from "./RecommendChip";

describe("RecommendChip", () => {
  it("links a dashed chip with the first reason to the System 추가 screen", () => {
    renderAt(
      <RecommendChip
        name="LibMgr"
        reasons={[{ kind: "DEFAULT_SYSTEM", predecessors: [] }]}
        to="/projects/1/systems/new?system=9"
      />,
    );
    const link = screen.getByRole("link", { name: "LibMgr 추천: 기본 System" });
    expect(link).toHaveAttribute("href", "/projects/1/systems/new?system=9");
    expect(link).toHaveTextContent("+LibMgr 기본 System");
    expect(link).toHaveAttribute("data-due", "none");
  });

  it("shows a due alarm as D-N in a bold chip", () => {
    renderAt(
      <RecommendChip
        reasons={[
          { kind: "ALARM_DUE", milestone: "ML2", daysLeft: 14, predecessors: [] },
          { kind: "DEFAULT_SYSTEM", predecessors: [] },
        ]}
        daysLeft={14}
        to="/x"
      />,
    );
    const link = screen.getByRole("link", { name: "추천: 알람 ML2 D-14, 기본 System" });
    expect(link).toHaveTextContent("!추가 ML2 D-14");
    expect(link).toHaveAttribute("data-due", "soon");
  });

  it("marks a passed Milestone as overdue", () => {
    renderAt(
      <RecommendChip
        reasons={[{ kind: "ALARM_DUE", milestone: "ML2", daysLeft: -3, predecessors: [] }]}
        daysLeft={-3}
        to="/x"
      />,
    );
    expect(screen.getByRole("link")).toHaveTextContent("!추가 ML2 D+3");
    expect(screen.getByRole("link")).toHaveAttribute("data-due", "overdue");
  });

  it("as a target chip with a label, shows no reason but keeps a due alarm", () => {
    renderAt(
      <>
        <RecommendChip
          name="EVT0"
          label="PowerSim EVT0 등록"
          reasons={[{ kind: "SUCCESSOR_OF_REGISTERED", predecessors: ["DVFS"] }]}
          to="/a"
        />
        <RecommendChip
          name="EVT1"
          label="PowerSim EVT1 등록"
          reasons={[{ kind: "ALARM_DUE", milestone: "ML2", daysLeft: -3, predecessors: [] }]}
          daysLeft={-3}
          to="/b"
        />
      </>,
    );
    expect(screen.getByRole("link", { name: "PowerSim EVT0 등록" })).toHaveTextContent(/^\+EVT0$/);
    const due = screen.getByRole("link", { name: "PowerSim EVT1 등록" });
    expect(due).toHaveTextContent("!EVT1 ML2 D+3");
    expect(due).toHaveAttribute("data-due", "overdue");
  });
});
