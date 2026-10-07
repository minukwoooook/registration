import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { OverviewAlert } from "../../api/types";
import { renderAt } from "../../test/render";
import { AlertBar } from "./AlertBar";

const due = (n: number, daysLeft: number): OverviewAlert => ({
  kind: "DUE_SOON",
  projectId: 1,
  revisionId: 5,
  systemId: n,
  registrationId: null,
  label: `A칩/EVT1 · S${n}`,
  missingCount: null,
  daysLeft,
  target: { screen: "S4" },
});

const incomplete: OverviewAlert = {
  kind: "INCOMPLETE",
  projectId: 1,
  revisionId: null,
  systemId: 3,
  registrationId: 31,
  label: "A칩 · BusCfg",
  missingCount: 2,
  daysLeft: 7,
  target: { screen: "S5" },
};

describe("AlertBar (Project 알림)", () => {
  it("names the bar after the team filter", () => {
    const { unmount } = renderAt(<AlertBar alerts={[]} team="all" />);
    expect(screen.getByText("Project 알림")).toBeInTheDocument();
    unmount();
    renderAt(<AlertBar alerts={[]} team="mine" />);
    expect(screen.getByText("내 팀 Project 알림")).toBeInTheDocument();
  });

  it("counts each kind and links 곧 등록 필요 to S4, 입력 필요 to S5", () => {
    renderAt(<AlertBar alerts={[due(7, 14), incomplete]} team="all" />);
    expect(screen.getByText("곧 등록 필요").nextSibling).toHaveTextContent("1");
    expect(screen.getByText("입력 필요").nextSibling).toHaveTextContent("1");
    expect(screen.getByRole("link", { name: "A칩/EVT1 · S7 D-14" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=5&system=7",
    );
    expect(screen.getByRole("link", { name: "A칩 · BusCfg 입력 필요 2 · D-7" })).toHaveAttribute(
      "href",
      "/registrations/31",
    );
  });

  it("links a P System without a Revision", () => {
    renderAt(
      <AlertBar alerts={[{ ...due(9, 3), revisionId: null, label: "A칩 · JIRA" }]} team="all" />,
    );
    expect(screen.getByRole("link", { name: "A칩 · JIRA D-3" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?system=9",
    );
  });

  it("shows five chips, then all on [모두 보기]", async () => {
    renderAt(<AlertBar alerts={[1, 2, 3, 4, 5, 6, 7].map((n) => due(n, n))} team="all" />);
    expect(screen.getAllByRole("link")).toHaveLength(5);
    await userEvent.click(screen.getByRole("button", { name: "모두 보기 (7)" }));
    expect(screen.getAllByRole("link")).toHaveLength(7);
    expect(screen.getByRole("button", { name: "접기" })).toBeInTheDocument();
  });

  it("says when there is nothing to do", () => {
    renderAt(<AlertBar alerts={[]} team="all" />);
    expect(screen.getByText("처리할 알림이 없습니다")).toBeInTheDocument();
  });
});
