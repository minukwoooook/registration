import { describe, expect, it } from "vitest";
import { alarmText, dueText, reasonText } from "./recommendText";

describe("alarmText", () => {
  const alarm = (daysLeft: number) => ({
    kind: "ALARM_DUE",
    milestone: "ML2",
    milestoneDate: "2026-03-15",
    daysLeft,
    predecessors: [],
  });

  it("says which Milestone to register before, with its date and the days left or past", () => {
    expect(alarmText(alarm(14))).toBe("ML2(26-03-15)까지 등록 필요 · 14일 남음");
    expect(alarmText(alarm(-212))).toBe("ML2(26-03-15)까지 등록 필요 · 212일 지남");
    expect(alarmText(alarm(0))).toBe("ML2(26-03-15)까지 등록 필요 · 오늘");
  });

  it("names the Revision when given", () => {
    expect(alarmText(alarm(-212), "EVT0")).toBe("EVT0 ML2(26-03-15)까지 등록 필요 · 212일 지남");
  });
});

describe("reasonText", () => {
  it("names each kind of recommendation reason", () => {
    expect(reasonText({ kind: "DEFAULT_SYSTEM", predecessors: [] })).toBe("기본 System");
    expect(
      reasonText({ kind: "ALARM_DUE", milestone: "ML2", daysLeft: 14, predecessors: [] }),
    ).toBe("알람 ML2 D-14");
    expect(reasonText({ kind: "SUCCESSOR_OF_REGISTERED", predecessors: ["DVFS", "JIRA"] })).toBe(
      "DVFS, JIRA(선행시스템) 등록됨",
    );
  });
});

describe("dueText", () => {
  it("counts down before the Milestone and up after it", () => {
    expect(dueText(14)).toBe("D-14");
    expect(dueText(0)).toBe("D-0");
    expect(dueText(-3)).toBe("D+3");
  });
});
