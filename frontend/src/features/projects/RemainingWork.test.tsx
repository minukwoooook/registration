import { render, screen, within } from "@testing-library/react";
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
  target: string,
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

const INPUTS = [input("Jira", null, 20, 2), input("Perf", "EVT0", 43, 4)];
const ADDS = [add("Wiki", null, "Project 공통", 14, 8), add("Bus Config", 11, "EVT0", -3, 2)];

describe("RemainingWork (S3 남은 일 패널)", () => {
  it("counts 입력 필요 first and 추가 필요 second, and lists them below", () => {
    const panel = show(INPUTS, ADDS);
    const stats = within(panel).getByRole("group", { name: "남은 일 집계" });
    expect(stats.textContent).toBe("입력 필요2추가 필요2");
    expect(within(panel).getByText("Jira")).toBeInTheDocument();
    expect(within(panel).getByText("필수 2개 남음")).toBeInTheDocument();
    expect(within(panel).getByText("Wiki")).toBeInTheDocument();
  });

  it("opens the input screen from 입력하기 ›, naming the System and Revision", () => {
    const panel = show(INPUTS, []);
    expect(within(panel).getByRole("link", { name: "Jira 입력하기" })).toHaveAttribute(
      "href",
      "/registrations/20",
    );
    const perf = within(panel).getByRole("link", { name: "Perf EVT0 입력하기" });
    expect(perf).toHaveAttribute("href", "/registrations/43");
    expect(perf).toHaveTextContent("입력하기 ›");
  });

  it("opens System 추가 with the System and Revision chosen from 추가하기 ›", () => {
    const panel = show([], ADDS);
    expect(within(panel).getByRole("link", { name: "Wiki Project 공통 추가하기" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?system=8",
    );
    expect(within(panel).getByRole("link", { name: "Bus Config EVT0 추가하기" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=11&system=2",
    );
  });

  it("writes the alarm sentence and marks an overdue one", () => {
    const panel = show([], ADDS);
    expect(within(panel).getByText("ML3(26-12-01)까지 추가 필요 · 14일 남음")).toHaveAttribute(
      "data-due",
      "soon",
    );
    expect(within(panel).getByText("ML2(26-03-15)까지 추가 필요 · 3일 지남")).toHaveAttribute(
      "data-due",
      "overdue",
    );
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
    const panel = show([], [pom]);
    const reason = within(panel).getByText("Portal의 선행 시스템");
    expect(reason).toHaveAttribute("data-due", "predecessor");
    expect(reason).toHaveStyle({ fontWeight: 400 });
    expect(within(panel).getByRole("link", { name: "POM EVT0 추가하기" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=11&system=13",
    );
  });

  it("explains each section in a sentence of its own", () => {
    const panel = show(INPUTS, ADDS);
    expect(
      within(panel).getByRole("button", {
        name: "입력 필요 2 · 필수 항목이 비어 있습니다. 눌러서 입력하세요",
      }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(
      within(panel).getByRole("button", {
        name: "추가 필요 2 · 등록 기한이 다가왔거나, 선행 시스템이 없습니다",
      }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("folds and unfolds a section, the counts staying visible", async () => {
    const panel = show(INPUTS, ADDS);
    const head = within(panel).getByRole("button", { name: /^입력 필요 2/ });
    await userEvent.click(head);
    expect(head).toHaveAttribute("aria-expanded", "false");
    expect(within(panel).queryByText("Jira")).not.toBeInTheDocument();
    expect(within(panel).getByRole("group", { name: "남은 일 집계" })).toHaveTextContent(
      "입력 필요2",
    );
    expect(within(panel).getByText("Wiki")).toBeInTheDocument();
    await userEvent.click(head);
    expect(within(panel).getByText("Jira")).toBeInTheDocument();
  });

  it("starts a section folded when it has more than 8 rows", () => {
    const many = Array.from({ length: 9 }, (_, i) => input(`Sys${i}`, null, 100 + i));
    const panel = show(many, ADDS);
    expect(within(panel).getByRole("button", { name: /^입력 필요 9/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(within(panel).queryByText("Sys0")).not.toBeInTheDocument();
    expect(within(panel).getByRole("group", { name: "남은 일 집계" })).toHaveTextContent(
      "입력 필요9",
    );
    // 8 rows is not "more than 8"
    expect(within(panel).getByRole("button", { name: /^추가 필요 2/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("keeps a section of exactly 8 rows open", () => {
    const eight = Array.from({ length: 8 }, (_, i) => input(`Sys${i}`, null, 100 + i));
    const panel = show(eight, []);
    expect(within(panel).getByRole("button", { name: /^입력 필요 8/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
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
