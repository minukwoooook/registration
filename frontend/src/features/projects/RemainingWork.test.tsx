import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import type { NeedAdd, NeedInput } from "./hubRows";
import { RemainingWork } from "./RemainingWork";

const input = (name: string, revisionName: string | null, id: number, missing = 1): NeedInput => ({
  registrationId: id,
  systemId: id,
  name,
  group: null,
  revisionName,
  missingCount: missing,
});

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

function show(needInput: NeedInput[], needAdd: NeedAdd[]) {
  render(
    <MemoryRouter>
      <RemainingWork needInput={needInput} needAdd={needAdd} addPath="/projects/1/systems/new" />
    </MemoryRouter>,
  );
  return screen.getByRole("region", { name: "남은 일" });
}

// Sections start folded; most tests read the rows, so they unfold first.
function showOpen(needInput: NeedInput[], needAdd: NeedAdd[]) {
  const panel = show(needInput, needAdd);
  within(panel)
    .queryAllByRole("button", { expanded: false })
    .forEach((b) => fireEvent.click(b));
  return panel;
}

const INPUTS = [input("Jira", null, 20, 2), input("Perf", "EVT0", 43, 4)];
const ADDS = [add("Wiki", null, null, 14, 8), add("Bus Config", 11, "EVT0", -3, 2)];

describe("RemainingWork (S3 남은 일 패널)", () => {
  it("counts 입력 필요 first and 추가 필요 second, and lists them below", () => {
    const panel = showOpen(INPUTS, ADDS);
    const stats = within(panel).getByRole("group", { name: "남은 일 집계" });
    expect(stats.textContent).toBe("입력 필요2추가 필요2");
    expect(within(panel).getByText("Jira")).toBeInTheDocument();
    expect(within(panel).getByText("필수 2개 남음")).toBeInTheDocument();
    expect(within(panel).getByText("Wiki")).toBeInTheDocument();
  });

  it("opens the input screen from 입력하기 ›, naming the System and Revision", () => {
    const panel = showOpen(INPUTS, []);
    expect(within(panel).getByRole("link", { name: "Jira 입력하기" })).toHaveAttribute(
      "href",
      "/registrations/20",
    );
    const perf = within(panel).getByRole("link", { name: "Perf EVT0 입력하기" });
    expect(perf).toHaveAttribute("href", "/registrations/43");
    expect(perf).toHaveTextContent("입력하기 ›");
  });

  it("opens System 추가 with the System and Revision chosen from 추가하기 ›", () => {
    const panel = showOpen([], ADDS);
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
    const panel = showOpen([], ADDS);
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
    const panel = showOpen([], ADDS);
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
    const panel = showOpen([], [pom]);
    const reason = within(panel).getByText("Portal의 선행 시스템");
    expect(reason).toHaveAttribute("data-due", "predecessor");
    expect(reason).toHaveStyle({ fontWeight: 400 });
    expect(within(panel).getByRole("link", { name: "POM EVT0 추가하기" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=11&system=13",
    );
  });

  const NEED_INPUT_HINT =
    "System이 Project에 등록되었으나 필수 정보가 입력되지 않았습니다. 클릭하여 목록을 확인하세요";

  it("explains each section in a sentence of its own", () => {
    const panel = show(INPUTS, ADDS);
    expect(
      within(panel).getByRole("button", { name: `입력 필요 2 · ${NEED_INPUT_HINT}` }),
    ).toBeInTheDocument();
    expect(
      within(panel).getByRole("button", {
        name: "추가 필요 2 · 등록 기한이 다가왔거나, 선행 시스템이 없습니다",
      }),
    ).toBeInTheDocument();
  });

  it("starts both sections folded, the counts staying visible", () => {
    const panel = show(INPUTS, ADDS);
    for (const name of [/^입력 필요 2/, /^추가 필요 2/]) {
      expect(within(panel).getByRole("button", { name })).toHaveAttribute("aria-expanded", "false");
    }
    expect(within(panel).queryByText("Jira")).not.toBeInTheDocument();
    expect(within(panel).queryByText("Wiki")).not.toBeInTheDocument();
    expect(within(panel).getByRole("group", { name: "남은 일 집계" })).toHaveTextContent(
      "입력 필요2추가 필요2",
    );
  });

  it("unfolds and folds a section", async () => {
    const panel = show(INPUTS, ADDS);
    const head = within(panel).getByRole("button", { name: /^입력 필요 2/ });
    await userEvent.click(head);
    expect(head).toHaveAttribute("aria-expanded", "true");
    expect(within(panel).getByText("Jira")).toBeInTheDocument();
    expect(within(panel).queryByText("Wiki")).not.toBeInTheDocument();
    await userEvent.click(head);
    expect(within(panel).queryByText("Jira")).not.toBeInTheDocument();
  });

  it("says nothing needs input without declaring the work done, and hides 추가 필요 at 0", () => {
    const panel = show([], []);
    expect(within(panel).getByText("입력이 필요한 System이 없습니다")).toBeInTheDocument();
    expect(within(panel).getByRole("group", { name: "남은 일 집계" })).toHaveTextContent(
      "입력 필요0",
    );
    expect(within(panel).queryByText(/추가 필요/)).not.toBeInTheDocument();
    expect(within(panel).queryByRole("button")).not.toBeInTheDocument();
    expect(panel).not.toHaveTextContent(/끝났|완료/);
  });
});
