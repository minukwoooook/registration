// Summaries on the folded detail settings of an S8 Input (plan P9zk → 접힌 머리의 요약).
import type { InputTypeAttrDef } from "../../api/types";
import { usedBinds } from "../../components/bindPreview";
import { PARAM_PREFIX, getAttr, hasStaticOptions, isMulti, type EInput } from "./definitionModel";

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
  /** The name of an option API (e.g. "Jira – Project 목록"); the key when unknown. */
  optionApiLabel?: (apiKey: string) => string | undefined;
  /** The required params of an option API, once the list of option APIs has loaded. */
  optionApiRequired?: (apiKey: string) => string[] | undefined;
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
  // A successor's link stops a multi change: the switch is in the option settings (P9zzi).
  if (f.reason === "LINK_TARGET_MISMATCH") return { area: "rules" };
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
  if (input.type === "TEXT") return getAttr(input, "regex")[0] ? "입력 검증 규칙 있음" : "없음";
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
        : source === "API"
          ? apiName(input, ctx)
          : "옵션 출처 미설정";
  if (input.type !== "BUTTON") return isMulti(input) ? `${text} · 다중 선택` : text;
  return `${text} · ${isMulti(input) ? "다중 선택" : "단일 선택"}`;
}

export type CardSummary = {
  /** An orange tag: what the ADMIN still has to set. */
  needs?: "선택지 설정 필요" | "설정 확인 필요";
  text?: string;
  /** The options come from a query (the `조회 쿼리` tag). */
  query?: boolean;
  /** The options come from an option API (the `API` tag). */
  api?: boolean;
  /** The default's display name (the purple `기본값 <이름>` tag). */
  defaultName?: string;
};

/** The summary line of an S8 Input card (screens.md → S8 → 폼 구성 영역). What is missing
 * follows the refusals of a save (draft_validator) and adds no rule of its own. */
export function cardSummary(
  input: EInput,
  ctx: Pick<SummaryContext, "attrDefs" | "pluginLabel" | "optionApiLabel" | "optionApiRequired"> & {
    rejected?: boolean;
  },
): CardSummary {
  const has = (key: string) => getAttr(input, key).length > 0 || key in input.querySql;
  const missingRequired = ctx.attrDefs.some(
    (d) => d.inputType === input.type && d.required && !has(d.attrKey),
  );
  const defaultName = cardDefault(input);
  const tags = defaultName ? { defaultName } : {};
  if (input.type === "DROPDOWN" || input.type === "BUTTON") {
    const source = getAttr(input, "option_source")[0];
    if (
      !source ||
      (source === "STATIC" && input.options.length === 0) ||
      (source === "QUERY" && !has("option_query_id")) ||
      (source === "API" && !has("option_api_key")) ||
      (source === "API" && missingApiParam(input, ctx))
    )
      return { needs: "선택지 설정 필요" };
    const needs = ctx.rejected || missingRequired ? { needs: "설정 확인 필요" as const } : {};
    if (source === "QUERY")
      return { ...needs, text: "선택지를 쿼리로 가져옴", query: true, ...tags };
    if (source === "API") return { ...needs, text: `${apiName(input, ctx)}에서 가져옴`, api: true };
    return { ...needs, text: input.options.map((o) => o.label).join(" · "), ...tags };
  }
  const needs = ctx.rejected || missingRequired ? { needs: "설정 확인 필요" as const } : {};
  if (input.type === "CHECKBOX") {
    const type = getAttr(input, "action_type")[0];
    if (!type) return { ...needs, text: "확인 여부만 입력", ...tags };
    const key = getAttr(input, "action_key")[0];
    const name =
      type === "PLUGIN" ? (key && (ctx.pluginLabel(key) ?? key)) || "플러그인" : "SQL 검증";
    return { ...needs, text: `${name} 연결 · 미리보기에서는 검증하지 않음`, ...tags };
  }
  const text = getAttr(input, "regex")[0] ? "입력 검증 규칙 있음" : "텍스트 직접 입력";
  return { ...needs, text, ...tags };
}

/** An option API param the API requires is still empty (spec.md → 옵션 API). */
function missingApiParam(input: EInput, ctx: Pick<SummaryContext, "optionApiRequired">): boolean {
  const key = getAttr(input, "option_api_key")[0];
  const required = (key && ctx.optionApiRequired?.(key)) || [];
  return required.some((name) => getAttr(input, `option_api_param.${name}`).length === 0);
}

function apiName(input: EInput, ctx: Pick<SummaryContext, "optionApiLabel">): string {
  const key = getAttr(input, "option_api_key")[0];
  return (key && (ctx.optionApiLabel?.(key) ?? key)) || "API";
}

function cardDefault(input: EInput): string | undefined {
  if (input.reuse?.mode === "LINK") return undefined;
  const source = getAttr(input, "default_source")[0];
  if (source === "QUERY") return "쿼리";
  if (source !== "STATIC") return undefined;
  const values = getAttr(input, "default_value");
  if (!values.length) return undefined;
  return values.map((v) => input.options.find((o) => o.value === v)?.label ?? v).join(" · ");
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
