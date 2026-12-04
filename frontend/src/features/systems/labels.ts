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

/** A Draft warning: shown with the changes, never blocks publishing. `name` is the Input's
 * display name when the caller knows it (else its keys). */
export function warningLabel(w: DraftWarning, name?: string): string {
  // A Sync Query statement refers to an Input or Item Section the Draft drops (spec → 문제 상태).
  if (w.reason === "SYNC_REF_MISSING")
    return w.inputKey
      ? `Sync 문장 ${w.detail}: 참조하는 Input :in_${w.inputKey}가 Draft에 없습니다 (발행 뒤 NULL로 실행)`
      : `Sync 문장 ${w.detail}: 실행 단위 Item Section ${w.sectionKey}가 Draft에 없습니다 (발행 뒤 남은 Item으로 실행)`;
  const text = WARNING[w.reason]?.(w.detail) ?? `${w.reason} (${w.detail})`;
  return name ? `${name} · ${text}` : `${w.sectionKey} › ${w.inputKey}: ${text}`;
}

// How to fix a save or publish refusal (progress/P9zx → 문구 대조표 B). `attr` names the
// attribute in the detail by its label (R_INPUT_TYPE_ATTR_DEF.LABEL).
const FIX: Record<string, (detail: string, attr: (key: string) => string) => string> = {
  KEY_FORMAT: () =>
    "Input Key는 영문 소문자로 시작하는 30자 이내의 영문 소문자·숫자·밑줄로 입력하세요.",
  DUPLICATE_KEY: () => "Input Key가 다른 Input과 같습니다.",
  MISSING_OPTIONS: () => "선택지를 하나 이상 추가하세요.",
  MISSING_ATTR: (d, attr) =>
    d === "option_source"
      ? "선택지를 직접 작성할지, 쿼리나 API로 가져올지 고르세요."
      : d === "option_query_id"
        ? "선택지를 가져올 조회 쿼리를 작성하세요."
        : d === "option_api_key"
          ? "선택지를 가져올 API를 고르세요."
          : d.startsWith("action_param.")
            ? `${d.slice("action_param.".length)}을 입력하세요.`
            : d.startsWith("option_api_param.")
              ? `${d.slice("option_api_param.".length)}을 입력하세요.`
              : `${attr(d)}을 설정하세요.`,
  DUPLICATE_OPTION: () => "선택지의 저장 값이 서로 같아요. 다른 값으로 바꾸세요.",
  BAD_REGEX: () => "입력 검증 규칙을 올바른 정규식으로 수정하세요.",
  EMPTY_ATTR: (d, attr) => `${attr(d)}의 값을 채우세요.`,
  BAD_VALUE: (d, attr) =>
    d === "action_key"
      ? "연결한 Action을 찾을 수 없습니다. Action을 다시 고르세요."
      : d === "option_api_key"
        ? "등록되지 않은 API입니다. API를 다시 고르세요."
        : d.startsWith("option_api_param.")
          ? `${d.slice("option_api_param.".length)}에 설정된 Jira가 아닙니다. Jira를 다시 고르세요.`
          : `${attr(d)}의 값 형식을 확인하세요.`,
  UNKNOWN_QUERY: () => "연결한 쿼리를 찾을 수 없습니다. SQL을 다시 작성하세요.",
  WRONG_PURPOSE: () => "다른 용도의 쿼리가 연결되어 있습니다. SQL을 다시 작성하세요.",
  OPTIONS_NOT_ALLOWED: () =>
    "쿼리나 API로 가져올 때는 직접 작성한 선택지를 둘 수 없습니다. 선택지를 지우세요.",
  JIRA_REF_NOT_LIST: () =>
    "Jira는 'Jira 목록' API를 쓰는 Input에서만 고를 수 있습니다. Jira를 고르는 Input을 다시 고르세요.",
  DEFAULT_SOURCE_MISMATCH: () => "선택지를 가져오는 방법이 바뀌었어요. 기본값을 다시 선택하세요.",
  DEFAULT_NOT_ALLOWED: () =>
    "Action을 연결한 Checkbox와 Link로 받는 Input은 기본값을 둘 수 없습니다. 기본값을 지우세요.",
  UNKNOWN_ATTR: (d, attr) =>
    `${attr(d)} 설정이 이 타입에 맞지 않습니다. 해당 설정을 다시 고르세요.`,
  DUPLICATE_ATTR: (d, attr) =>
    `${attr(d)} 설정이 이 타입에 맞지 않습니다. 해당 설정을 다시 고르세요.`,
  MULTI_NOT_ALLOWED: (d, attr) =>
    `${attr(d)} 설정이 이 타입에 맞지 않습니다. 해당 설정을 다시 고르세요.`,
  UNKNOWN_SUBCAT: () => "Item별 Input Group의 Item Type을 찾을 수 없습니다.",
  SUBCAT_NOT_ALLOWED: () => "Project마다 한 번(P) System에서는 이 Item Type을 쓸 수 없습니다.",
  SECTION_COUNT: () => "Item별 Input Group은 목록형 Item Type마다 하나만 둘 수 있습니다.",
  TYPE_CHANGED: () => "발행한 Input의 타입은 바꿀 수 없습니다. 새 Input으로 추가하세요.",
  SECTION_CHANGED: () => "발행한 Input은 Item별 Input Group 밖으로 옮길 수 없습니다.",
  SUBCAT_CHANGED: () => "발행한 Item별 Input Group의 Item Type은 바꿀 수 없습니다.",
  PRED_NOT_LISTED: () =>
    "연결한 System이 선행 목록에 없습니다. 선후행 · 연결 탭에서 선행으로 추가하세요.",
  SOURCE_NOT_FOUND: () =>
    "연결한 Input이 선행 System의 최신 발행 버전에 없습니다. 연결을 다시 고르세요.",
  LINK_CHECKBOX: () => "Checkbox는 Link·Prefill로 연결할 수 없습니다.",
  LINK_ITEM_TO_COMMON: () =>
    "Item별 Input Group의 값은 Common·Input Group의 Input에 연결할 수 없습니다.",
  LINK_SUBCAT_MISMATCH: () => "Item Type이 다른 Item별 Input Group끼리는 연결할 수 없습니다.",
  LINK_TYPE_MISMATCH: () => "연결한 선행 Input과 타입이 다릅니다. 같은 타입의 Input을 고르세요.",
  LINK_TARGET_MISMATCH: (d) =>
    `다른 System이 이 Input을 연결로 받고 있어 여러 개 선택 허용을 바꿀 수 없습니다(${d}). 후행 System의 연결을 먼저 바꾸세요.`,
  LINK_PR_TO_P: () =>
    "Revision마다(PR) 받는 선행의 Input은 Project마다 한 번(P) System에 연결할 수 없습니다.",
  LABEL_TOO_LONG: () => "Input 이름을 UTF-8 200바이트 이내로 줄이세요.",
  INPUT_GROUP_FORMAT: () => "Group 이름을 앞뒤 공백 없이 100바이트 이내로 입력하세요.",
  DUPLICATE_GROUP_NAME: () => "Common 이외의 중복되지 않는 이름을 사용하세요.",
  INPUT_GROUP_NOT_COMMON: () =>
    "Input Group의 구성이 맞지 않습니다. 폼 구성에서 Input을 다시 옮기세요.",
  INPUT_GROUP_ORDER: () => "Input Group의 구성이 맞지 않습니다. 폼 구성에서 Input을 다시 옮기세요.",
  ITEM_GUIDE_TOO_LONG: () => "Item 입력 안내를 줄이세요.",
  ITEM_GUIDE_NOT_ALLOWED: () =>
    "Item 입력 안내는 User Defined Item별 Input Group에만 둘 수 있습니다.",
};

