import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { C } from "../../app/theme";
import type { NeedAdd } from "./hubRows";
import { RemainingWork } from "./RemainingWork";

const add = (
  name: string,
  revisionId: number | null,
  target: string | null,
  daysLeft: number,
  systemId: number,
): NeedAdd => ({
  systemId,
  name,
  group: null,
  revisionId,
  target,
  reason:
    daysLeft < 0
      ? "ML2(26-03-15)까지 추가 필요 · 3일 지남"
      : "ML3(26-12-01)까지 추가 필요 · 14일 남음",
  daysLeft,
});

function show(needInputCount: number, needAdd: NeedAdd[]) {
  render(
    <MemoryRouter>
      <RemainingWork
        needInputCount={needInputCount}
        needAdd={needAdd}
        addPath="/projects/1/systems/new"
      />
    </MemoryRouter>,
  );
  return screen.getByRole("region", { name: "남은 일" });
}

const ADDS = [add("Wiki", null, null, 14, 8), add("Bus Config", 11, "EVT0", -3, 2)];

describe("RemainingWork (S3 남은 일 패널)", () => {
  it("counts 입력 필요 first and 추가 필요 second", () => {
    const panel = show(2, ADDS);
    const stats = within(panel).getByRole("group", { name: "남은 일 집계" });
    expect(stats.textContent).toBe("입력 필요2추가 필요2");
  });

  it("points 입력 필요 at the tables' [입력하기] buttons in one line, without a list or count", () => {
    const panel = show(2, []);
    const input = within(panel).getByRole("group", { name: "입력 필요" });
    expect(input.textContent).toBe("입력 필요아래 표의 [입력하기] 버튼에서 입력하세요");
    expect(within(panel).queryByRole("link", { name: /입력하기/ })).not.toBeInTheDocument();
  });

  it("shows the 추가 필요 lines from the start, with no fold button", () => {
    const panel = show(0, ADDS);
    const section = within(panel).getByRole("group", { name: "추가 필요" });
    expect(section.textContent).toMatch(/^추가 필요추가 기한이 다가왔거나, 선행 시스템이 없습니다/);
    expect(within(section).getByText("Wiki")).toBeInTheDocument();
    expect(within(section).getByText("Bus Config")).toBeInTheDocument();
    expect(within(panel).queryByRole("button")).not.toBeInTheDocument();
  });

  it("separates the two sections with a line and groups the 추가 필요 lines under a left rule", () => {
    const panel = show(1, ADDS);
    const section = within(panel).getByRole("group", { name: "추가 필요" });
    expect(section).toHaveStyle({ borderTop: `1px solid ${C.line}` });
    const list = within(section).getByRole("list");
    expect(list).toHaveStyle({ borderLeft: `2px solid ${C.line}` });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
  });

  it("opens System 추가 with the System and Revision chosen from 추가하기 ›", () => {
    const panel = show(0, ADDS);
    expect(within(panel).getByRole("link", { name: "Wiki 추가하기" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?system=8",
    );
    expect(within(panel).getByRole("link", { name: "Bus Config EVT0 추가하기" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=11&system=2",
    );
  });

  it("writes the alarm sentence and marks an overdue one", () => {
    const panel = show(0, ADDS);
    expect(within(panel).getByText("ML3(26-12-01)까지 추가 필요 · 14일 남음")).toHaveAttribute(
      "data-due",
      "soon",
    );
    expect(within(panel).getByText("ML2(26-03-15)까지 추가 필요 · 3일 지남")).toHaveAttribute(
      "data-due",
      "overdue",
    );
  });

  it("names the Revision of a Revision별 line and nothing for a Project 공통 one", () => {
    const panel = show(0, ADDS);
    const wiki = within(panel).getByText("Wiki").closest(".reg-work-row") as HTMLElement;
    expect(wiki.textContent).toBe("WikiML3(26-12-01)까지 추가 필요 · 14일 남음추가하기 ›");
    const bus = within(panel).getByText("Bus Config").closest(".reg-work-row") as HTMLElement;
    expect(within(bus).getByText("EVT0")).toBeInTheDocument();
    expect(within(panel).queryByText("Project 공통")).not.toBeInTheDocument();
  });

  it("writes a missing predecessor in plain orange, without a due mark", () => {
    const pom: NeedAdd = {
      systemId: 13,
      name: "POM",
      group: null,
      revisionId: 11,
      target: "EVT0",
      reason: "Portal의 선행 시스템",
      daysLeft: null,
    };
    const panel = show(0, [pom]);
    const reason = within(panel).getByText("Portal의 선행 시스템");
    expect(reason).toHaveAttribute("data-due", "predecessor");
    expect(reason).toHaveStyle({ fontWeight: 400 });
  });

  it("says nothing needs input without declaring the work done, and hides 추가 필요 at 0", () => {
    const panel = show(0, []);
    expect(within(panel).getByText("입력이 필요한 System이 없습니다")).toBeInTheDocument();
    expect(within(panel).getByRole("group", { name: "남은 일 집계" })).toHaveTextContent(
      "입력 필요0",
    );
    expect(within(panel).queryByText(/추가 필요/)).not.toBeInTheDocument();
    expect(panel).not.toHaveTextContent(/끝났|완료/);
  });
});
