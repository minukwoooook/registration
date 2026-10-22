import { describe, expect, it } from "vitest";
import type { Overview } from "../../api/types";
import { overviewStats } from "./overviewStats";

const counts = (inProgress: number, incomplete: number, addNeeded: number) => ({
  registered: inProgress + incomplete,
  inProgress,
  incomplete,
  addNeeded,
  recommended: 0,
});
const project = (projectId: number, c: ReturnType<typeof counts>) => ({
  projectId,
  code: `P${projectId}`,
  displayName: `P${projectId}`,
  plmName: null,
  productType: null,
  revisionCount: 0,
  praDate: null,
  counts: c,
});
const system = (systemId: number, inProgress: number, incomplete: number, addNeeded: number) => ({
  systemId,
  name: `S${systemId}`,
  scope: "P" as const,
  ownerNames: [],
  counts: { inProgress, incomplete, done: 0, deactivated: 0, addNeeded, recommended: 0 },
  chips: [],
});

describe("overviewStats (S1 요약 패널)", () => {
  it("counts the shown Projects and adds up their registrations", () => {
    const data: Overview = {
      alerts: [],
      rows: [project(1, counts(2, 1, 0)), project(2, counts(1, 0, 3))],
      systemRows: [],
    };
    expect(overviewStats(data, "project")).toEqual({
      first: { label: "Project", value: 2 },
      inProgress: 3,
      incomplete: 1,
      addNeeded: 3,
    });
  });

  it("counts the shown Systems in the System view", () => {
    const data: Overview = {
      alerts: [],
      rows: [],
      systemRows: [system(3, 1, 2, 0), system(4, 0, 0, 1), system(5, 0, 0, 0)],
    };
    expect(overviewStats(data, "system")).toEqual({
      first: { label: "System", value: 3 },
      inProgress: 1,
      incomplete: 2,
      addNeeded: 1,
    });
  });
});
