import { describe, expect, it } from "vitest";
import { dueText, reasonText } from "./recommendText";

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
