import { EyeOutlined } from "@ant-design/icons";
import { Alert, Button, Space, Spin, Tag, Typography } from "antd";
import { useEffect, useState, type CSSProperties } from "react";
import { apiFetch } from "../../api/client";
import type {
  Form,
  FormSection,
  FormValues,
  InputDef,
  QueryPurpose,
  QueryTestResult,
  RuntimeOption,
  Scope,
  SubcatType,
} from "../../api/types";
import { InputRenderer, NOT_CHECKED_IN_PREVIEW } from "../../components/InputRenderer";
import { SampleProjectPicker, type Sample } from "../../components/SampleProjectPicker";
import { C } from "../../app/theme";
import { InputForm, ItemSection } from "../registrations/InputForm";
import type { Runtime } from "../registrations/runtime";
import { ZoneBox } from "../registrations/ZoneBox";
import { zonesOf } from "../registrations/zones";
import {
  API_PARAM_PREFIX,
  getAttr,
  itemGuideOf,
  type EInput,
  type ESection,
  type EditorState,
} from "./definitionModel";
import { TabIntro } from "./TabIntro";

type Props = {
  state: EditorState;
  /** SQL of saved ADMIN Queries, by id (unsaved edits are on each input's querySql). */
  querySqlById: Record<number, string>;
  subcatTypes: SubcatType[];
  /** A P System has no sample Revision. */
  scope: Scope;
  /** The System's name and description, shown above the form as the PM sees them. */
  name?: string;
  description?: string | null;
};

const CHECKS = [
  ["이름과 설명", "무엇을 입력해야 하는지 알 수 있나요?"],
  ["선택지와 기본값", "선택 목록과 처음 보이는 값이 의도한 대로인가요?"],
  ["필수 입력과 Group", "받을 정보와 함께 입력할 범위가 분명한가요?"],
];

// S8 미리보기 (screens.md). Without a sample Project, Text, static options and Checkboxes can
// be tried; an Input that needs a query waits for a sample, with the reason. With one, it is
// the PM's input form whose queries run through the ADMIN query test (POST
// /admin/queries/test), with the values typed here bound as :in_* and :item_name. Plugin
// Actions never run here. Nothing is saved.
export function PreviewPane({ state, querySqlById, subcatTypes, scope, name, description }: Props) {
  const [sample, setSample] = useState<Sample>({ projectId: null, revisionId: null });
  // [시험 값 초기화] draws the form again from the start; the sample stays.
  const [round, setRound] = useState(0);
  // Like the PM screen, a Section without Inputs is not shown.
  const shown = state.filter((s) => s.inputs.length > 0);
  const waiting =
    scope === "PR"
      ? "샘플 Project와 Revision을 고르면 조회합니다"
      : "샘플 Project를 고르면 조회합니다";
  // A listed Item zone (Block, Label) takes its Items from the sample too.
  const listed = (s: ESection) =>
    s.subcatType != null && !subcatTypes.find((t) => t.typeCode === s.subcatType)?.userDefined;
  const needSample = shown.some((s) => listed(s) || s.inputs.some(needsSample));
  return (
    <Space orientation="vertical" size={14} style={{ width: "100%" }}>
      <TabIntro
        title="입력 화면에서 직접 입력해 보세요"
        desc="여기서는 값을 입력하고 선택할 수 있어요. 시험한 값은 Input 정의나 기본값으로 저장되지 않습니다."
      />
      <div className="reg-side-layout" style={{ "--reg-side": "260px" } as CSSProperties}>
        <Space orientation="vertical" size={12} style={{ width: "100%", minWidth: 0 }}>
          <Space size={6}>
            <EyeOutlined />
            <b>미리보기</b>
            <Tag color="blue" variant="filled">
              입력 화면
            </Tag>
          </Space>
          {needSample && (
            <Space wrap>
              <SampleProjectPicker
                value={sample}
                onChange={setSample}
                withRevision={scope === "PR"}
                anyRevision
              />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                샘플을 바꾸면 시험 값이 초기화됩니다
              </Typography.Text>
            </Space>
          )}
          <div>
            <Typography.Title level={3} style={{ fontSize: 16, margin: 0 }}>
              {name}
            </Typography.Title>
            {description && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {description}
              </Typography.Text>
            )}
          </div>
          {shown.length === 0 ? (
            <Alert
              type="info"
              showIcon
              message="별도로 입력할 정보가 없습니다."
              description="사용자는 이 System을 추가한 뒤 사용할 수 있습니다."
            />
          ) : (
            <>
              {sample.projectId == null ? (
                <StaticPreview
                  key={round}
                  state={shown}
                  subcatTypes={subcatTypes}
                  waiting={waiting}
                />
              ) : (
                <SampleForm
                  key={`${sample.projectId}-${sample.revisionName}-${round}`}
                  state={shown}
                  sample={sample}
                  querySqlById={querySqlById}
                  subcatTypes={subcatTypes}
                />
              )}
              <div>
                <Button onClick={() => setRound((n) => n + 1)}>시험 값 초기화</Button>
              </div>
            </>
          )}
        </Space>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div
            style={{
              padding: "12px 14px",
              borderRadius: 7,
              background: C.primarySoft,
              fontSize: 12,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 8 }}>이 세 가지를 확인해 보세요</div>
            <ol style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
              {CHECKS.map(([title, text]) => (
                <li key={title}>
                  <b>{title}</b> — {text}
                </li>
              ))}
            </ol>
          </div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            수정이 필요하면 &apos;폼 구성&apos;으로 돌아가세요. 작성한 설정은 그대로 유지됩니다.
          </Typography.Text>
        </div>
      </div>
    </Space>
  );
}

