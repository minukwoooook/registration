// Summaries on the folded detail settings of an S8 Input (plan P9zk → 접힌 머리의 요약).
import type { InputTypeAttrDef } from "../../api/types";
import { usedBinds } from "../../components/bindPreview";
import { PARAM_PREFIX, getAttr, hasStaticOptions, type EInput } from "./definitionModel";

export type SettingArea = "rules" | "link" | "default" | "key";

export type AreaSummary = {
  text: string;
  /** "오류 N", "경고" or both, in words (not colour alone); absent when clean. */
  issue?: string;
};

export type SummaryContext = {
  attrDefs: InputTypeAttrDef[];
  systemName: (systemCode: string) => string | undefined;
  pluginLabel: (pluginKey: string) => string | undefined;
  issues?: Partial<Record<SettingArea, { errors: number; warning?: boolean }>>;
};

/** One summary per area that applies to the Input; an area left out is not drawn. */
export function settingSummary(
  input: EInput,
  ctx: SummaryContext,
): Partial<Record<Exclude<SettingArea, "key">, AreaSummary>> & { key: AreaSummary } {
  const issue = (area: SettingArea) => {
    const i = ctx.issues?.[area];
    const parts = [
      ...(i && i.errors > 0 ? [`오류 ${i.errors}`] : []),
      ...(i?.warning ? ["경고"] : []),
    ];
    return parts.length > 0 ? { issue: parts.join(" · ") } : {};
  };
  const defs = ctx.attrDefs.filter((d) => d.inputType === input.type);
  const checkbox = input.type === "CHECKBOX";
  const action = checkbox && getAttr(input, "action_type").length > 0;
  const hasDefault = defs.some((d) => d.attrKey === "default_source") && !action;
  const hasRules = defs.some((d) => !d.attrKey.startsWith("default_"));
  return {
    ...(hasRules ? { rules: { text: rulesText(input, ctx), ...issue("rules") } } : {}),
    ...(checkbox ? {} : { link: { text: linkText(input, ctx), ...issue("link") } }),
    ...(hasDefault ? { default: { text: defaultText(input), ...issue("default") } } : {}),
    key: {
      text: `${input.inputKey} · ${input.isNew ? "발행 전 수정 가능" : "발행됨 · 변경 불가"}`,
      ...issue("key"),
    },
  };
}

const areaOfAttr = (key: string): SettingArea => (key.startsWith("default_") ? "default" : "rules");

const REASON_AREA: Record<string, SettingArea> = {
  MISSING_OPTIONS: "rules",
  DUPLICATE_OPTION: "rules",
  OPTIONS_NOT_ALLOWED: "rules",
  KEY_FORMAT: "key",
  DUPLICATE_KEY: "key",
  DEFAULT_NOT_ALLOWED: "default",
  DEFAULT_SOURCE_MISMATCH: "default",
};

/** Where a save or publish refusal of `input` points: its detail area and, for a query, the
 * query attribute whose SQL dialog to open. The server names the attribute in the detail, or
 * the placeholder or bind found in the SQL (draft_validator). Empty when it cannot tell. */
export function violationArea(
  f: { reason: string; detail?: string | null },
  input: EInput,
  defs: InputTypeAttrDef[],
  querySqlById: Record<number, string>,
): { area?: SettingArea; attr?: string } {
  const own = defs.filter((d) => d.inputType === input.type);
  const queryAttrs = own.filter((d) => d.valueKind === "QUERY_REF").map((d) => d.attrKey);
  const detail = f.detail ?? "";
  if (detail.startsWith(PARAM_PREFIX)) return { area: "rules" };
  if (own.some((d) => d.attrKey === detail))
    return { area: areaOfAttr(detail), ...(queryAttrs.includes(detail) ? { attr: detail } : {}) };
  if (REASON_AREA[f.reason]) return { area: REASON_AREA[f.reason] };
  if (f.reason.startsWith("LINK_")) return { area: "link" };
  const sqlOf = (key: string) =>
    input.querySql[key] ?? querySqlById[Number(getAttr(input, key)[0])] ?? "";
  const holds =
    f.reason === "TEMPLATE_PLACEHOLDER"
      ? (key: string) => !!detail && sqlOf(key).toUpperCase().includes(detail)
      : f.reason === "BIND_NOT_ALLOWED"
        ? (key: string) => usedBinds(sqlOf(key)).has(detail)
        : () => false;
  const attr = queryAttrs
    .filter((k) => getAttr(input, k).length > 0 || k in input.querySql)
    .find(holds);
  if (attr) return { area: areaOfAttr(attr), attr };
  if (f.reason === "BIND_NOT_ALLOWED" && input.attrs.some((a) => a.key.startsWith(PARAM_PREFIX)))
    return { area: "rules" };
  return {};
}

function rulesText(input: EInput, ctx: SummaryContext): string {
  if (input.type === "TEXT")
    return getAttr(input, "regex")[0] ? "형식 검사 사용" : "형식 검사 없음";
  if (input.type === "CHECKBOX") {
    const type = getAttr(input, "action_type")[0];
    if (type === "SQL") return "SQL 검증";
    if (type === "PLUGIN") {
      const key = getAttr(input, "action_key")[0];
      return (key && (ctx.pluginLabel(key) ?? key)) || "플러그인";
    }
    return "Action 없음";
  }
  const source = getAttr(input, "option_source")[0];
  const text =
    source === "STATIC"
      ? `정적 목록 · ${input.options.length}개`
      : source === "QUERY"
        ? "쿼리 사용"
        : "옵션 출처 미설정";
  if (input.type !== "BUTTON") return text;
  return `${text} · ${getAttr(input, "multi_yn")[0] === "Y" ? "다중 선택" : "단일 선택"}`;
}

function linkText(input: EInput, ctx: SummaryContext): string {
  const r = input.reuse;
  if (!r) return "연결 안 함";
  const name = ctx.systemName(r.systemCode) ?? r.systemCode;
  return `${r.mode === "LINK" ? "Link" : "Prefill"} · ${name}`;
}

function defaultText(input: EInput): string {
  if (input.reuse?.mode === "LINK") return "Link로 사용 안 함";
  const source = getAttr(input, "default_source")[0];
  if (source === "STATIC")
    return `${hasStaticOptions(input) ? "정적 목록" : "고정 값"} · ${getAttr(input, "default_value").length}개`;
  if (source === "QUERY") return "쿼리 사용";
  return "없음";
}
