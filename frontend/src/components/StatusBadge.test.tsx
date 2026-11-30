import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { STATE } from "../app/theme";
import { StatusBadge } from "./StatusBadge";

describe("StatusBadge", () => {
  it.each([
    ["IN_PROGRESS", 0, "Registered"],
    ["INCOMPLETE", 2, "Needs input 2"],
    ["DONE", 0, "Support ended"],
    ["DEACTIVATED", 0, "Deactivated"],
  ] as const)("shows %s as text, not by colour alone", (status, missing, text) => {
    render(<StatusBadge status={status} missingCount={missing} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it.each([
    ["IN_PROGRESS", STATE.progress.bg],
    ["INCOMPLETE", STATE.need.bg],
    ["DONE", STATE.end.bg],
    ["DEACTIVATED", STATE.off.bg],
  ] as const)("colours %s like the same state elsewhere", (status, bg) => {
    const { container } = render(<StatusBadge status={status} />);
    expect(container.querySelector("[data-status]")).toHaveStyle({ background: bg });
  });

  it("as a hub chip shows the System name, and the status unless it is 등록 완료", () => {
    const { rerender } = render(<StatusBadge status="IN_PROGRESS" name="JIRA" chip />);
    expect(screen.getByText("JIRA").closest("[data-status]")).toHaveTextContent(/^JIRA$/);
    rerender(<StatusBadge status="INCOMPLETE" missingCount={2} name="BusCfg" chip />);
    expect(screen.getByText(/BusCfg/).closest("[data-status]")).toHaveTextContent(
      "BusCfg Needs input 2",
    );
  });

  it("marks a Registration that ended incomplete", () => {
    render(<StatusBadge status="DONE" missingCount={3} />);
    expect(screen.getByText("Support ended")).toBeInTheDocument();
    expect(screen.getByText("Ended incomplete")).toBeInTheDocument();
  });
});
