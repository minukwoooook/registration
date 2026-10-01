import { describe, expect, it } from "vitest";
import { changeLabel, violationLabel } from "./labels";

describe("changeLabel", () => {
  it("names the change and what it is about", () => {
    expect(changeLabel({ kind: "INPUT_ADDED", sectionKey: "common", inputKey: "jira_key" })).toBe(
      "Input 추가 · common › jira_key",
    );
    expect(changeLabel({ kind: "SECTION_REMOVED", sectionKey: "blk" })).toBe("Section 삭제 · blk");
  });
});

describe("violationLabel", () => {
  it("explains draft violations with where they are", () => {
    expect(
      violationLabel({
        sectionKey: "blk",
        inputKey: null,
        reason: "SUBCAT_NOT_ALLOWED",
        detail: "BLOCK",
      }),
    ).toBe("blk: P System에서 쓸 수 없는 Sub Category (BLOCK)");
    expect(
      violationLabel({
        sectionKey: "common",
        inputKey: "dd",
        reason: "BIND_NOT_ALLOWED",
        detail: "revision",
      }),
    ).toBe("common › dd: 허용되지 않는 바인드 변수: :revision");
    expect(violationLabel({ reason: "SECTION_COUNT" })).toBe(
      "Section 구성: 공통 Section은 1개, 목록형 Sub Category는 System마다 1개",
    );
    expect(violationLabel({ reason: "EMPTY_DEFINITION" })).toBe("Input이 하나도 없음");
  });

  it("explains predecessor link violations and the link change", () => {
    expect(
      violationLabel({
        sectionKey: "common",
        inputKey: "path",
        reason: "LINK_TYPE_MISMATCH",
        detail: "JIRA.mods",
      }),
    ).toBe("common › path: 선행 Input과 타입이 맞지 않음 (JIRA.mods)");
    expect(violationLabel({ reason: "PRED_NOT_LISTED", detail: "JIRA.out" })).toBe(
      "선행 목록에 없는 System을 가리킴 (JIRA.out)",
    );
    expect(changeLabel({ kind: "REUSE_CHANGED", sectionKey: "common", inputKey: "path" })).toBe(
      "선행 연결 변경 · common › path",
    );
  });

  it("falls back to the raw reason", () => {
    expect(violationLabel({ inputKey: "a", reason: "NEW_RULE", detail: "x" })).toBe(
      "a: NEW_RULE (x)",
    );
  });
});
