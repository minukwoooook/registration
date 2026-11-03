import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { OverviewRow, OverviewSystemRow } from "../../api/types";
import { renderAt } from "../../test/render";
import { ProjectTable, SystemTable } from "./OverviewTables";

const ROW: OverviewRow = {
  projectId: 1,
  code: "PRJ1",
  displayName: "A칩",
  plmName: "A-Chip Platform",
  productType: "SOC",
  revisionCount: 2,
  praDate: "2026-07-22",
  counts: { registered: 9, inProgress: 6, incomplete: 2, addNeeded: 1 },
};
const EMPTY: OverviewRow = {
  ...ROW,
  projectId: 4,
  code: "PRJ4",
  displayName: "D커스텀",
  plmName: null,
  productType: null,
  revisionCount: 0,
  praDate: null,
  counts: { registered: 1, inProgress: 0, incomplete: 0, addNeeded: 0 },
};
const ptype = (code: string) => (code === "SOC" ? "SoC" : code);

describe("ProjectTable", () => {
  it("summarises each Project in one row and opens the hub on click", async () => {
    const onOpen = vi.fn();
    renderAt(
      <ProjectTable
        rows={[ROW, EMPTY]}
        productType={ptype}
        sort={null}
        onSort={vi.fn()}
        onOpen={onOpen}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "추가한 System" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "추가 필요" })).toBeInTheDocument();
    // 알람 없는 추천은 이 화면에서 세지 않는다 (spec.md → Project System 현황 페이지)
    expect(screen.queryByRole("columnheader", { name: "추가 추천" })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "등록 완료" })).toBeInTheDocument();
    // The PLM name above the display name (alias or NickName); no code (P9m).
    const row = screen.getByText("A-Chip Platform").closest("tr")!;
    expect(within(row).getByText("A칩")).toHaveClass("reg-sub");
    expect(within(row).queryByText("PRJ1")).not.toBeInTheDocument();
    const noPlm = screen.getByText("D커스텀").closest("tr")!;
    expect(noPlm.querySelector(".reg-sub")).toBeNull();
    expect(within(row).getByText("SoC")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Revision 수" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "PRA Date" })).toBeInTheDocument();
    expect(within(row).getByRole("cell", { name: "2" })).toBeInTheDocument();
    expect(within(row).getByRole("cell", { name: "2026-07-22" })).toBeInTheDocument();
    expect(within(row).getByLabelText("등록 완료 6")).toBeInTheDocument();
    expect(within(row).getByLabelText("입력 필요 2")).toBeInTheDocument();
    expect(within(row).getByLabelText("추가 필요 1")).toBeInTheDocument();
    // both PM actions in orange: 입력 필요 filled, 추가 필요 outlined
    expect(within(row).getByLabelText("입력 필요 2")).toHaveStyle({ color: "#a85524" });
    expect(within(row).getByLabelText("추가 필요 1")).toHaveStyle({
      border: "1px solid #a85524",
    });
    expect(within(row).queryByLabelText("추가 추천 2")).not.toBeInTheDocument();
    const bar = within(row).getByRole("img", {
      name: "진행: 등록 완료 6, 입력 필요 2, 추가 필요 1",
    });
    await userEvent.hover(bar);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "등록 완료 6 · 입력 필요 2 · 추가 필요 1",
    );
    const empty = screen.getByText("D커스텀").closest("tr")!;
    expect(within(empty).getByText("PRA 미정")).toBeInTheDocument();
    await userEvent.click(row);
    expect(onOpen).toHaveBeenCalledWith(1);
  });

  it("sorts by a count column", async () => {
    const onSort = vi.fn();
    renderAt(
      <ProjectTable
        rows={[ROW]}
        productType={ptype}
        sort={null}
        onSort={onSort}
        onOpen={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByText("입력 필요", { selector: "th *" }));
    expect(onSort).toHaveBeenCalledWith({ key: "incomplete", order: "desc" });
  });

  it("adds the filtered System's column with Revision chips", () => {
    renderAt(
      <ProjectTable
        rows={[
          {
            ...ROW,
            systemColumn: {
              cells: [
                {
                  revisionId: 4,
                  revisionName: "EVT0",
                  registrationId: 30,
                  status: "IN_PROGRESS",
                  missingCount: 0,
                },
                {
                  revisionId: 6,
                  revisionName: "EVT2",
                  registrationId: null,
                  status: null,
                  recommend: [{ kind: "PREDECESSOR_OF_REGISTERED", successors: ["Perf"] }],
                },
              ],
            },
          },
        ]}
        system={{ systemId: 3, name: "DVFS" }}
        productType={ptype}
        sort={null}
        onSort={vi.fn()}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "DVFS 상태" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /EVT0/ })).toHaveAttribute("href", "/registrations/30");
    expect(screen.getByRole("link", { name: "EVT2 추천: Perf의 선행 시스템" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=6&system=3",
    );
  });
});

const SYS_ROW: OverviewSystemRow = {
  systemId: 7,
  name: "Perf",
  scope: "PR",
  ownerNames: ["이준서"],
  counts: { inProgress: 1, incomplete: 1, done: 0, deactivated: 0, addNeeded: 1 },
  chips: [
    {
      projectId: 1,
      displayName: "A칩",
      revisionId: 4,
      revisionName: "EVT0",
      registrationId: 33,
      status: "IN_PROGRESS",
      missingCount: 0,
    },
    {
      projectId: 2,
      displayName: "B센서",
      revisionId: 8,
      revisionName: "EVT0",
      registrationId: 40,
      status: "INCOMPLETE",
      missingCount: 3,
    },
    {
      projectId: 1,
      displayName: "A칩",
      revisionId: 5,
      revisionName: "EVT1",
      registrationId: null,
      status: null,
      daysLeft: 14,
      recommend: [{ kind: "ALARM_DUE", milestone: "ML2", daysLeft: 14, successors: [] }],
    },
  ],
};

describe("SystemTable", () => {
  it("shows each System with a summary and its Project chips", () => {
    renderAt(<SystemTable rows={[SYS_ROW]} />);
    const row = screen.getByText("Perf").closest("tr")!;
    expect(within(row).getByRole("link", { name: "Perf" })).toHaveAttribute(
      "href",
      `/systems/${SYS_ROW.systemId}`,
    );
    expect(within(row).getByText("Revision별")).toHaveStyle({ whiteSpace: "nowrap" });
    expect(within(row).getByText("이준서")).toBeInTheDocument();
    expect(within(row).getByText("등록 완료 1 · 입력 필요 1 · 추가 필요 1")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: /A칩\/EVT0/ })).toHaveAttribute(
      "href",
      "/registrations/33",
    );
    expect(within(row).getByRole("link", { name: /B센서\/EVT0/ })).toHaveTextContent("입력 필요 3");
    expect(within(row).getByRole("link", { name: "A칩/EVT1 추천: 알람 ML2 D-14" })).toHaveAttribute(
      "href",
      "/projects/1/systems/new?revision=5&system=7",
    );
  });

  it("explains an empty list", () => {
    renderAt(<SystemTable rows={[]} />);
    expect(screen.getByText("표시할 System이 없습니다")).toBeInTheDocument();
  });
});
