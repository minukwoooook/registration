import { describe, expect, it } from "vitest";
import { INPUT_QUERY_PLACEHOLDERS, inputQueryExample } from "./queryExamples";

describe("inputQueryExample (ui/screens.md → S8 입력 정의)", () => {
  it("returns the columns each purpose needs, from a placeholder table", () => {
    expect(inputQueryExample("OPTION", "P")).toBe(
      "SELECT <CODE_COLUMN> AS VALUE, <NAME_COLUMN> AS LABEL\nFROM <YOUR_TABLE>\nWHERE PROJECT = :project_code",
    );
    expect(inputQueryExample("DEFAULT", "PR")).toBe(
      "SELECT <VALUE_COLUMN> AS VALUE\nFROM <YOUR_TABLE>\nWHERE PROJECT = :project_code AND REVISION = :revision",
    );
  });

  it("uses only the placeholders publishing refuses", () => {
    for (const purpose of ["OPTION", "DEFAULT", "ACTION"] as const) {
      const left = inputQueryExample(purpose, "PR").match(/<[A-Z_]+>/g) ?? [];
      expect(left.every((p) => INPUT_QUERY_PLACEHOLDERS.includes(p))).toBe(true);
    }
  });
});
