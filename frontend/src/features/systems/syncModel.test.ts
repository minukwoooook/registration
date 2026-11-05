import { describe, expect, it } from "vitest";
import { ApiError } from "../../api/client";
import {
  problemLines,
  replaceExample,
  statementErrors,
  statementKind,
  unitLabel,
} from "./syncModel";

const BLOCK = { sectionKey: "blk", name: "Block", inputKeys: ["owner", "spec"] };

describe("statementKind", () => {
  it("names the DML a statement starts with, after comments and spaces", () => {
    expect(statementKind("insert into T values (1)")).toBe("INSERT");
    expect(statementKind("  -- note\n/* x */ MERGE INTO T USING DUAL ON (1=1)")).toBe("MERGE");
    expect(statementKind("UPDATE T SET A = 1")).toBe("UPDATE");
    expect(statementKind("DELETE FROM T")).toBe("DELETE");
    expect(statementKind("SELECT 1 FROM DUAL")).toBeNull();
    expect(statementKind("")).toBeNull();
  });
});

describe("unitLabel", () => {
  it("is once per Registration, or per Item of the chosen Section", () => {
    expect(unitLabel(null, [BLOCK])).toBe("Registration당 1번");
    expect(unitLabel("blk", [BLOCK])).toBe("Item마다: Block");
    // a Section no longer in the definition shows its key
    expect(unitLabel("gone", [BLOCK])).toBe("Item마다: gone");
  });
});

describe("replaceExample", () => {
  it("deletes the Project's rows once, then inserts each Item of the first Item Section", () => {
    const [del, ins] = replaceExample("P", BLOCK);
    expect(del).toEqual({
      sqlText: "DELETE FROM <TARGET_TABLE>\nWHERE <PROJECT_COLUMN> = :project_code",
      sectionKey: null,
    });
    expect(ins.sectionKey).toBe("blk");
    expect(ins.sqlText).toBe(
      "INSERT INTO <TARGET_TABLE> (<PROJECT_COLUMN>, <ITEM_COLUMN>, <OWNER_COLUMN>)\n" +
        "VALUES (:project_code, :item_name, :in_owner)",
    );
  });

  it("adds the Revision for a PR System", () => {
    const [del, ins] = replaceExample("PR", { ...BLOCK, inputKeys: [] });
    expect(del.sqlText).toBe(
      "DELETE FROM <TARGET_TABLE>\n" +
        "WHERE <PROJECT_COLUMN> = :project_code AND <REVISION_COLUMN> = :revision",
    );
    expect(ins.sqlText).toBe(
      "INSERT INTO <TARGET_TABLE> (<PROJECT_COLUMN>, <REVISION_COLUMN>, <ITEM_COLUMN>)\n" +
        "VALUES (:project_code, :revision, :item_name)",
    );
  });
});

describe("problemLines", () => {
  it("lists what each statement refers to that the latest version lacks", () => {
    expect(
      problemLines(
        [
          { seq: 2, inputKey: "jira_key", sectionKey: null },
          { seq: 3, inputKey: null, sectionKey: "blk" },
        ],
        [BLOCK],
      ),
    ).toEqual(["문장 2 :in_jira_key", "문장 3 Item마다: Block"]);
  });
});

describe("statementErrors", () => {
  it("puts each rejected reason under its statement", () => {
    const e = new ApiError(422, "QUERY_REJECTED", "x", [
      { seq: 1, reason: "NOT_DML", detail: null },
      { seq: 2, reason: "TARGET_UNRESOLVED", detail: "NOPE" },
      { seq: 2, reason: "TIMEOUT", detail: null },
    ]);
    expect(statementErrors(e)).toEqual({
      bySeq: {
        1: ["INSERT INTO · UPDATE · MERGE INTO · DELETE FROM 중 하나여야 합니다"],
        2: ["쓰기 대상을 찾을 수 없습니다: NOPE", "문장 전체가 30초 안에 끝나지 않았습니다"],
      },
      other: [],
    });
  });

  it("keeps any other error as a general line", () => {
    expect(statementErrors(new ApiError(400, "VALIDATION_FAILED", "없는 Item Section"))).toEqual({
      bySeq: {},
      other: ["없는 Item Section"],
    });
    expect(statementErrors(null)).toEqual({ bySeq: {}, other: [] });
  });
});
