import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusBadge } from "./StatusBadge";

describe("StatusBadge", () => {
  it.each([
    ["IN_PROGRESS", 0, "지원 중"],
    ["INCOMPLETE", 2, "입력 필요 2"],
    ["DONE", 0, "완료"],
    ["DEACTIVATED", 0, "비활성"],
  ] as const)("shows %s as text, not by colour alone", (status, missing, text) => {
    render(<StatusBadge status={status} missingCount={missing} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("as a hub chip shows the System name with a shape, not colour alone", () => {
    const { rerender } = render(<StatusBadge status="IN_PROGRESS" name="JIRA" chip />);
    expect(screen.getByText("JIRA").closest("[data-status]")).toHaveTextContent("●JIRA");
    rerender(<StatusBadge status="INCOMPLETE" missingCount={2} name="BusCfg" chip />);
    expect(screen.getByText(/BusCfg/).closest("[data-status]")).toHaveTextContent(
      "◐BusCfg 입력 필요 2",
    );
  });

  it("marks a Registration that ended incomplete", () => {
    render(<StatusBadge status="DONE" missingCount={3} />);
    expect(screen.getByText("완료")).toBeInTheDocument();
    expect(screen.getByText("미완료 종료")).toBeInTheDocument();
  });
});
