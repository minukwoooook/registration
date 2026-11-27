import { describe, expect, it } from "vitest";
import type { Hub } from "../../api/types";
import { CARD } from "../../test/projectFixtures";
import { groupSpans, remainingWork, removesRegistrations, sortByGroup } from "./hubRows";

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

const ALARM = (daysLeft: number, milestone = "ML2") => ({
  kind: "ALARM_DUE" as const,
  milestone,
  milestoneDate: "2026-09-29",
  daysLeft,
  successors: [],
});

// Needs input: Jira (P), Zed + Alpha (Group 없음) in EVT1, Perf in EVT0. Needs adding: alarms only.
const WORK: Hub = {
  project: CARD,
  revisions: [
    { id: 11, name: "EVT0", milestones: [] },
    { id: 12, name: "EVT1", milestones: [] },
  ],
  commonSystems: [
    {
      systemId: 4,
      name: "Jira",
      group: "Infra",
      registrationId: 20,
      status: "INCOMPLETE",
      missingCount: 2,
    },
    { systemId: 5, name: "Done", group: "Infra", registrationId: 21, status: "IN_PROGRESS" },
    {
      systemId: 9,
      name: "LibMgr",
      group: null,
      registrationId: null,
      recommend: [{ kind: "DEFAULT_SYSTEM", successors: [] }],
    },
    {
      systemId: 8,
      name: "Wiki",
      group: "Infra",
      registrationId: null,
      daysLeft: 5,
      recommend: [ALARM(5, "ML1"), ALARM(20, "ML3")],
    },
  ],
  revisionMatrix: [
    {
      systemId: 7,
      name: "Zed",
      group: null,
      ...NO_LINKS,
      cells: {
        "11": { registrationId: 40, status: "IN_PROGRESS" },
        "12": { registrationId: 41, status: "INCOMPLETE", missingCount: 1 },
      },
    },
    {
      systemId: 6,
      name: "Alpha",
      group: null,
      ...NO_LINKS,
      cells: {
        "12": { registrationId: 42, status: "INCOMPLETE", missingCount: 3 },
        "11": {
          registrationId: null,
          daysLeft: -3,
          recommend: [ALARM(-3), { kind: "DEFAULT_SYSTEM", successors: [] }],
        },
      },
    },
    {
      systemId: 3,
      name: "Perf",
      group: "Power",
      ...NO_LINKS,
      cells: {
        "11": { registrationId: 43, status: "INCOMPLETE", missingCount: 4 },
        "12": { registrationId: 44, status: "DEACTIVATED" },
      },
    },
  ],
  recommendedOnly: [
    {
      systemId: 11,
      name: "PowerSim",
      group: "Power",
      ...NO_LINKS,
      cells: {
        "12": { registrationId: null, daysLeft: 0, recommend: [ALARM(0, "ML4")] },
        "11": {
          registrationId: null,
          recommend: [{ kind: "DEFAULT_SYSTEM", successors: [] }],
        },
      },
    },
  ],
};

describe("remainingWork", () => {
  it("lists every 입력 필요 Registration, Project 공통 first, then Revision, Group and name", () => {
    expect(
      remainingWork(WORK).needInput.map((a) => [
        a.name,
        a.target,
        a.revisionId,
        a.registrationId,
        a.reason,
      ]),
    ).toEqual([
      ["Jira", null, null, 20, "필수 2개 입력 필요"],
      ["Perf", "EVT0", 11, 43, "필수 4개 입력 필요"],
      ["Alpha", "EVT1", 12, 42, "필수 3개 입력 필요"],
      ["Zed", "EVT1", 12, 41, "필수 1개 입력 필요"],
    ]);
  });

  it("writes 입력 필요 without a count when no required item is missing", () => {
    const hub: Hub = {
      ...WORK,
      commonSystems: [
        { systemId: 4, name: "Jira", group: null, registrationId: 20, status: "INCOMPLETE" },
      ],
      revisionMatrix: [],
      recommendedOnly: [],
    };
    expect(remainingWork(hub).needInput.map((a) => a.reason)).toEqual(["입력 필요"]);
  });

  it("lists the due alarms of unregistered cells only, naming the target, most urgent reason first", () => {
    const { needAdd } = remainingWork(WORK);
    expect(
      needAdd.map((a) => [a.name, a.target, a.revisionId, a.reason, a.daysLeft, a.systemId]),
    ).toEqual([
      ["Wiki", null, null, "ML1(26-09-29)까지 추가 필요 · 5일 남음", 5, 8],
      ["Alpha", "EVT0", 11, "ML2(26-09-29)까지 추가 필요 · 3일 지남", -3, 6],
      ["PowerSim", "EVT1", 12, "ML4(26-09-29)까지 추가 필요 · 오늘", 0, 11],
    ]);
  });

  it("leaves out recommendations without an alarm and registered cells", () => {
    const { needAdd } = remainingWork(WORK);
    expect(needAdd.map((a) => a.name)).not.toContain("LibMgr");
    expect(needAdd.map((a) => a.name)).not.toContain("Jira");
  });

  it("lists a missing P predecessor with no target, so the line reads `ABC  Perf의 선행 시스템`", () => {
    const hub: Hub = {
      ...WORK,
      commonSystems: [
        {
          systemId: 14,
          name: "ABC",
          group: null,
          registrationId: null,
          recommend: [{ kind: "PREDECESSOR_OF_REGISTERED", successors: ["Perf"] }],
        },
      ],
      revisionMatrix: [],
      recommendedOnly: [],
    };
    expect(
      remainingWork(hub).needAdd.map((a) => [a.name, a.target, a.revisionId, a.reason]),
    ).toEqual([["ABC", null, null, "Perf의 선행 시스템"]]);
  });

  it("lists a missing PR predecessor in each Revision; with an alarm too, one line gives both", () => {
    const pred = (successors: string[]) => ({
      kind: "PREDECESSOR_OF_REGISTERED",
      successors,
    });
    const hub: Hub = {
      ...WORK,
      commonSystems: [],
      revisionMatrix: [],
      recommendedOnly: [
        {
          systemId: 13,
          name: "POM",
          group: null,
          ...NO_LINKS,
          cells: {
            "11": { registrationId: null, recommend: [pred(["Portal"])] },
            "12": { registrationId: null, daysLeft: 2, recommend: [pred(["Portal"]), ALARM(2)] },
          },
        },
      ],
    };
    expect(remainingWork(hub).needAdd.map((a) => [a.target, a.reason, a.daysLeft])).toEqual([
      ["EVT0", "Portal의 선행 시스템", null],
      ["EVT1", "ML2(26-09-29)까지 추가 필요 · 2일 남음 · Portal의 선행 시스템", 2],
    ]);
  });

  it("is empty when nothing is left", () => {
    expect(
      remainingWork({ ...WORK, commonSystems: [], revisionMatrix: [], recommendedOnly: [] }),
    ).toEqual({ needInput: [], needAdd: [] });
  });
});

describe("removesRegistrations", () => {
  it("warns of the Registrations a delete removes, and says nothing for none", () => {
    expect(removesRegistrations(3)).toBe(
      "추가된 System 3건과 입력값도 함께 지워지며 되돌릴 수 없습니다.",
    );
    expect(removesRegistrations(0)).toBe("");
  });
});
