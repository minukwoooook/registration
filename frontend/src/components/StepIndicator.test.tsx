import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StepIndicator } from "./StepIndicator";

describe("StepIndicator", () => {
  it("shows the three steps and which are done without forcing an order", () => {
    render(<StepIndicator project revision={false} system />);
    const steps = screen.getAllByRole("listitem");
    expect(steps.map((s) => s.textContent)).toEqual(["✓Project", "2Revision", "✓System"]);
    expect(steps.map((s) => s.getAttribute("data-done"))).toEqual(["true", "false", "true"]);
  });

  it("marks the first open step as current and shows the counts", () => {
    render(<StepIndicator project revision system={false} revisionCount={2} systemCount={9} />);
    const steps = screen.getAllByRole("listitem");
    expect(steps.map((s) => s.textContent)).toEqual(["✓Project", "✓Revision (2)", "3System (9)"]);
    expect(steps.map((s) => s.getAttribute("data-current"))).toEqual(["false", "false", "true"]);
  });
});
