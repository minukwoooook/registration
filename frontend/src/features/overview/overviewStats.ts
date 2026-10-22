import type { Overview } from "../../api/types";

export type OverviewStats = {
  first: { label: "Project" | "System"; value: number };
  inProgress: number;
  incomplete: number;
  addNeeded: number;
};

// S1 요약 패널 (screens.md → S1): the rows on screen and the sum of their counts.
export function overviewStats(data: Overview, view: "project" | "system"): OverviewStats {
  const rows = view === "project" ? data.rows : data.systemRows;
  const sum = (key: "inProgress" | "incomplete" | "addNeeded") =>
    rows.reduce((n, r) => n + r.counts[key], 0);
  return {
    first: { label: view === "project" ? "Project" : "System", value: rows.length },
    inProgress: sum("inProgress"),
    incomplete: sum("incomplete"),
    addNeeded: sum("addNeeded"),
  };
}
