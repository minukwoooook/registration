import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SourceBadge } from "./SourceBadge";

describe("SourceBadge", () => {
  it("names where a value came from", () => {
    const { rerender } = render(<SourceBadge kind="default" />);
    expect(screen.getByText("기본값")).toBeInTheDocument();
    rerender(<SourceBadge kind="link" from="DVFS" />);
    expect(screen.getByText("DVFS에서 연결 · 읽기 전용")).toBeInTheDocument();
  });
});