const SKIPPED = { status: NOT_CHECKED_IN_PREVIEW, message: "" };

/** An Input whose query (options, default or SQL Action) needs a sample Project to run. */
function needsSample(i: InputDef): boolean {
  return (
    ["QUERY", "API"].includes(getAttr(i, "option_source")[0]) ||
    getAttr(i, "default_source")[0] === "QUERY" ||
    getAttr(i, "action_type")[0] === "SQL"
  );
}

const isPlugin = (i: InputDef) => {
  const action = getAttr(i, "action_type")[0];
  return action !== undefined && action !== "SQL";
};

/** One Input of the preview without a sample. */
function tryField(i: InputDef, waiting: string, key: string) {
  return (
    <InputRenderer
      key={key}
      input={i}
      unavailable={needsSample(i) ? waiting : undefined}
      runAction={isPlugin(i) ? () => Promise.resolve(SKIPPED) : undefined}
    />
  );
}

function StaticPreview({
  state,
  subcatTypes,
  waiting,
}: {
  state: EditorState;
  subcatTypes: SubcatType[];
  waiting: string;
}) {
  const zones = zonesOf<EInput, ESection>(state, { keepEmpty: false });
  const inputs = (list: EInput[]) => (
    <div className="reg-form-fields">{list.map((i) => tryField(i, waiting, i.uid))}</div>
  );
  const sections = new Map(toForm(state).sections.map((s) => [s.sectionKey, s]));
  const userDefined = (s: ESection) =>
    subcatTypes.find((t) => t.typeCode === s.subcatType)?.userDefined === true;
  // The same sheet as the PM's form (ui/style.md → 입력 폼 시트): zone cards when there are zones.
  return (
    <div className={zones ? "reg-form-sheet reg-form-sheet-zoned" : "reg-form-sheet"}>
      <div className={zones ? "reg-zone-cards" : "reg-zones"}>
        {zones
          ? zones.map((z) => (
              <ZoneBox key={z.kind === "item" ? z.section.uid : `g:${z.name}`} name={z.name}>
                {z.kind === "item" && userDefined(z.section) ? (
                  <PreviewItems
                    section={sections.get(z.section.sectionKey)!}
                    subcatTypes={subcatTypes}
                    waiting={waiting}
                  />
                ) : (
                  inputs(z.inputs)
                )}
              </ZoneBox>
            ))
          : state.map((s) => <div key={s.uid}>{inputs(s.inputs)}</div>)}
      </div>
    </div>
  );
}

/** A User Defined zone without a sample: Items can be added and tried, as on the PM screen
 * (P9zq); nothing runs and nothing is saved. */
function PreviewItems({
  section,
  subcatTypes,
  waiting,
}: {
  section: FormSection;
  subcatTypes: SubcatType[];
  waiting: string;
}) {
  const [items, setItems] = useState<string[]>([]);
  return (
    <ItemSection
      section={section}
      items={items}
      subcat={subcatTypes.find((t) => t.typeCode === section.subcatType)}
      stateOf={() => undefined}
      summaryOf={() => ""}
      field={(inp) => tryField(inp, waiting, inp.inputKey)}
      notInList={new Set()}
      onAdd={(name) => setItems((x) => [...x, name])}
      onRemove={(name) => setItems((x) => x.filter((n) => n !== name))}
    />
  );
}

