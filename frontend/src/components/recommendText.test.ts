import { describe, expect, it } from "vitest";
import { alarmText, dueText, reasonText } from "./recommendText";

describe("alarmText", () => {
  const alarm = (daysLeft: number) => ({
    kind: "ALARM_DUE",
    milestone: "ML2",
    milestoneDate: "2026-03-15",
    daysLeft,
    successors: [],
  });

  it("says which Milestone to register before, with its date and the days left or past", () => {
    expect(alarmText(alarm(14))).toBe("Add by ML2 (26-03-15) · D-14");
    expect(alarmText(alarm(-212))).toBe("Add by ML2 (26-03-15) · D+212");
    expect(alarmText(alarm(0))).toBe("Add by ML2 (26-03-15) · D-day");
  });

  it("names the Revision when given", () => {
    expect(alarmText(alarm(-212), "EVT0")).toBe("EVT0: Add by ML2 (26-03-15) · D+212");
  });
});

describe("reasonText", () => {
  it("names each kind of recommendation reason", () => {
    expect(reasonText({ kind: "DEFAULT_SYSTEM", successors: [] })).toBe("Default System");
    expect(reasonText({ kind: "ALARM_DUE", milestone: "ML2", daysLeft: 14, successors: [] })).toBe(
      "Reminder ML2 D-14",
    );
    expect(reasonText({ kind: "PREDECESSOR_OF_REGISTERED", successors: ["Docs", "Portal"] })).toBe(
      "Required by Docs, Portal",
    );
  });
});

describe("dueText", () => {
  it("counts down before the Milestone and up after it", () => {
    expect(dueText(14)).toBe("D-14");
    expect(dueText(1)).toBe("D-1");
    expect(dueText(0)).toBe("D-day");
    expect(dueText(-1)).toBe("D+1");
  });
});
