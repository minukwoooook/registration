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
    expect(screen.getByLabelText("오류")).toBeInTheDocument();
  });

  it("is the faint dot when nothing is registered", () => {
    render(<HeatSquare state={null} />);
    expect(screen.getByLabelText("미등록")).toBeInTheDocument();
  });
});

describe("HeatBadge", () => {
  it("writes the state name next to its dot, not colour alone", () => {
    render(<HeatBadge state="DONE" />);
    const badge = screen.getByText("지원 종료");
    expect(badge.closest("[data-heat]")).toHaveStyle({ background: STATE.end.bg });
  });

  it("writes 미등록 when nothing is registered", () => {
    render(<HeatBadge state={null} />);
    expect(screen.getByText("미등록")).toBeInTheDocument();
  });
});