/** The editor state as an empty Registration form, with the static defaults filled in. */
function toForm(state: EditorState): Form {
  return {
    registration: null,
    versionId: 0,
    predecessors: [],
    linkIssues: [],
    sections: state.map((s) => ({
      sectionKey: s.sectionKey,
      name: s.name,
      subcatType: s.subcatType,
      minItems: s.minItems,
      ...itemGuideOf(s),
      inputs: s.inputs.map((i) => ({
        inputKey: i.inputKey,
        type: i.type,
        label: i.label,
        description: i.description,
        required: i.required,
        inputGroup: i.inputGroup,
        attrs: i.attrs,
        options: i.options,
        // An option API field waits for the Inputs its params read, as on the PM screen.
        dependsOn: apiReads(i),
      })),
    })),
    items: [],
    values: state
      .filter((s) => s.subcatType == null)
      .flatMap((s) => s.inputs)
      .filter((i) => getAttr(i, "default_source")[0] === "STATIC")
      .map((i) => ({
        inputKey: i.inputKey,
        item: null,
        values: getAttr(i, "default_value"),
        source: "DEFAULT",
      })),
    missing: [],
  };
}

/** The preview with a sample: the common cells' query defaults run first, as when a
 * Registration is created (spec.md → 값의 출처와 기본값); then the PM's form. */
