import { describe, expect, it } from "vitest";
import type { Hub } from "../../api/types";
import { CARD } from "../../test/projectFixtures";
import { groupSpans, recommendRows, sortByGroup } from "./hubRows";

const row = (name: string, group: string | null) => ({ systemId: 0, name, group });

describe("sortByGroup", () => {
  it("orders by Group, 미분류 last, then by System name", () => {
    const sorted = sortByGroup([
      row("Perf", "Power"),
      row("Old", null),
      row("Jira", "Infra"),
      row("DVFS", "Power"),
      row("Alpha", null),
    ]);
    expect(sorted.map((r) => r.name)).toEqual(["Jira", "DVFS", "Perf", "Alpha", "Old"]);
  });
});

describe("groupSpans", () => {
  it("gives the first row of each Group the run length and the others 0", () => {
    const rows = [row("Jira", "Infra"), row("DVFS", "Power"), row("Perf", "Power"), row("O", null)];
    expect(groupSpans(rows)).toEqual([1, 2, 0, 1]);
  });
});

const NO_LINKS = { predecessors: [], defaultSystem: false };

const HUB: Hub = {
  project: CARD,
  revisions: [
    { id: 11, name: "EVT0", mto: null, milestones: [] },
    { id: 12, name: "EVT1", mto: null, milestones: [] },
  ],
  commonSystems: [
    { systemId: 4, name: "Jira", group: "Infra", registrationId: 20, status: "IN_PROGRESS" },
    {
      systemId: 9,
      name: "LibMgr",
      group: null,
      description: "라이브러리",
      registrationId: null,
      recommend: [{ kind: "DEFAULT_SYSTEM", predecessors: [] }],
    },
  ],
  revisionMatrix: [
    {
      systemId: 7,
      name: "Perf",
      group: "Power",
      ...NO_LINKS,
      cells: {
        "11": { registrationId: 33, status: "IN_PROGRESS" },
        "12": {
          registrationId: null,
          daysLeft: -3,
          recommend: [
            {
              kind: "ALARM_DUE",
              milestone: "ML2",
              milestoneDate: "2026-09-29",
              daysLeft: -3,
              predecessors: [],
            },
            { kind: "SUCCESSOR_OF_REGISTERED", predecessors: ["DVFS"] },
          ],
        },
      },
    },
    {
      systemId: 3,
      name: "DVFS",
      group: "Power",
      ...NO_LINKS,
      cells: { "11": { registrationId: 30, status: "IN_PROGRESS" } },
    },
  ],
  recommendedOnly: [
    {
      systemId: 11,
      name: "PowerSim",
      group: "Power",
      ...NO_LINKS,
      cells: {
        "12": {
          registrationId: null,
          recommend: [{ kind: "SUCCESSOR_OF_REGISTERED", predecessors: ["DVFS"] }],
        },
        "11": {
          registrationId: null,
          recommend: [{ kind: "SUCCESSOR_OF_REGISTERED", predecessors: ["DVFS"] }],
        },
      },
    },
  ],
};

describe("recommendRows", () => {
  it("gathers unregistered recommendations, one row per System", () => {
    const rows = recommendRows(HUB);
    expect(rows.map((r) => r.name)).toEqual(["LibMgr", "Perf", "PowerSim"]);
    const [lib, perf, sim] = rows;
    expect(lib).toMatchObject({ group: null, description: "라이브러리" });
    expect(lib.targets).toEqual([
      {
        label: "Project 공통",
        revisionId: null,
        daysLeft: undefined,
        recommend: HUB.commonSystems[1].recommend,
        reasons: ["기본 System"],
      },
    ]);
    expect(lib.reasons).toEqual(["기본 System"]);
    // only the unregistered EVT1 cell, with its due alarm
    expect(perf.targets.map((t) => [t.label, t.revisionId, t.daysLeft])).toEqual([
      ["EVT1", 12, -3],
    ]);
    // one line each; an alarm as a dated sentence naming its Revision, also on the target
    const lines = ["EVT1 ML2(26-09-29)까지 등록 필요 · 3일 지남", "DVFS(선행시스템) 등록됨"];
    expect(perf.reasons).toEqual(lines);
    expect(perf.targets[0].reasons).toEqual(lines);
    // targets in Revision order; the same reason once
    expect(sim.targets.map((t) => t.label)).toEqual(["EVT0", "EVT1"]);
    expect(sim.reasons).toEqual(["DVFS(선행시스템) 등록됨"]);
  });

  it("is empty when nothing is recommended", () => {
    expect(
      recommendRows({ ...HUB, commonSystems: [], revisionMatrix: [], recommendedOnly: [] }),
    ).toEqual([]);
  });
});