export type ViolationContext = {
  /** The Input's (or Group's) display name; without it the keys say where. */
  where?: string;
  /** The label of an attribute of the Input's type. */
  attrLabel?: (attrKey: string) => string | undefined;
};

type Violation = ErrorField & { sectionKey?: string | null; attr?: string };

/** `<Input 이름> · <how to fix it>` for a save or publish refusal (screens.md → Draft 줄). */
export function violationLabel(f: Violation, ctx: ViolationContext = {}): string {
  const where = ctx.where ?? [f.sectionKey, f.inputKey].filter(Boolean).join(" › ");
  const text = violationFix(f, ctx.attrLabel);
  return where ? `${where} · ${text}` : text;
}

/** The how-to-fix sentence alone (the review dialog puts the Input's name beside it). */
export function violationFix(f: Violation, attrLabel?: (key: string) => string | undefined) {
  const attr = (key: string) => attrLabel?.(key) ?? key;
  const fix = FIX[f.reason];
  if (fix) return fix(f.detail ?? "", attr);
  // Query-context reasons (BIND_NOT_ALLOWED, …) keep the executor's wording, after the query's
  // name; unknown reasons come back from it as "REASON: detail", shown as "REASON (detail)".
  const message = rejectionMessages([f])[0].replace(/^([A-Z_]+): (.*)$/, "$1 ($2)");
  return f.attr ? `${attr(f.attr)}: ${message}` : message;
}

/** The tooltip of a refusal: its keys, reason and detail. */
export function violationTitle(f: Violation): string {
  const where = [f.sectionKey, f.inputKey].filter(Boolean).join(" › ");
  const reason = f.detail ? `${f.reason} (${f.detail})` : f.reason;
  return where ? `${where} · ${reason}` : reason;
}