function SampleForm({
  state,
  sample,
  querySqlById,
  subcatTypes,
}: {
  state: EditorState;
  sample: Sample;
  querySqlById: Record<number, string>;
  subcatTypes: SubcatType[];
}) {
  const [form, setForm] = useState<Form>();
  useEffect(() => {
    let live = true;
    withQueryDefaults(state, sample, querySqlById).then((f) => live && setForm(f));
    return () => {
      live = false;
    };
    // Drawn once per sample and reset (the parent's key).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!form) return <Spin />;
  return (
    <InputForm
      form={form}
      subcatTypes={subcatTypes}
      runtime={previewRuntime(state, sample, querySqlById, subcatTypes)}
      preview
      saving={false}
      onSave={() => {}}
    />
  );
}

/** toForm plus the query defaults of common cells, one Input after another so a later query
 * can bind an earlier default. Like the backend: VALUE rows, all of them (once each) only for
 * a multi Button, kept only when the options list them; a failing query, or one that reads an
 * :in_* cell still empty, leaves the cell empty. Item cells get defaults when saved, on the PM
 * screen too, so not here. */
async function withQueryDefaults(
  state: EditorState,
  sample: Sample,
  querySqlById: Record<number, string>,
): Promise<Form> {
  const form = toForm(state);
  const values = [...form.values];
  const common = state.filter((s) => s.subcatType == null).flatMap((s) => s.inputs);
  for (const i of common) {
    if (getAttr(i, "default_source")[0] !== "QUERY") continue;
    const bound: FormValues = {
      common: Object.fromEntries(values.map((v) => [v.inputKey, v.values[0]])),
      item: {},
    };
    const queryOptions = getAttr(i, "option_source")[0] === "QUERY";
    const sqls = [sqlOf(i, "default_query_id", querySqlById)];
    if (queryOptions) sqls.push(sqlOf(i, "option_query_id", querySqlById));
    const reads = sqls.flatMap((q) => [...q.matchAll(/:in_(\w+)/gi)].map((m) => m[1]));
    if (reads.some((k) => !bound.common[k])) continue;
    try {
      const r = await runQuery(sample, "DEFAULT", sqls[0], null, bound);
      const col = r.columns.indexOf("VALUE");
      let found = r.rows.filter((row) => row[col] != null).map((row) => String(row[col]));
      const multi = i.type === "BUTTON" && getAttr(i, "multi_yn")[0] === "Y";
      found = multi ? [...new Set(found)] : found.slice(0, 1);
      const listed = new Set(
        queryOptions
          ? pairs(await runQuery(sample, "OPTION", sqls[1], null, bound)).map((o) => o.value)
          : i.options.map((o) => o.value),
      );
      found = found.filter((v) => listed.has(v));
      if (found.length > 0)
        values.push({ inputKey: i.inputKey, item: null, values: found, source: "DEFAULT" });
    } catch {
      // a failing default or option query leaves the cell empty
    }
  }
  return { ...form, values };
}

/** The Input Keys an option API Input's params read as {{in.<key>}}. */
function apiReads(i: InputDef): string[] {
  if (getAttr(i, "option_source")[0] !== "API") return [];
  const params = i.attrs.filter((a) => a.key.startsWith(API_PARAM_PREFIX));
  const keys = params.flatMap((a) => [...(a.values[0] ?? "").matchAll(TEMPLATE)].map((m) => m[1]));
  return [...new Set(keys)];
}

const TEMPLATE = /\{\{\s*in\.([a-z][a-z0-9_]*)\s*\}\}/g;

/** Runs the option API with the unsaved definition: the params' templates filled from the
 * preview's values (POST /admin/option-apis/test). */
async function runOptionApi(input: InputDef, sample: Sample, values: FormValues) {
  const filled = { ...values.common, ...values.item };
  const params = Object.fromEntries(
    input.attrs
      .filter((a) => a.key.startsWith(API_PARAM_PREFIX))
      .map((a) => [
        a.key.slice(API_PARAM_PREFIX.length),
        (a.values[0] ?? "").replace(TEMPLATE, (_, k: string) => filled[k] ?? ""),
      ]),
  );
  return apiFetch<{ options: RuntimeOption[]; truncated: boolean }>("/admin/option-apis/test", {
    method: "POST",
    body: {
      apiKey: getAttr(input, "option_api_key")[0] ?? "",
      params,
      projectId: sample.projectId,
      ...(sample.revisionId != null && { revisionId: sample.revisionId }),
    },
  });
}

/** A query of the Input: its unsaved edit, else the saved ADMIN Query. */
function sqlOf(input: EInput, attr: string, querySqlById: Record<number, string>): string {
  return input.querySql[attr] ?? querySqlById[Number(getAttr(input, attr)[0])] ?? "";
}

/** Runs a query through the ADMIN query test with the sample and the preview's values. */
function runQuery(
  sample: Sample,
  purpose: QueryPurpose,
  sqlText: string,
  item: string | null,
  values: FormValues,
) {
  return apiFetch<QueryTestResult>("/admin/queries/test", {
    method: "POST",
    body: {
      purpose,
      sqlText,
      sampleProjectId: sample.projectId,
      ...(sample.revisionId != null && { sampleRevisionId: sample.revisionId }),
      // EVT0, EVT1 or a typed name the Project does not have yet: :revision by name
      ...(sample.revisionId == null &&
        sample.revisionName != null && { sampleRevisionName: sample.revisionName }),
      binds: {
        ...(item != null && { item_name: item }),
        ...Object.fromEntries(
          Object.entries({ ...values.common, ...values.item }).map(([k, v]) => [`in_${k}`, v]),
        ),
      },
    },
  });
}

function pairs(r: QueryTestResult): RuntimeOption[] {
  const v = r.columns.indexOf("VALUE");
  const l = r.columns.indexOf("LABEL");
  return r.rows
    .filter((row) => row[v] != null)
    .map((row) => ({ value: String(row[v]), label: String(row[l] ?? row[v]) }));
}

function previewRuntime(
  state: EditorState,
  sample: Sample,
  querySqlById: Record<number, string>,
  subcatTypes: SubcatType[],
): Runtime {
  const inputs = new Map<string, EInput>(
    state.flatMap((s) => s.inputs.map((i) => [i.inputKey, i])),
  );
  const sqlOfKey = (key: string, attr: string) => sqlOf(inputs.get(key)!, attr, querySqlById);
  const run = (purpose: QueryPurpose, sqlText: string, item: string | null, values: FormValues) =>
    runQuery(sample, purpose, sqlText, item, values);
  return {
    options: async (key, item, values) => {
      const input = inputs.get(key)!;
      if (getAttr(input, "option_source")[0] === "API") return runOptionApi(input, sample, values);
      const r = await run("OPTION", sqlOfKey(key, "option_query_id"), item, values);
      return { options: pairs(r), truncated: r.truncated };
    },
    action: async (key, item, values) => {
      if (getAttr(inputs.get(key)!, "action_type")[0] !== "SQL") {
        return SKIPPED; // plugins run only on the PM screen
      }
      const r = await run("ACTION", sqlOfKey(key, "action_query_id"), item, values);
      const row = r.rows[0];
      if (!row) return { status: "FAIL", message: "확인 결과가 없습니다" };
      const status = String(row[r.columns.indexOf("STATUS")] ?? "").toUpperCase();
      return { status, message: String(row[r.columns.indexOf("MESSAGE")] ?? "") };
    },
    candidates: async (sectionKey, values) => {
      const type = state.find((s) => s.sectionKey === sectionKey)?.subcatType;
      const queryId = subcatTypes.find((t) => t.typeCode === type)?.listQueryId;
      const r = await run("SUBCAT_LIST", querySqlById[queryId ?? -1] ?? "", null, values);
      return { candidates: pairs(r), truncated: r.truncated };
    },
  };
}
