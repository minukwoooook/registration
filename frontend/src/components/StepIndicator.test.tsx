import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StepIndicator } from "./StepIndicator";

describe("StepIndicator", () => {
  it("shows the three steps and which are done without forcing an order", () => {
    render(<StepIndicator project revision={false} system />);
    const steps = screen.getAllByRole("listitem");
    const text = steps.map((s) => s.textContent?.replace("→", ""));
    expect(text).toEqual(["①Project", "②Revision", "③System"]);
    expect(steps.map((s) => s.getAttribute("data-done"))).toEqual(["true", "false", "true"]);
  });
});
