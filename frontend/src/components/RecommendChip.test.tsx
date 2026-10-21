import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderAt } from "../test/render";
import { RecommendChip } from "./RecommendChip";

describe("RecommendChip", () => {
  it("links a dashed chip with the first reason to the System 추가 screen", () => {
    renderAt(
      <RecommendChip
        name="LibMgr"
        reasons={[{ kind: "DEFAULT_SYSTEM", predecessors: [], successors: [] }]}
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
          { kind: "ALARM_DUE", milestone: "ML2", daysLeft: 14, predecessors: [], successors: [] },
          { kind: "DEFAULT_SYSTEM", predecessors: [], successors: [] },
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
        reasons={[
          { kind: "ALARM_DUE", milestone: "ML2", daysLeft: -3, predecessors: [], successors: [] },
        ]}
        daysLeft={-3}
        to="/x"
      />,
    );
    expect(screen.getByRole("link")).toHaveTextContent("!추가 ML2 D+3");
    expect(screen.getByRole("link")).toHaveAttribute("data-due", "overdue");
  });

  it("outlines a 추가 필요 alarm in the PM action orange", () => {
    renderAt(
      <RecommendChip
        name="Perf"
        reasons={[
          { kind: "ALARM_DUE", milestone: "ML2", daysLeft: 5, predecessors: [], successors: [] },
        ]}
        daysLeft={5}
        to="/x"
      />,
    );
    expect(screen.getByRole("link")).toHaveStyle({
      color: "#a85524",
      border: "1.5px solid #a85524",
    });
  });

  it("as a target chip with a label, shows only the name (! when due) and the tip on hover", () => {
    renderAt(
      <>
        <RecommendChip
          name="EVT0"
          label="PowerSim EVT0 등록"
          tip="DVFS(선행시스템) 등록됨"
          reasons={[{ kind: "SUCCESSOR_OF_REGISTERED", predecessors: ["DVFS"], successors: [] }]}
          to="/a"
        />
        <RecommendChip
          name="EVT1"
          label="PowerSim EVT1 등록"
          tip="EVT1 ML2(26-09-29)까지 추가 필요 · 3일 지남"
          reasons={[
            { kind: "ALARM_DUE", milestone: "ML2", daysLeft: -3, predecessors: [], successors: [] },
          ]}
          daysLeft={-3}
          to="/b"
        />
      </>,
    );
    const plain = screen.getByRole("link", { name: "PowerSim EVT0 등록" });
    expect(plain).toHaveTextContent(/^\+EVT0$/);
    expect(plain).toHaveAttribute("title", "DVFS(선행시스템) 등록됨");
    const due = screen.getByRole("link", { name: "PowerSim EVT1 등록" });
    expect(due).toHaveTextContent(/^!EVT1$/);
    expect(due).toHaveAttribute("data-due", "overdue");
    expect(due).toHaveAttribute("title", "EVT1 ML2(26-09-29)까지 추가 필요 · 3일 지남");
  });
});
