import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { KeyHelp } from "./KeyHelp";

describe("KeyHelp (screens.md → Key 칸 안내)", () => {
  it("shows where an Input Key is used, with the key filled in", () => {
    render(<KeyHelp kind="input" value="jira_key" />);
    expect(screen.getByText(/SQL과 조회에서 이 Input을 가리키는 이름/)).toBeInTheDocument();
    expect(screen.getByText(":in_jira_key")).toBeInTheDocument();
    expect(screen.getByText("{{in.jira_key}}")).toBeInTheDocument();
    expect(screen.getByText("INPUT_KEY = 'jira_key'")).toBeInTheDocument();
  });

  it("shows where a Section Key is used", () => {
    render(<KeyHelp kind="section" value="repo" />);
    expect(screen.getByText("SECTION_KEY = 'repo'")).toBeInTheDocument();
  });

  it("uses a placeholder while the key is empty", () => {
    render(<KeyHelp kind="input" value="" />);
    expect(screen.getByText(":in_<key>")).toBeInTheDocument();
  });
});
