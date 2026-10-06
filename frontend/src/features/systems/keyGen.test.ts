import { describe, expect, it } from "vitest";
import { codeFromName, keyFromName } from "./keyGen";

const none = new Set<string>();

describe("keyFromName (spec.md → Key 자동 생성)", () => {
  it("lower-cases and joins words with one underscore", () => {
    expect(keyFromName("Jira Project Key", "in_", none)).toBe("jira_project_key");
    expect(keyFromName("  File -- Path (out) ", "in_", none)).toBe("file_path_out");
  });

  it("prefixes a key that would not start with a letter", () => {
    expect(keyFromName("2nd Owner", "in_", none)).toBe("in_2nd_owner");
    expect(keyFromName("1 Repository", "sec_", none)).toBe("sec_1_repository");
  });

  it("cuts at 30 characters without a trailing underscore", () => {
    const key = keyFromName("Very Long Label For The Result Directory Path", "in_", none);
    expect(key).toBe("very_long_label_for_the_result");
    expect(keyFromName("abcdefghij abcdefghij abcdefg xyz", "in_", none)).toBe(
      "abcdefghij_abcdefghij_abcdefg",
    );
  });

  it("adds _2, _3 … when the key is taken, staying within 30 characters", () => {
    expect(keyFromName("Owner", "in_", new Set(["owner"]))).toBe("owner_2");
    expect(keyFromName("Owner", "in_", new Set(["owner", "owner_2"]))).toBe("owner_3");
    expect(keyFromName("Owner 2024", "in_", new Set(["owner_2024"]))).toBe("owner_2024_2");
    const long = "a".repeat(30);
    expect(keyFromName(long, "in_", new Set([long]))).toBe(`${"a".repeat(28)}_2`);
  });

  it("is empty when the name has no letters or digits", () => {
    expect(keyFromName("담당 모듈", "in_", none)).toBe("");
    expect(keyFromName("", "in_", none)).toBe("");
  });
});

describe("codeFromName (spec.md → Key 자동 생성: System Code)", () => {
  it("upper-cases, prefixes SYS_, and adds _2 when another System has the code", () => {
    expect(codeFromName("Bus Config", none)).toBe("BUS_CONFIG");
    expect(codeFromName("2nd Bus", none)).toBe("SYS_2ND_BUS");
    expect(codeFromName("Bus", new Set(["BUS"]))).toBe("BUS_2");
    expect(codeFromName("버스 설정", none)).toBe("");
  });
});
