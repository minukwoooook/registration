// Readable text for version changes and Draft violations (docs/api.md → PUT draft).
import type { Change, DraftWarning } from "../../api/types";
import type { ErrorField } from "../../api/client";
import { rejectionMessages } from "../../api/queryRejection";

const CHANGE: Record<string, string> = {
  SECTION_ADDED: "Section 추가",
  SECTION_REMOVED: "Section 삭제",
  MIN_ITEMS_CHANGED: "최소 Item 수 변경",
  DISPLAY_CHANGED: "표시 정보 변경",
  INPUT_ADDED: "Input 추가",
  INPUT_REMOVED: "Input 삭제",
  REQUIRED_CHANGED: "필수 여부 변경",
  ATTRS_CHANGED: "속성 변경",
  OPTIONS_CHANGED: "옵션 변경",
  REUSE_CHANGED: "선행 연결 변경",
  INPUT_GROUP_CHANGED: "Input Group 변경",
};

export function changeLabel(c: Change): string {
  const where = [c.sectionKey, c.inputKey].filter(Boolean).join(" › ");
  return `${CHANGE[c.kind] ?? c.kind} · ${where}`;
}

const WARNING: Record<string, (detail: string) => string> = {
  LINK_SOURCE_OPTIONAL: (d) => `필수인데 원본 ${d}가 선행에서 필수가 아닙니다`,
};

/** A Draft warning: shown with the changes, never blocks publishing. */
export function warningLabel(w: DraftWarning): string {
  // A Sync Query statement refers to an Input or Item Section the Draft drops (spec → 문제 상태).
  if (w.reason === "SYNC_REF_MISSING")
    return w.inputKey
      ? `Sync 문장 ${w.detail}: 참조하는 Input :in_${w.inputKey}가 Draft에 없습니다 (발행 뒤 NULL로 실행)`
      : `Sync 문장 ${w.detail}: 실행 단위 Item Section ${w.sectionKey}가 Draft에 없습니다 (발행 뒤 남은 Item으로 실행)`;
  const text = WARNING[w.reason]?.(w.detail) ?? `${w.reason} (${w.detail})`;
  return `${w.sectionKey} › ${w.inputKey}: ${text}`;
}

const VIOLATION: Record<string, string> = {
  KEY_FORMAT: "Key 형식 오류 (영문 소문자로 시작, 소문자·숫자·밑줄 30자 이내)",
  DUPLICATE_KEY: "Key 중복",
  UNKNOWN_SUBCAT: "없는 Item Type",
  UNKNOWN_ATTR: "이 타입에 없는 속성",
  DUPLICATE_ATTR: "속성 중복",
  EMPTY_ATTR: "속성 값이 비어 있음",
  MULTI_NOT_ALLOWED: "값을 하나만 넣을 수 있는 속성",
  BAD_VALUE: "속성 값 형식 오류",
  BAD_REGEX: "정규식 오류",
  UNKNOWN_QUERY: "없는 쿼리",
  WRONG_PURPOSE: "용도가 다른 쿼리",
  MISSING_ATTR: "필요한 속성이 없음",
  MISSING_OPTIONS: "정적 옵션이 없음",
  OPTIONS_NOT_ALLOWED: "정적 옵션을 쓸 수 없음",
  DUPLICATE_OPTION: "옵션 값 중복",
  DEFAULT_SOURCE_MISMATCH:
    "기본값 출처가 옵션 출처와 맞지 않음 (정적 목록은 정적 목록 기본값, 쿼리는 쿼리 기본값만)",
  SECTION_COUNT: "Section 구성: 공통 Section은 1개, 목록형 Item Type은 System마다 1개",
  SUBCAT_NOT_ALLOWED: "P System에서 쓸 수 없는 Item Type",
  TYPE_CHANGED: "발행된 Input의 타입은 바꿀 수 없음",
  SECTION_CHANGED: "발행된 Input의 Section은 바꿀 수 없음",
  SUBCAT_CHANGED: "발행된 Section의 Item Type은 바꿀 수 없음",
  DEFAULT_NOT_ALLOWED: "Action이 있는 Checkbox와 Link Input은 기본값을 둘 수 없음",
  PRED_NOT_LISTED: "선행 목록에 없는 System을 가리킴",
  SOURCE_NOT_FOUND: "선행의 최신 발행 버전에 없는 Input",
  LINK_CHECKBOX: "Checkbox는 연결할 수 없음",
  LINK_ITEM_TO_COMMON: "Item Section의 값은 공통 Section에 연결할 수 없음",
  LINK_SUBCAT_MISMATCH: "Item Type이 다른 Section끼리는 연결할 수 없음",
  LINK_TYPE_MISMATCH: "선행 Input과 타입이 맞지 않음",
  LINK_PR_TO_P: "Revision별 선행의 Input은 Project 공통 System에 연결할 수 없음",
  INPUT_GROUP_FORMAT: "Input Group 이름 형식 오류 (앞뒤 공백 없이, 비우지 않고, 100바이트 이내)",
  DUPLICATE_GROUP_NAME: "다른 구역(Common, Input Group, Item별 Input Group)과 같은 이름",
  INPUT_GROUP_NOT_COMMON: "Input Group은 공통 Section의 Input에만 지정할 수 있음",
  INPUT_GROUP_ORDER: "Input Group 순서: Common의 Input 다음에 Input Group마다 한 묶음",
  ITEM_GUIDE_TOO_LONG: "Item 입력 안내가 UTF-8 바이트 한도를 넘음",
  ITEM_GUIDE_NOT_ALLOWED: "Item 입력 안내는 User Defined Item별 Input Group에만 둘 수 있음",
};

export function violationLabel(f: ErrorField & { sectionKey?: string | null }): string {
  const where = [f.sectionKey, f.inputKey].filter(Boolean).join(" › ");
  // Query-context reasons (BIND_NOT_ALLOWED, …) share the executor's wording; unknown reasons
  // come back from it as "REASON: detail", shown as "REASON (detail)".
  // The label already says what DEFAULT_SOURCE_MISMATCH's detail (a source code) would.
  const detail = f.detail && f.reason !== "DEFAULT_SOURCE_MISMATCH" ? ` (${f.detail})` : "";
  const text = VIOLATION[f.reason]
    ? VIOLATION[f.reason] + detail
    : rejectionMessages([f])[0].replace(/^([A-Z_]+): (.*)$/, "$1 ($2)");
  return where ? `${where}: ${text}` : text;
}
