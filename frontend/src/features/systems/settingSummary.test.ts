import { describe, expect, it } from "vitest";
import type { InputType, InputTypeAttrDef } from "../../api/types";
import type { EInput } from "./definitionModel";
import { cardSummary, settingSummary, violationArea, type SummaryContext } from "./settingSummary";

const def = (inputType: string, attrKey: string, sortOrder: number) =>
  ({
    inputType,
    attrKey,
    label: attrKey,
    valueKind: "TEXT",
    required: false,
    multi: false,
    sortOrder,
  }) as InputTypeAttrDef;

const DEFS: InputTypeAttrDef[] = [
  def("TEXT", "regex", 1),
  def("TEXT", "default_source", 10),
  def("DROPDOWN", "option_source", 1),
  def("DROPDOWN", "default_source", 10),
  def("BUTTON", "option_source", 1),
  def("BUTTON", "multi_yn", 3),
  def("BUTTON", "default_source", 10),
  def("CHECKBOX", "action_type", 1),
  def("CHECKBOX", "default_source", 10),
];

const input = (type: InputType, patch: Partial<EInput> = {}): EInput => ({
  uid: "u1",
  inputKey: "os",
  type,
  label: "실행 환경",
  description: null,
  required: false,
  attrs: [],
  options: [],
  isNew: false,
  keyFollowsName: false,
  querySql: {},
  ...patch,
});

const attrs = (o: Record<string, string[]>) =>
  Object.entries(o).map(([key, values]) => ({ key, values }));

const opts = (...values: string[]) => values.map((v, i) => ({ value: v, label: v, sortOrder: i }));

const ctx: SummaryContext = {
  attrDefs: DEFS,
  systemName: (code) => ({ PERF: "Performance" })[code],
  pluginLabel: (key) => ({ jira_project_admin: "Jira 프로젝트 관리자" })[key],
};

describe("settingSummary — 값 규칙", () => {
  it("Text: 없음 / 입력 검증 규칙 있음 (P9zw)", () => {
    expect(settingSummary(input("TEXT"), ctx).rules?.text).toBe("없음");
    const withRegex = input("TEXT", { attrs: attrs({ regex: ["^A$"] }) });
    expect(settingSummary(withRegex, ctx).rules?.text).toBe("입력 검증 규칙 있음");
  });

  it("Dropdown: 정적 목록 개수, 쿼리, 미설정", () => {
    const fixed = input("DROPDOWN", {
      attrs: attrs({ option_source: ["STATIC"] }),
      options: opts("linux", "windows"),
    });
    expect(settingSummary(fixed, ctx).rules?.text).toBe("정적 목록 · 2개");
    const query = input("DROPDOWN", { attrs: attrs({ option_source: ["QUERY"] }) });
    expect(settingSummary(query, ctx).rules?.text).toBe("쿼리 사용");
    expect(settingSummary(input("DROPDOWN"), ctx).rules?.text).toBe("옵션 출처 미설정");
  });

  it("Button: 출처 뒤에 단일 / 다중 선택", () => {
    const single = input("BUTTON", { attrs: attrs({ option_source: ["QUERY"] }) });
    expect(settingSummary(single, ctx).rules?.text).toBe("쿼리 사용 · 단일 선택");
    const multi = input("BUTTON", {
      attrs: attrs({ option_source: ["STATIC"], multi_yn: ["Y"] }),
      options: opts("a"),
    });
    expect(settingSummary(multi, ctx).rules?.text).toBe("정적 목록 · 1개 · 다중 선택");
  });

  it("Dropdown: 다중 선택이면 출처 뒤에 다중 선택 (P9zzi)", () => {
    const multi = input("DROPDOWN", {
      attrs: attrs({ option_source: ["STATIC"], multi_yn: ["Y"] }),
      options: opts("a"),
    });
    expect(settingSummary(multi, ctx).rules?.text).toBe("정적 목록 · 1개 · 다중 선택");
  });

  it("Checkbox: Action 없음 / SQL 검증 / 플러그인 표시명", () => {
    expect(settingSummary(input("CHECKBOX"), ctx).rules?.text).toBe("Action 없음");
    const sql = input("CHECKBOX", { attrs: attrs({ action_type: ["SQL"] }) });
    expect(settingSummary(sql, ctx).rules?.text).toBe("SQL 검증");
    const plugin = input("CHECKBOX", {
      attrs: attrs({ action_type: ["PLUGIN"], action_key: ["jira_project_admin"] }),
    });
    expect(settingSummary(plugin, ctx).rules?.text).toBe("Jira 프로젝트 관리자");
  });
});

