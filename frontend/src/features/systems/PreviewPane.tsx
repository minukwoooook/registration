import { Space, Typography } from "antd";
import { useState } from "react";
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
import { InputForm, ItemSection, NO_INPUTS } from "../registrations/InputForm";
import type { Runtime } from "../registrations/runtime";
import { ZoneBox } from "../registrations/ZoneBox";
import { zonesOf } from "../registrations/zones";
import {
  getAttr,
  itemGuideOf,
  type EInput,
  type ESection,
  type EditorState,
} from "./definitionModel";

type Props = {
  state: EditorState;
  /** SQL of saved ADMIN Queries, by id (unsaved edits are on each input's querySql). */
  querySqlById: Record<number, string>;
  subcatTypes: SubcatType[];
  /** A P System has no sample Revision. */
  scope: Scope;
};

// S8 미리보기 (screens.md). Without a sample Project, Text, static options and Checkboxes can
// be tried; an Input that needs a query waits for a sample, with the reason. With one, it is
// the PM's input form whose queries run through the ADMIN query test (POST
// /admin/queries/test), with the values typed here bound as :in_* and :item_name. Plugin
// Actions never run here. Nothing is saved.
export function PreviewPane({ state, querySqlById, subcatTypes, scope }: Props) {
  const [sample, setSample] = useState<Sample>({ projectId: null, revisionId: null });
  // Like the PM screen, a Section without Inputs is not shown.
  const shown = state.filter((s) => s.inputs.length > 0);
  const waiting =
    scope === "PR"
      ? "샘플 Project와 Revision을 고르면 조회합니다"
      : "샘플 Project를 고르면 조회합니다";
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Space wrap>
        <SampleProjectPicker value={sample} onChange={setSample} withRevision={scope === "PR"} />
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          샘플을 바꾸면 시험 값이 초기화됩니다
        </Typography.Text>
      </Space>
      {shown.length === 0 ? (
        <Typography.Text type="secondary">{NO_INPUTS}</Typography.Text>
      ) : sample.projectId == null ? (
        <StaticPreview state={shown} subcatTypes={subcatTypes} waiting={waiting} />
      ) : (
        <InputForm
          key={`${sample.projectId}-${sample.revisionId}`}
          form={toForm(shown)}
          subcatTypes={subcatTypes}
          runtime={previewRuntime(shown, sample, querySqlById, subcatTypes)}
          preview
          saving={false}
          onSave={() => {}}
        />
      )}
    </Space>
  );
}

const SKIPPED = { status: NOT_CHECKED_IN_PREVIEW, message: "" };

/** An Input whose query (options, default or SQL Action) needs a sample Project to run. */
function needsSample(i: InputDef): boolean {
  return (
    getAttr(i, "option_source")[0] === "QUERY" ||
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
  // The same sheet as the PM's form (ui/style.md → 입력 폼 시트).
  return (
    <div className="reg-form-sheet">
      <div className="reg-zones">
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
        dependsOn: [],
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
  const sqlOf = (key: string, attr: string) => {
    const input = inputs.get(key)!;
    return input.querySql[attr] ?? querySqlById[Number(getAttr(input, attr)[0])] ?? "";
  };
  const run = (purpose: QueryPurpose, sqlText: string, item: string | null, values: FormValues) =>
    apiFetch<QueryTestResult>("/admin/queries/test", {
      method: "POST",
      body: {
        purpose,
        sqlText,
        sampleProjectId: sample.projectId,
        ...(sample.revisionId != null && { sampleRevisionId: sample.revisionId }),
        binds: {
          ...(item != null && { item_name: item }),
          ...Object.fromEntries(
            Object.entries({ ...values.common, ...values.item }).map(([k, v]) => [`in_${k}`, v]),
          ),
        },
      },
    });
  return {
    options: async (key, item, values) => {
      const r = await run("OPTION", sqlOf(key, "option_query_id"), item, values);
      return { options: pairs(r), truncated: r.truncated };
    },
    action: async (key, item, values) => {
      if (getAttr(inputs.get(key)!, "action_type")[0] !== "SQL") {
        return SKIPPED; // plugins run only on the PM screen
      }
      const r = await run("ACTION", sqlOf(key, "action_query_id"), item, values);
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
