import { describe, expect, it } from "vitest";
import { changeLabel, violationLabel, warningLabel } from "./labels";

describe("warningLabel", () => {
  it("explains a Draft warning with where it is", () => {
    expect(
      warningLabel({
        sectionKey: "common",
        inputKey: "path",
        reason: "LINK_SOURCE_OPTIONAL",
        detail: "JIRA.out_path",
      }),
    ).toBe("common › path: 필수인데 원본 JIRA.out_path가 선행에서 필수가 아닙니다");
  });

  it("explains a Sync Query reference missing from the Draft by statement (P9zo)", () => {
    expect(
      warningLabel({
        sectionKey: null,
        inputKey: "jira_key",
        reason: "SYNC_REF_MISSING",
        detail: "2",
      }),
    ).toBe("Sync 문장 2: 참조하는 Input :in_jira_key가 Draft에 없습니다 (발행 뒤 NULL로 실행)");
    expect(
      warningLabel({ sectionKey: "blk", inputKey: null, reason: "SYNC_REF_MISSING", detail: "3" }),
    ).toBe(
      "Sync 문장 3: 실행 단위 Item Section blk가 Draft에 없습니다 (발행 뒤 남은 Item으로 실행)",
    );
  });
});

describe("changeLabel", () => {
  it("names the change and what it is about", () => {
    expect(changeLabel({ kind: "INPUT_ADDED", sectionKey: "common", inputKey: "jira_key" })).toBe(
      "Input 추가 · common › jira_key",
    );
    expect(changeLabel({ kind: "SECTION_REMOVED", sectionKey: "blk" })).toBe("Section 삭제 · blk");
  });
});

describe("violationLabel", () => {
  it("explains Item guidance violations (P9zq)", () => {
    const f = { sectionKey: "ud", inputKey: null, detail: "itemLabel" };
    expect(violationLabel({ ...f, reason: "ITEM_GUIDE_TOO_LONG" })).toBe(
      "ud: Item 입력 안내가 UTF-8 바이트 한도를 넘음 (itemLabel)",
    );
    expect(violationLabel({ ...f, reason: "ITEM_GUIDE_NOT_ALLOWED" })).toBe(
      "ud: Item 입력 안내는 User Defined Item별 Input Group에만 둘 수 있음 (itemLabel)",
    );
  });

  it("explains draft violations with where they are", () => {
    expect(
      violationLabel({
        sectionKey: "blk",
        inputKey: null,
        reason: "SUBCAT_NOT_ALLOWED",
        detail: "BLOCK",
      }),
    ).toBe("blk: P System에서 쓸 수 없는 Item Type (BLOCK)");
    expect(
      violationLabel({
        sectionKey: "common",
        inputKey: "dd",
        reason: "BIND_NOT_ALLOWED",
        detail: "revision",
      }),
    ).toBe("common › dd: 허용되지 않는 바인드 변수: :revision");
    expect(
      violationLabel({
        sectionKey: "common",
        inputKey: "dd",
        reason: "DEFAULT_SOURCE_MISMATCH",
        detail: "STATIC",
      }),
    ).toBe(
      "common › dd: 기본값 출처가 옵션 출처와 맞지 않음 (정적 목록은 정적 목록 기본값, 쿼리는 쿼리 기본값만)",
    );
    expect(violationLabel({ reason: "SECTION_COUNT" })).toBe(
      "Section 구성: 공통 Section은 1개, 목록형 Item Type은 System마다 1개",
    );
  });

  it("calls a Sub Category an Item Type, as the screens do", () => {
    for (const reason of ["UNKNOWN_SUBCAT", "SUBCAT_CHANGED", "LINK_SUBCAT_MISMATCH"])
      expect(violationLabel({ reason })).toMatch(/Item Type/);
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
    expect(violationLabel({ reason: "LINK_PR_TO_P", detail: "POM.owner" })).toBe(
      "Revision별 선행의 Input은 Project 공통 System에 연결할 수 없음 (POM.owner)",
    );
    expect(changeLabel({ kind: "REUSE_CHANGED", sectionKey: "common", inputKey: "path" })).toBe(
      "선행 연결 변경 · common › path",
    );
  });

  it("explains Input Group violations and the Input Group change (P9zg)", () => {
    const at = (reason: string, detail: string | null, inputKey: string | null = "a") =>
      violationLabel({ sectionKey: "common", inputKey, reason, detail });
    expect(at("INPUT_GROUP_FORMAT", " Env")).toBe(
      "common › a: Input Group 이름 형식 오류 (앞뒤 공백 없이, 비우지 않고, 100바이트 이내) ( Env)",
    );
    expect(at("DUPLICATE_GROUP_NAME", "Env")).toBe(
      "common › a: 다른 구역(Common, Input Group, Item별 Input Group)과 같은 이름 (Env)",
    );
    expect(at("INPUT_GROUP_NOT_COMMON", null)).toBe(
      "common › a: Input Group은 공통 Section의 Input에만 지정할 수 있음",
    );
    expect(at("INPUT_GROUP_ORDER", "Env")).toBe(
      "common › a: Input Group 순서: Common의 Input 다음에 Input Group마다 한 묶음 (Env)",
    );
    expect(
      changeLabel({ kind: "INPUT_GROUP_CHANGED", sectionKey: "common", inputKey: "path" }),
    ).toBe("Input Group 변경 · common › path");
  });

  it("falls back to the raw reason", () => {
    expect(violationLabel({ inputKey: "a", reason: "NEW_RULE", detail: "x" })).toBe(
      "a: NEW_RULE (x)",
    );
  });
});
