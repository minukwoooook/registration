import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HubSystemTable } from "./HubSystemTable";

const ROWS = [
  { systemId: 1, name: "Perf", group: "Power", predecessors: ["DVFS"], defaultSystem: true },
  { systemId: 2, name: "Old", group: null, description: "옛 시스템 설명" },
  { systemId: 3, name: "DVFS", group: "Power", description: "DVFS 테이블" },
];

describe("HubSystemTable", () => {
  it("shows System Group, then System, then the status columns", () => {
    render(
      <HubSystemTable
        rows={ROWS}
        columns={[{ key: "s", title: "Status" }]}
        renderCell={(r, key) => `${r.name}:${key}`}
        empty="없음"
      />,
    );
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(["System Group", "System", "Status"]);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((r) => r.querySelector("b")?.textContent)).toEqual(["DVFS", "Perf", "Old"]);
    expect(screen.getByRole("cell", { name: "DVFS:s" })).toBeInTheDocument();
  });

  it("merges a Group's rows into one Group cell and names a missing Group 미분류", () => {
    render(<HubSystemTable rows={ROWS} columns={[]} renderCell={() => null} empty="없음" />);
    expect(screen.getByRole("cell", { name: "Power" })).toHaveAttribute("rowspan", "2");
    expect(screen.getByRole("cell", { name: "Ungrouped" })).toHaveAttribute("rowspan", "1");
    expect(screen.getAllByRole("cell", { name: "Power" })).toHaveLength(1);
  });

  it("puts the description under the name, with 기본 but no 선행", () => {
    render(<HubSystemTable rows={ROWS} columns={[]} renderCell={() => null} empty="없음" />);
    expect(screen.getByText("DVFS 테이블").closest("td")).toHaveTextContent("DVFSDVFS 테이블");
    expect(screen.getByText("Default")).toBeInTheDocument();
    expect(screen.queryByText(/선행|Predecessor|Required by/)).not.toBeInTheDocument();
  });

  it("shows the empty notice across the table", () => {
    render(
      <HubSystemTable
        rows={[]}
        columns={[{ key: "s", title: "Status" }]}
        renderCell={() => null}
        empty="등록된 System이 없습니다"
      />,
    );
    expect(screen.getByRole("cell", { name: "등록된 System이 없습니다" })).toHaveAttribute(
      "colspan",
      "3",
    );
  });

  it("scrolls in a named, focusable region only when asked", () => {
    const { rerender } = render(
      <HubSystemTable rows={ROWS} columns={[]} renderCell={() => null} empty="없음" />,
    );
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    rerender(
      <HubSystemTable
        rows={ROWS}
        columns={[]}
        renderCell={() => null}
        empty="없음"
        scroll={{ id: "m", label: "표 스크롤", describedBy: "help" }}
      />,
    );
    const region = screen.getByRole("region", { name: "표 스크롤" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region).toContainElement(screen.getByRole("table"));
  });
});
