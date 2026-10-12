import { describe, expect, it } from "vitest";
import { UNCLASSIFIED, groupHint, groupMatches, inGroup } from "./systemGroup";

const GROUPS = ["Infra", "Platform", "infra-ops", "Tools"];

describe("groupMatches", () => {
  it("finds groups containing the input, ignoring case", () => {
    expect(groupMatches(GROUPS, "FRA")).toEqual(["Infra", "infra-ops"]);
    expect(groupMatches(GROUPS, "zzz")).toEqual([]);
  });

  it("puts the group equal to the input (ignoring case) first, then name order", () => {
    expect(groupMatches(GROUPS, "infra-OPS")).toEqual(["infra-ops"]);
    expect(groupMatches(["infrastructure", "Core-Infra", "INFRA"], "infra")).toEqual([
      "INFRA",
      "Core-Infra",
      "infrastructure",
    ]);
  });

  it("offers every group in name order before anything is typed", () => {
    expect(groupMatches(GROUPS, "  ")).toEqual(["Infra", "infra-ops", "Platform", "Tools"]);
  });
});

describe("groupHint", () => {
  it("says nothing for an empty input or an existing group", () => {
    expect(groupHint(GROUPS, " ")).toBeNull();
    expect(groupHint(GROUPS, " Infra ")).toBeNull();
  });

  it("warns when only the case differs from an existing group", () => {
    expect(groupHint(GROUPS, "INFRA")).toEqual({ kind: "caseOnly", existing: "Infra" });
  });

  it("says a new name makes a new group", () => {
    expect(groupHint(GROUPS, "Network")).toEqual({ kind: "new" });
  });
});

describe("inGroup", () => {
  it("keeps everything without a group filter", () => {
    expect(inGroup("Infra", "")).toBe(true);
    expect(inGroup(null, "")).toBe(true);
  });

  it("matches the exact name only", () => {
    expect(inGroup("Infra", "Infra")).toBe(true);
    expect(inGroup("infra", "Infra")).toBe(false);
    expect(inGroup(null, "Infra")).toBe(false);
  });

  it("matches Systems without a group for the unclassified filter", () => {
    expect(UNCLASSIFIED).toBe("__NONE__");
    expect(inGroup(null, UNCLASSIFIED)).toBe(true);
    expect(inGroup("Infra", UNCLASSIFIED)).toBe(false);
  });
});
