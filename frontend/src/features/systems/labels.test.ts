import { describe, expect, it } from "vitest";
import { changeLabel, violationLabel, violationTitle, warningLabel } from "./labels";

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

  it("names the Input instead of its keys when the name is known (P9zx)", () => {
    expect(
      warningLabel(
        {
          sectionKey: "common",
          inputKey: "path",
          reason: "LINK_SOURCE_OPTIONAL",
          detail: "JIRA.out_path",
        },
        "출력 경로",
      ),
    ).toBe("출력 경로 · 필수인데 원본 JIRA.out_path가 선행에서 필수가 아닙니다");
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
    expect(changeLabel({ kind: "REUSE_CHANGED", sectionKey: "common", inputKey: "path" })).toBe(
      "선행 연결 변경 · common › path",
    );
    expect(
      changeLabel({ kind: "INPUT_GROUP_CHANGED", sectionKey: "common", inputKey: "path" }),
    ).toBe("Input Group 변경 · common › path");
  });
});

// Sentences: progress/P9zx → 문구 대조표 B.
describe("violationLabel (P9zx)", () => {
  const env = { sectionKey: "common", inputKey: "env" };
  const named = {
    where: "실행 환경",
    attrLabel: (k: string) => ({ regex: "입력 검증 · 정규식", option_query_id: "조회 쿼리" })[k],
  };
  const at = (reason: string, detail?: string | null) =>
    violationLabel({ ...env, reason, detail }, named);

  it("names the Input and says how to fix it", () => {
    expect(at("MISSING_OPTIONS")).toBe("실행 환경 · 선택지를 하나 이상 추가하세요.");
    expect(at("MISSING_ATTR", "option_source")).toBe(
      "실행 환경 · 선택지를 직접 작성할지, 쿼리나 API로 가져올지 고르세요.",
    );
    expect(at("MISSING_ATTR", "option_query_id")).toBe(
      "실행 환경 · 선택지를 가져올 조회 쿼리를 작성하세요.",
    );
    expect(at("MISSING_ATTR", "action_param.project_key")).toBe(
      "실행 환경 · project_key을 입력하세요.",
    );
    expect(at("MISSING_ATTR", "regex")).toBe("실행 환경 · 입력 검증 · 정규식을 설정하세요.");
    expect(at("KEY_FORMAT")).toBe(
      "실행 환경 · Input Key는 영문 소문자로 시작하는 30자 이내의 영문 소문자·숫자·밑줄로 입력하세요.",
    );
    expect(at("DUPLICATE_KEY")).toBe("실행 환경 · Input Key가 다른 Input과 같습니다.");
    expect(at("DUPLICATE_OPTION", "A")).toBe(
      "실행 환경 · 선택지의 저장 값이 서로 같아요. 다른 값으로 바꾸세요.",
    );
    expect(at("BAD_REGEX", "regex")).toBe(
      "실행 환경 · 입력 검증 규칙을 올바른 정규식으로 수정하세요.",
    );
    expect(at("BAD_VALUE", "action_key")).toBe(
      "실행 환경 · 연결한 Action을 찾을 수 없습니다. Action을 다시 고르세요.",
    );
    expect(at("BAD_VALUE", "regex")).toBe("실행 환경 · 입력 검증 · 정규식의 값 형식을 확인하세요.");
    expect(at("EMPTY_ATTR", "regex")).toBe("실행 환경 · 입력 검증 · 정규식의 값을 채우세요.");
    expect(at("DEFAULT_SOURCE_MISMATCH", "STATIC")).toBe(
      "실행 환경 · 선택지를 가져오는 방법이 바뀌었어요. 기본값을 다시 선택하세요.",
    );
    expect(at("LINK_TYPE_MISMATCH", "JIRA.mods")).toBe(
      "실행 환경 · 연결한 선행 Input과 타입이 다릅니다. 같은 타입의 Input을 고르세요.",
    );
    expect(at("LINK_TARGET_MISMATCH", "ACME.t")).toBe(
      "실행 환경 · 다른 System이 이 Input을 연결로 받고 있어 여러 개 선택 허용을 바꿀 수 없습니다(ACME.t). 후행 System의 연결을 먼저 바꾸세요.",
    );
    expect(at("PRED_NOT_LISTED", "JIRA.out")).toBe(
      "실행 환경 · 연결한 System이 선행 목록에 없습니다. 선후행 · 연결 탭에서 선행으로 추가하세요.",
    );
    expect(at("LINK_PR_TO_P", "POM.owner")).toBe(
      "실행 환경 · Revision마다(PR) 받는 선행의 Input은 Project마다 한 번(P) System에 연결할 수 없습니다.",
    );
    expect(at("DUPLICATE_GROUP_NAME", "Env")).toBe(
      "실행 환경 · Common 이외의 중복되지 않는 이름을 사용하세요.",
    );
  });

  it("puts the query's name before the query executor's sentence", () => {
    expect(
      violationLabel(
        { ...env, reason: "BIND_NOT_ALLOWED", detail: "revision", attr: "option_query_id" },
        named,
      ),
    ).toBe("실행 환경 · 조회 쿼리: 허용되지 않는 바인드 변수: :revision");
    expect(violationLabel({ ...env, reason: "BIND_NOT_ALLOWED", detail: "revision" }, named)).toBe(
      "실행 환경 · 허용되지 않는 바인드 변수: :revision",
    );
  });

  it("falls back to the keys where no name is known", () => {
    expect(
      violationLabel({
        sectionKey: "blk",
        inputKey: null,
        reason: "SUBCAT_NOT_ALLOWED",
        detail: "BLOCK",
      }),
    ).toBe("blk · Project마다 한 번(P) System에서는 이 Item Type을 쓸 수 없습니다.");
    expect(violationLabel({ reason: "SECTION_COUNT" })).toBe(
      "Item별 Input Group은 목록형 Item Type마다 하나만 둘 수 있습니다.",
    );
    const ud = { sectionKey: "ud", inputKey: null, detail: "itemLabel" };
    expect(violationLabel({ ...ud, reason: "ITEM_GUIDE_TOO_LONG" })).toBe(
      "ud · Item 입력 안내를 줄이세요.",
    );
    expect(violationLabel({ ...ud, reason: "ITEM_GUIDE_NOT_ALLOWED" })).toBe(
      "ud · Item 입력 안내는 User Defined Item별 Input Group에만 둘 수 있습니다.",
    );
    expect(violationLabel({ sectionKey: "common", inputKey: "a", reason: "LABEL_TOO_LONG" })).toBe(
      "common › a · Input 이름을 UTF-8 200바이트 이내로 줄이세요.",
    );
  });

  it("calls a Sub Category an Item Type, as the screens do", () => {
    for (const reason of ["UNKNOWN_SUBCAT", "SUBCAT_CHANGED", "LINK_SUBCAT_MISMATCH"])
      expect(violationLabel({ reason })).toMatch(/Item Type/);
  });

  it("keeps an unknown reason as it came", () => {
    expect(violationLabel({ inputKey: "a", reason: "NEW_RULE", detail: "x" })).toBe(
      "a · NEW_RULE (x)",
    );
  });

  it("keeps the keys, reason and detail for the tooltip", () => {
    expect(violationTitle({ ...env, reason: "MISSING_ATTR", detail: "option_source" })).toBe(
      "common › env · MISSING_ATTR (option_source)",
    );
    expect(violationTitle({ reason: "SECTION_COUNT" })).toBe("SECTION_COUNT");
  });
});
