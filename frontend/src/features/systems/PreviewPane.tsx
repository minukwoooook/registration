import { Card, Space, Typography } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type {
  Form,
  FormValues,
  QueryPurpose,
  QueryTestResult,
  RuntimeOption,
  SubcatType,
} from "../../api/types";
import { InputRenderer } from "../../components/InputRenderer";
import { SampleProjectPicker, type Sample } from "../../components/SampleProjectPicker";
import { InputForm, NO_INPUTS } from "../registrations/InputForm";
import type { Runtime } from "../registrations/runtime";
import { GroupMove, ZoneBox } from "../registrations/ZoneBox";
import { zonesOf } from "../registrations/zones";
import {
  getAttr,
  moveGroup,
  type EInput,
  type ESection,
  type EditorState,
} from "./definitionModel";

type Props = {
  state: EditorState;
  /** SQL of saved ADMIN Queries, by id (unsaved edits are on each input's querySql). */
  querySqlById: Record<number, string>;
  subcatTypes: SubcatType[];
  /** A Draft: the Input Group heads get ↑↓, which edit the state. Omitted: no buttons. */
  onEdit?: (next: EditorState) => void;
};

// S8 PM 화면 미리보기 (screens.md). Without a sample Project it shows static options and
// defaults only. With one, it is the PM's input form whose queries run through the ADMIN query
// test (POST /admin/queries/test), with the values typed here bound as :in_* and :item_name.
// Nothing is saved.
export function PreviewPane({ state, querySqlById, subcatTypes, onEdit }: Props) {
  const [sample, setSample] = useState<Sample>({ projectId: null, revisionId: null });
  // Like the PM screen, a Section without Inputs is not shown.
  const shown = state.filter((s) => s.inputs.length > 0);
  // An empty Input Group is not shown, so a move passes it on to the next one shown.
  const moveGroupShown = (name: string, dir: -1 | 1) => {
    const common = state.find((s) => !s.subcatType);
    const groups = common?.groups ?? [];
    const filled = new Set(common?.inputs.map((i) => i.inputGroup));
    let next = state;
    let at = groups.indexOf(name);
    do {
      next = moveGroup(next, name, dir);
      at += dir;
    } while (at >= 0 && at < groups.length && !filled.has(groups[at]));
    onEdit!(next);
  };
  const onMoveGroup = onEdit && moveGroupShown;
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <SampleProjectPicker value={sample} onChange={setSample} />
      {sample.projectId == null && (
        <Typography.Text type="secondary">
          샘플 Project를 고르면 쿼리 옵션과 Block 목록을 실행해 봅니다
        </Typography.Text>
      )}
      {shown.length === 0 ? (
        <Typography.Text type="secondary">{NO_INPUTS}</Typography.Text>
      ) : sample.projectId == null ? (
        <StaticPreview state={shown} onMoveGroup={onMoveGroup} />
      ) : (
        <InputForm
          key={`${sample.projectId}-${sample.revisionId}`}
          form={toForm(shown)}
          subcatTypes={subcatTypes}
          runtime={previewRuntime(shown, sample, querySqlById, subcatTypes)}
          preview
          saving={false}
          onSave={() => {}}
          onMoveGroup={onMoveGroup}
        />
      )}
    </Space>
  );
}

function StaticPreview({
  state,
  onMoveGroup,
}: {
  state: EditorState;
  onMoveGroup?: (name: string, dir: -1 | 1) => void;
}) {
  const zones = zonesOf<EInput, ESection>(state, { keepEmpty: false });
  const inputs = (list: EInput[]) => (
    <Space orientation="vertical" style={{ width: "100%" }}>
      {list.map((i) => (
        <InputRenderer key={i.uid} input={i} />
      ))}
    </Space>
  );
  if (zones)
    return (
      <Space orientation="vertical" style={{ width: "100%" }}>
        {zones.map((z) => (
          <ZoneBox
            key={z.kind === "item" ? z.section.uid : `g:${z.name}`}
            name={z.name}
            description={z.kind === "item" ? "Item 예시" : undefined}
            extra={
              onMoveGroup &&
              z.kind === "group" && <GroupMove name={z.name} zones={zones} onMove={onMoveGroup} />
            }
          >
            {inputs(z.inputs)}
          </ZoneBox>
        ))}
      </Space>
    );
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      {state.map((s) => (
        <Card
          key={s.uid}
          size="small"
          type="inner"
          title={s.subcatType ? `${s.name} · Item 예시` : s.name}
        >
          <Space orientation="vertical" style={{ width: "100%" }}>
            {s.inputs.map((i) => (
              <InputRenderer key={i.uid} input={i} />
            ))}
          </Space>
        </Card>
      ))}
    </Space>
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
        return { status: "OK", message: "" }; // plugins run only on the PM screen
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