describe("settingSummary — 선행 연결", () => {
  it("연결 안 함 / Link · System / Prefill · System", () => {
    expect(settingSummary(input("TEXT"), ctx).link?.text).toBe("연결 안 함");
    const link = input("TEXT", { reuse: { mode: "LINK", systemCode: "PERF", inputKey: "spec" } });
    expect(settingSummary(link, ctx).link?.text).toBe("Link · Performance");
    const prefill = input("TEXT", {
      reuse: { mode: "PREFILL", systemCode: "PERF", inputKey: "spec" },
    });
    expect(settingSummary(prefill, ctx).link?.text).toBe("Prefill · Performance");
  });

  it("Checkbox에는 선행 연결 구역이 없다", () => {
    expect(settingSummary(input("CHECKBOX"), ctx).link).toBeUndefined();
  });
});

describe("settingSummary — 기본값", () => {
  it("없음 / 고정 값 개수 / 쿼리 사용", () => {
    expect(settingSummary(input("TEXT"), ctx).default?.text).toBe("없음");
    const fixed = input("TEXT", {
      attrs: attrs({ default_source: ["STATIC"], default_value: ["linux"] }),
    });
    expect(settingSummary(fixed, ctx).default?.text).toBe("고정 값 · 1개");
    const query = input("TEXT", { attrs: attrs({ default_source: ["QUERY"] }) });
    expect(settingSummary(query, ctx).default?.text).toBe("쿼리 사용");
  });

  it("정적 목록 Dropdown의 고정 값은 정적 목록 개수 (P9zu)", () => {
    const fixed = input("DROPDOWN", {
      attrs: attrs({ option_source: ["STATIC"], default_source: ["STATIC"], default_value: ["A"] }),
      options: opts("A", "B"),
    });
    expect(settingSummary(fixed, ctx).default?.text).toBe("정적 목록 · 1개");
  });

  it("Link면 Link로 사용 안 함", () => {
    const link = input("TEXT", {
      attrs: attrs({ default_source: ["STATIC"], default_value: ["linux"] }),
      reuse: { mode: "LINK", systemCode: "PERF", inputKey: "spec" },
    });
    expect(settingSummary(link, ctx).default?.text).toBe("Link로 사용 안 함");
  });

  it("Action이 있는 Checkbox와 기본값 속성이 없는 타입에는 기본값 구역이 없다", () => {
    const action = input("CHECKBOX", { attrs: attrs({ action_type: ["SQL"] }) });
    expect(settingSummary(action, ctx).default).toBeUndefined();
    expect(settingSummary(input("CHECKBOX"), ctx).default?.text).toBe("없음");
    const noDefault = {
      ...ctx,
      attrDefs: DEFS.filter((d) => d.inputType !== "TEXT" || d.attrKey === "regex"),
    };
    expect(settingSummary(input("TEXT"), noDefault).default).toBeUndefined();
  });
});

describe("settingSummary — Input Key", () => {
  it("발행된 Key는 변경 불가, 새 Key는 발행 전 수정 가능", () => {
    expect(settingSummary(input("TEXT"), ctx).key.text).toBe("os · 발행됨 · 변경 불가");
    expect(settingSummary(input("TEXT", { isNew: true }), ctx).key.text).toBe(
      "os · 발행 전 수정 가능",
    );
  });
});

