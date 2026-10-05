import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HealthBadge, HeatSquare } from "./HealthBadge";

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

  it("is a dot when nothing is registered", () => {
    render(<HeatSquare state={null} />);
    expect(screen.getByLabelText("미등록")).toBeInTheDocument();
  });
});
