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
        columns={[{ key: "s", title: "상태" }]}
        renderCell={(r, key) => `${r.name}:${key}`}
        empty="없음"
      />,
    );
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(["System Group", "System", "상태"]);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((r) => r.querySelector("b")?.textContent)).toEqual(["DVFS", "Perf", "Old"]);
    expect(screen.getByRole("cell", { name: "DVFS:s" })).toBeInTheDocument();
  });

  it("merges a Group's rows into one Group cell and names a missing Group 미분류", () => {
    render(<HubSystemTable rows={ROWS} columns={[]} renderCell={() => null} empty="없음" />);
    expect(screen.getByRole("cell", { name: "Power" })).toHaveAttribute("rowspan", "2");
    expect(screen.getByRole("cell", { name: "미분류" })).toHaveAttribute("rowspan", "1");
    expect(screen.getAllByRole("cell", { name: "Power" })).toHaveLength(1);
  });

  it("puts the description under the name, in full on hover, with 기본 but no 선행", () => {
    render(<HubSystemTable rows={ROWS} columns={[]} renderCell={() => null} empty="없음" />);
    expect(screen.getByText("DVFS 테이블")).toHaveAttribute("title", "DVFS 테이블");
    expect(screen.getByText("기본")).toBeInTheDocument();
    expect(screen.queryByText(/선행/)).not.toBeInTheDocument();
  });

  it("shows the empty notice across the table", () => {
    render(
      <HubSystemTable
        rows={[]}
        columns={[{ key: "s", title: "상태" }]}
        renderCell={() => null}
        empty="등록된 System이 없습니다"
      />,
    );
    expect(screen.getByRole("cell", { name: "등록된 System이 없습니다" })).toHaveAttribute(
      "colspan",
      "3",
    );
  });
});