describe("violationArea — 서버 오류가 가리키는 구역", () => {
  const defs = [
    ...DEFS,
    { ...def("DROPDOWN", "option_query_id", 2), valueKind: "QUERY_REF" },
    { ...def("DROPDOWN", "default_query_id", 12), valueKind: "QUERY_REF" },
  ] as InputTypeAttrDef[];
  const dd = input("DROPDOWN", {
    attrs: attrs({
      option_source: ["QUERY"],
      option_query_id: ["1"],
      default_source: ["QUERY"],
      default_query_id: ["2"],
    }),
    querySql: { default_query_id: "SELECT <VALUE_COLUMN> AS VALUE FROM t WHERE x = :in_spec" },
  });
  const sqlById = { 1: "SELECT a VALUE, b LABEL FROM t WHERE p = :project_code" };
  const at = (reason: string, detail: string | null = null) =>
    violationArea({ reason, detail }, dd, defs, sqlById);

  it("follows the attribute named in the detail", () => {
    expect(at("MISSING_ATTR", "option_query_id")).toEqual({
      area: "rules",
      attr: "option_query_id",
    });
    expect(at("EMPTY_ATTR", "default_source")).toEqual({ area: "default" });
    expect(at("MISSING_ATTR", "action_param.v")).toEqual({ area: "rules" });
  });

  it("knows the area of option, key, default and link reasons", () => {
    expect(at("MISSING_OPTIONS")).toEqual({ area: "rules" });
    expect(at("DUPLICATE_OPTION")).toEqual({ area: "rules" });
    expect(at("KEY_FORMAT")).toEqual({ area: "key" });
    expect(at("DUPLICATE_KEY")).toEqual({ area: "key" });
    expect(at("DEFAULT_NOT_ALLOWED")).toEqual({ area: "default" });
    expect(at("DEFAULT_SOURCE_MISMATCH", "STATIC")).toEqual({ area: "default" });
    expect(at("LINK_TYPE_MISMATCH", "JIRA.out")).toEqual({ area: "link" });
    // a successor's link: the multi switch is in the option settings (P9zzi)
    expect(at("LINK_TARGET_MISMATCH", "ACME.t")).toEqual({ area: "rules" });
  });

  it("finds the query that holds the placeholder or uses the bind", () => {
    expect(at("TEMPLATE_PLACEHOLDER", "<VALUE_COLUMN>")).toEqual({
      area: "default",
      attr: "default_query_id",
    });
    expect(at("BIND_NOT_ALLOWED", "in_spec")).toEqual({
      area: "default",
      attr: "default_query_id",
    });
    expect(at("BIND_NOT_ALLOWED", "project_code")).toEqual({
      area: "rules",
      attr: "option_query_id",
    });
  });

  it("names no area when it cannot tell", () => {
    expect(at("TYPE_CHANGED")).toEqual({});
    expect(at("TEMPLATE_PLACEHOLDER", "<CONDITION>")).toEqual({});
  });
});

describe("settingSummary — 오류·경고 표시", () => {
  it("오류 N과 경고를 글자로 앞에 둔다", () => {
    const s = settingSummary(input("TEXT"), {
      ...ctx,
      issues: {
        rules: { errors: 2 },
        link: { errors: 0, warning: true },
        key: { errors: 1, warning: true },
      },
    });
    expect(s.rules?.issue).toBe("오류 2");
    expect(s.link?.issue).toBe("경고");
    expect(s.key.issue).toBe("오류 1 · 경고");
    expect(s.default?.issue).toBeUndefined();
  });
});

