import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { STATE } from "../app/theme";
import { HealthBadge, HeatBadge, HeatSquare } from "./HealthBadge";

describe("HealthBadge", () => {
  it("shows a check result", () => {
    render(<HealthBadge status="WARN" />);
    expect(screen.getByText("WARN")).toBeInTheDocument();
  });
});

describe("HeatSquare", () => {
  it("names its heatmap state for screen readers", () => {
    render(<HeatSquare state="ERROR" />);
    expect(screen.getByLabelText("Error")).toBeInTheDocument();
  });

  it("is the faint dot when nothing is registered", () => {
    render(<HeatSquare state={null} />);
    expect(screen.getByLabelText("Not added")).toBeInTheDocument();
  });
});

describe("HeatBadge", () => {
  it("writes the state name next to its dot, not colour alone", () => {
    render(<HeatBadge state="DONE" />);
    const badge = screen.getByText("Support ended");
    expect(badge.closest("[data-heat]")).toHaveStyle({ background: STATE.end.bg });
  });

  it("shows 입력 필요 in the PM action orange", () => {
    render(<HeatBadge state="INCOMPLETE" />);
    expect(screen.getByText("Needs input").closest("[data-heat]")).toHaveStyle({
      background: "#fdf0e8",
      color: "#a85524",
    });
  });

  it("writes 추가 전 when nothing is registered", () => {
    render(<HeatBadge state={null} />);
    expect(screen.getByText("Not added")).toBeInTheDocument();
  });
});
