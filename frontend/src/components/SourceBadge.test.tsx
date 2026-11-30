import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SourceBadge } from "./SourceBadge";

describe("SourceBadge", () => {
  it("names where a value came from", () => {
    const { rerender } = render(<SourceBadge kind="default" />);
    expect(screen.getByText("Default")).toBeInTheDocument();
    rerender(<SourceBadge kind="link" from="DVFS" />);
    expect(screen.getByText("Linked from DVFS · read-only")).toBeInTheDocument();
  });
});