describe("cardSummary (P9zw Input 카드)", () => {
  const card = (i: EInput, rejected = false) => cardSummary(i, { ...ctx, rejected });
  const named = (...pairs: [string, string][]) =>
    pairs.map(([value, label], i) => ({ value, label, sortOrder: i }));

  it("asks for options while a Dropdown or Button has none", () => {
    expect(card(input("DROPDOWN")).needs).toBe("선택지 설정 필요");
    const emptyList = input("BUTTON", { attrs: attrs({ option_source: ["STATIC"] }) });
    expect(card(emptyList).needs).toBe("선택지 설정 필요");
    const noQuery = input("DROPDOWN", { attrs: attrs({ option_source: ["QUERY"] }) });
    expect(card(noQuery).needs).toBe("선택지 설정 필요");
    const typedQuery = { ...noQuery, querySql: { option_query_id: "SELECT 1 FROM DUAL" } };
    expect(card(typedQuery).needs).toBeUndefined();
  });

  it("joins the display names of a direct list in order, and marks a query", () => {
    const list = input("DROPDOWN", {
      attrs: attrs({ option_source: ["STATIC"] }),
      options: named(["dev", "개발"], ["prd", "운영"]),
    });
    expect(card(list)).toEqual({ text: "개발 · 운영" });
    const query = input("BUTTON", {
      attrs: attrs({ option_source: ["QUERY"], option_query_id: ["7"] }),
    });
    expect(card(query)).toEqual({ text: "선택지를 쿼리로 가져옴", query: true });
  });

  it("names the default by its option's display name", () => {
    const list = input("DROPDOWN", {
      attrs: attrs({
        option_source: ["STATIC"],
        default_source: ["STATIC"],
        default_value: ["prd"],
      }),
      options: named(["dev", "개발"], ["prd", "운영"]),
    });
    expect(card(list).defaultName).toBe("운영");
    const text = input("TEXT", {
      attrs: attrs({ default_source: ["STATIC"], default_value: ["abc"] }),
    });
    expect(card(text).defaultName).toBe("abc");
    const none = input("TEXT", { attrs: attrs({ default_source: ["NONE"] }) });
    expect(card(none).defaultName).toBeUndefined();
  });

  it("describes a Checkbox by its Action and a Text by its check", () => {
    expect(card(input("CHECKBOX")).text).toBe("확인 여부만 입력");
    const plugin = input("CHECKBOX", {
      attrs: attrs({ action_type: ["PLUGIN"], action_key: ["jira_project_admin"] }),
    });
    expect(card(plugin).text).toBe("Jira 프로젝트 관리자 연결 · 미리보기에서는 검증하지 않음");
    expect(card(input("TEXT")).text).toBe("텍스트 직접 입력");
    expect(card(input("TEXT", { attrs: attrs({ regex: ["^A$"] }) })).text).toBe(
      "입력 검증 규칙 있음",
    );
  });

  it("asks to check an Input the last save refused or that misses a required attribute", () => {
    expect(card(input("TEXT"), true).needs).toBe("설정 확인 필요");
    const required = { ...ctx, attrDefs: [{ ...def("TEXT", "regex", 1), required: true }] };
    expect(cardSummary(input("TEXT"), required).needs).toBe("설정 확인 필요");
  });
});

describe("cardSummary for an option API (P9zzh)", () => {
  const apiCtx = {
    ...ctx,
    optionApiLabel: (k: string) => (k === "jira_projects" ? "Jira – Project 목록" : undefined),
  };

  it("asks for an option API until one is chosen, then names it", () => {
    const none = input("DROPDOWN", { attrs: attrs({ option_source: ["API"] }) });
    expect(cardSummary(none, apiCtx).needs).toBe("선택지 설정 필요");
    const chosen = input("DROPDOWN", {
      attrs: attrs({ option_source: ["API"], option_api_key: ["jira_projects"] }),
    });
    expect(cardSummary(chosen, apiCtx)).toEqual({
      text: "Jira – Project 목록에서 가져옴",
      api: true,
    });
  });

  it("asks for options while a required param of the option API is empty", () => {
    const required = { ...apiCtx, optionApiRequired: () => ["jira"] };
    const noJira = input("DROPDOWN", {
      attrs: attrs({ option_source: ["API"], option_api_key: ["jira_projects"] }),
    });
    expect(cardSummary(noJira, required).needs).toBe("선택지 설정 필요");
    const withJira = input("DROPDOWN", {
      attrs: attrs({
        option_source: ["API"],
        option_api_key: ["jira_projects"],
        "option_api_param.jira": ["JIRA_A"],
      }),
    });
    expect(cardSummary(withJira, required).needs).toBeUndefined();
  });
});
