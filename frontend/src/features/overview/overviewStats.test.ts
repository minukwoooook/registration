import { describe, expect, it } from "vitest";
import type { OverviewRow } from "../../api/types";
import { overviewStats } from "./overviewStats";

const counts = (inProgress: number, incomplete: number, addNeeded: number) => ({
  registered: inProgress + incomplete,
  inProgress,
  incomplete,
  addNeeded,
});
const project = (projectId: number, c: ReturnType<typeof counts>): OverviewRow => ({
  projectId,
  code: `P${projectId}`,
  displayName: `P${projectId}`,
  plmName: null,
  productType: null,
  status: "ONGOING",
  revisionCount: 0,
  praDate: null,
  revisions: [],
  counts: c,
  tasks: [],
});
const system = (systemId: number, inProgress: number, incomplete: number, addNeeded: number) => ({
  systemId,
  name: `S${systemId}`,
  scope: "P" as const,
  ownerNames: [],
  counts: { inProgress, incomplete, done: 0, deactivated: 0, addNeeded },
  chips: [],
});

describe("overviewStats (S1 현황 요약)", () => {
  it("counts the shown Projects and adds up their registrations", () => {
    const rows = [project(1, counts(2, 1, 0)), project(2, counts(1, 0, 3))];
    expect(overviewStats(rows, "project")).toEqual({
      first: { label: "Project", value: 2 },
      inProgress: 3,
      incomplete: 1,
      addNeeded: 3,
    });
  });

  it("counts the shown Systems in the System view", () => {
    const rows = [system(3, 1, 2, 0), system(4, 0, 0, 1), system(5, 0, 0, 0)];
    expect(overviewStats(rows, "system")).toEqual({
      first: { label: "System", value: 3 },
      inProgress: 1,
      incomplete: 2,
      addNeeded: 1,
    });
  });
});
