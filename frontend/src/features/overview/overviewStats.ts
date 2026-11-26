import type { OverviewRow, OverviewSystemRow } from "../../api/types";

export type OverviewStats = {
  first: { label: "Project" | "System"; value: number };
  inProgress: number;
  incomplete: number;
  addNeeded: number;
};

// S1 현황 요약 (screens.md → S1): the rows on screen and the sum of their counts.
export function overviewStats(
  rows: (OverviewRow | OverviewSystemRow)[],
  view: "project" | "system",
): OverviewStats {
  const sum = (key: "inProgress" | "incomplete" | "addNeeded") =>
    rows.reduce((n, r) => n + r.counts[key], 0);
  return {
    first: { label: view === "project" ? "Project" : "System", value: rows.length },
    inProgress: sum("inProgress"),
    incomplete: sum("incomplete"),
    addNeeded: sum("addNeeded"),
  };
}
