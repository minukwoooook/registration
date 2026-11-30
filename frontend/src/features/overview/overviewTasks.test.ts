import { describe, expect, it } from "vitest";
import type { OverviewRow, OverviewSystemRow, OverviewTask } from "../../api/types";
import { projectTasks, systemTasks, taskReason } from "./overviewTasks";

const ALARM = {
  kind: "ALARM_DUE",
  milestone: "ML2",
  milestoneDate: "2026-11-29",
  daysLeft: 3,
  successors: [],
};
const PRED = {
  kind: "PREDECESSOR_OF_REGISTERED",
  milestone: null,
  milestoneDate: null,
  daysLeft: null,
  successors: ["TraceX"],
};

const task = (t: Partial<OverviewTask>): OverviewTask => ({
  kind: "ADD_NEEDED",
  systemId: 7,
  systemName: "Perf",
  revisionId: 5,
  revisionName: "EVT1",
  registrationId: null,
  missingCount: null,
  daysLeft: null,
  recommend: [],
  ...t,
});

describe("taskReason (spec.md → 추천 사유 문구, S1 남은 일 카드)", () => {
  it("writes an alarm as the detailed sentence, without the Revision", () => {
    expect(taskReason(task({ daysLeft: 3, recommend: [ALARM] }))).toBe(
      "Add by ML2 (26-11-29) · D-3",
    );
    expect(taskReason(task({ recommend: [{ ...ALARM, daysLeft: -2 }] }))).toBe(
      "Add by ML2 (26-11-29) · D+2",
    );
  });

  it("names the successors of a missing predecessor, after an alarm if both", () => {
    expect(taskReason(task({ recommend: [PRED] }))).toBe("Required by TraceX");
    expect(taskReason(task({ recommend: [ALARM, PRED] }))).toBe(
      "Add by ML2 (26-11-29) · D-3 · Required by TraceX",
    );
  });

  it("counts the missing required values of 입력 필요, with the days of a due alarm", () => {
    expect(taskReason(task({ kind: "INCOMPLETE", missingCount: 2 }))).toBe(
      "2 required fields left",
    );
    expect(taskReason(task({ kind: "INCOMPLETE", missingCount: 1, daysLeft: 0 }))).toBe(
      "1 required field left · D-day",
    );
    expect(taskReason(task({ kind: "INCOMPLETE", missingCount: 0 }))).toBe("Needs input");
  });
});

describe("projectTasks", () => {
  it("links 입력 필요 to S5 and 추가 필요 to S4 with the System and Revision picked", () => {
    const row = {
      projectId: 1,
      tasks: [
        task({ daysLeft: 3, recommend: [ALARM] }),
        task({
          systemId: 2,
          systemName: "JIRA",
          revisionId: null,
          revisionName: null,
          recommend: [PRED],
        }),
        task({ kind: "INCOMPLETE", systemName: "BusCfg", registrationId: 31, missingCount: 2 }),
      ],
    } as OverviewRow;
    expect(projectTasks(row).map((t) => [t.title, t.revisionName, t.to])).toEqual([
      ["Perf", "EVT1", "/projects/1/systems/new?revision=5&system=7"],
      ["JIRA", null, "/projects/1/systems/new?system=2"],
      ["BusCfg", "EVT1", "/registrations/31"],
    ]);
  });
});

describe("systemTasks", () => {
  it("takes the INCOMPLETE and unregistered chips, by days left then Project", () => {
    const row = {
      systemId: 7,
      chips: [
        {
          projectId: 1,
          displayName: "B칩",
          revisionId: 4,
          revisionName: "EVT0",
          registrationId: 30,
          status: "IN_PROGRESS",
        },
        {
          projectId: 1,
          displayName: "B칩",
          revisionId: 5,
          revisionName: "EVT1",
          registrationId: 31,
          status: "INCOMPLETE",
          missingCount: 1,
        },
        {
          projectId: 2,
          displayName: "A칩",
          revisionId: 6,
          revisionName: "EVT1",
          registrationId: null,
          status: null,
          daysLeft: 3,
          recommend: [ALARM],
        },
        {
          projectId: 3,
          displayName: "C칩",
          revisionId: 7,
          revisionName: "EVT0",
          registrationId: null,
          status: null,
          recommend: [PRED],
        },
      ],
    } as OverviewSystemRow;
    expect(systemTasks(row).map((t) => [t.kind, t.title, t.to, t.reason])).toEqual([
      [
        "ADD_NEEDED",
        "A칩",
        "/projects/2/systems/new?revision=6&system=7",
        "Add by ML2 (26-11-29) · D-3",
      ],
      ["INCOMPLETE", "B칩", "/registrations/31", "1 required field left"],
      ["ADD_NEEDED", "C칩", "/projects/3/systems/new?revision=7&system=7", "Required by TraceX"],
    ]);
  });
});
