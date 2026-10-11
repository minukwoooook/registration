import { useQuery } from "@tanstack/react-query";
import { Fragment } from "react";
import {
  Button,
  Empty,
  Form,
  Input,
  InputNumber,
  Segmented,
  Select,
  Space,
  Switch,
  Typography,
} from "antd";
import { Link } from "react-router";
import { apiFetch } from "../../api/client";
import type { ActionPlugin, InputType, InputTypeAttrDef, SubcatType } from "../../api/types";
import { C } from "../../app/theme";
import { QueryEditor } from "../../components/QueryEditor";
import {
  PARAM_PREFIX,
  QUERY_ATTR_PURPOSE,
  canLink,
  getAttr,
  hasStaticOptions,
  setAttr,
  visibleAttrs,
  type EInput,
  type ESection,
  type LinkEnd,
} from "./definitionModel";
import { KeyHelp } from "./KeyHelp";

type CodeList = Record<string, { code: string; name: string }[]>;

/** Help under an attribute field, by attribute key (screens.md → S8 속성 패널). */
const ATTR_HELP: Record<string, string> = {
  default_source:
    "Registration이 만들어질 때 이 칸에 미리 채울 값입니다. 고정 값은 직접 적은 값, 쿼리는 ADMIN Query 결과의 VALUE 컬럼입니다. PM이 바꿀 수 있고, 기본값으로 채워진 칸도 입력 완료로 인정됩니다.",
};

/** A predecessor System and the Inputs of its latest published version (link sources). */
export type LinkSource = {
  systemCode: string;
  systemName: string;
  /** False: the predecessor has no published version yet, so nothing to link to. */
  published: boolean;
  inputs: (LinkEnd & { inputKey: string; label: string; required: boolean })[];
};

type Props = {
  section?: ESection;
  input?: EInput;
  /** Sub Category of the selected Input's Section (null: common). */
  inputSubcat?: string | null;
  /** Given: the 선행 연결 field is shown (spec.md → 선행 Input 연결). */
  linkSources?: LinkSource[];
  /** Successor Inputs that link to the selected Input ("Perf.dvfs_spec (LINK)"). */
  referencedBy?: string[];
  attrDefs: InputTypeAttrDef[];
  codes: CodeList;
  subcatTypes: SubcatType[];
  /** SQL of saved ADMIN Queries, by id. */
  querySqlById: Record<number, string>;
  /** edit: Draft · display: published version, only label/description/name · readonly */
  mode: "edit" | "display" | "readonly";
  onSectionChange: (patch: Partial<ESection>) => void;
  onInputChange: (next: EInput) => void;
};

// Right pane of the S8 editor: properties of the selected Section or Input. The attribute
// fields come from INPUT_TYPE_ATTR_DEF, so a new attribute needs no screen change.
export function PropertyPanel(props: Props) {
  if (props.section) return <SectionPanel {...props} section={props.section} />;
  if (props.input) return <InputPanel {...props} input={props.input} />;
  return <Empty description="왼쪽에서 Section이나 Input을 고르세요" />;
}

function SectionPanel({
  section,
  subcatTypes,
  mode,
  onSectionChange,
}: Props & { section: ESection }) {
  const edit = mode === "edit";
  // Common and listed Sections get their key from the type; only User Defined names its own.
  const userDefined = subcatTypes.some((t) => t.typeCode === section.subcatType && t.userDefined);
  return (
    <Form layout="vertical">
      <Form.Item
        label="Section Key"
        htmlFor="sec-key"
        extra={<KeyHelp kind="section" value={section.sectionKey} />}
      >
        <Input
          id="sec-key"
          value={section.sectionKey}
          disabled={!edit || !section.isNew || !userDefined}
          onChange={(e) => onSectionChange({ sectionKey: e.target.value })}
        />
      </Form.Item>
      <Form.Item label="이름" htmlFor="sec-name">
        <Input
          id="sec-name"
          value={section.name}
          disabled={mode === "readonly"}
          onChange={(e) => onSectionChange({ name: e.target.value })}
        />
      </Form.Item>
      <Form.Item label="Sub Category" htmlFor="sec-subcat">
        {/* Chosen when the Item group is added, then fixed (ADR-0020). */}
        <Select
          id="sec-subcat"
          value={section.subcatType ?? ""}
          disabled
          options={[
            { value: "", label: "공통 Section (Sub Category 없음)" },
            ...subcatTypes.map((t) => ({ value: t.typeCode, label: t.typeName })),
          ]}
        />
      </Form.Item>
      {section.subcatType && (
        <Form.Item label="최소 Item 수" htmlFor="sec-min">
          <InputNumber
            id="sec-min"
            min={0}
            value={section.minItems}
            disabled={!edit}
            onChange={(v) => onSectionChange({ minItems: v ?? 0 })}
          />
        </Form.Item>
      )}
    </Form>
  );
}

function InputPanel(props: Props & { input: EInput }) {
  const { input, mode, codes, onInputChange: change } = props;
  const edit = mode === "edit";
  return (
    <Form layout="vertical">
      {props.referencedBy && props.referencedBy.length > 0 && (
        <Typography.Paragraph style={{ color: C.incText, fontSize: 12 }}>
          {`후행이 참조합니다: ${props.referencedBy.join(", ")}`}
        </Typography.Paragraph>
      )}
      <Form.Item
        label="Input Key"
        htmlFor="in-key"
        extra={<KeyHelp kind="input" value={input.inputKey} />}
      >
        <Input
          id="in-key"
          value={input.inputKey}
          disabled={!edit || !input.isNew}
          onChange={(e) => change({ ...input, inputKey: e.target.value })}
        />
      </Form.Item>
      <Form.Item label="타입" htmlFor="in-type">
        <Select
          id="in-type"
          value={input.type}
          disabled={!edit || !input.isNew}
          onChange={(type: InputType) => change({ ...input, type, attrs: [], options: [] })}
          options={(codes.INPUT_TYPE ?? []).map((c) => ({ value: c.code, label: c.name }))}
        />
      </Form.Item>
      <Form.Item label="라벨" htmlFor="in-label">
        <Input
          id="in-label"
          value={input.label}
          disabled={mode === "readonly"}
          onChange={(e) => change({ ...input, label: e.target.value })}
        />
      </Form.Item>
      <Form.Item label="설명" htmlFor="in-desc">
        <Input.TextArea
          id="in-desc"
          value={input.description ?? ""}
          disabled={mode === "readonly"}
          autoSize={{ minRows: 1, maxRows: 4 }}
          onChange={(e) => change({ ...input, description: e.target.value || null })}
        />
      </Form.Item>
      <Space style={{ marginBottom: 16 }}>
        <Switch
          aria-label="필수"
          checked={input.required}
          disabled={!edit}
          onChange={(required) => change({ ...input, required })}
        />
        필수
      </Space>
      {visibleAttrs(input, props.attrDefs).map((d) => (
        <Fragment key={d.attrKey}>
          <Form.Item label={d.label} htmlFor={`attr-${d.attrKey}`} extra={ATTR_HELP[d.attrKey]}>
            {d.attrKey === "action_key" ? (
              <PluginFields input={input} onInputChange={change} disabled={!edit} />
            ) : (
              <AttrField def={d} {...props} disabled={!edit} />
            )}
          </Form.Item>
          {/* Static options sit where the option query would, ahead of the default. */}
          {d.attrKey === "option_source" && hasStaticOptions(input) && (
            <OptionsEditor {...props} disabled={!edit} />
          )}
        </Fragment>
      ))}
      {props.linkSources && input.type !== "CHECKBOX" && (
        <LinkField
          input={input}
          subcat={props.inputSubcat ?? null}
          sources={props.linkSources}
          disabled={!edit}
          onInputChange={change}
        />
      )}
    </Form>
  );
}

/** 선행 연결: a compatible Input of a predecessor, then Link or Prefill. A change needs a new
 * version, so only the Draft edits it. */
function LinkField({
  input,
  subcat,
  sources,
  disabled,
  onInputChange: change,
}: {
  input: EInput;
  subcat: string | null;
  sources: LinkSource[];
  disabled: boolean;
  onInputChange: (next: EInput) => void;
}) {
  const multi = input.type === "BUTTON" && getAttr(input, "multi_yn")[0] === "Y";
  const options = sources.flatMap((s) =>
    s.inputs
      .filter((i) => canLink(i, { type: input.type, multi }, subcat))
      .map((i) => {
        const label = `${s.systemName} · ${i.label} (${i.inputKey})`;
        return { value: `${s.systemCode}.${i.inputKey}`, label, title: label, system: s };
      }),
  );
  const unpublished = sources.filter((s) => !s.published).map((s) => s.systemName);
  const current = input.reuse ? `${input.reuse.systemCode}.${input.reuse.inputKey}` : "";
  // A required Link to an Input the predecessor may leave empty (spec.md → 선행 Input 연결).
  const source = sources
    .find((s) => s.systemCode === input.reuse?.systemCode)
    ?.inputs.find((i) => i.inputKey === input.reuse?.inputKey);
  const optionalSource =
    input.required && input.reuse?.mode === "LINK" && source != null && !source.required;
  const pick = (value: string) => {
    const o = options.find((x) => x.value === value);
    change({
      ...input,
      reuse: o
        ? {
            mode: input.reuse?.mode ?? "LINK",
            systemCode: o.system.systemCode,
            systemName: o.system.systemName,
            inputKey: value.slice(o.system.systemCode.length + 1),
          }
        : undefined,
    });
  };
  return (
    <Form.Item
      label="선행 연결"
      htmlFor="link-source"
      extra="Link = 읽기 전용, 선행 값을 항상 따라감 · Prefill = 비어 있을 때 복사 후 수정 가능"
    >
      <Space orientation="vertical" style={{ width: "100%" }}>
        <Select
          id="link-source"
          aria-label="연결 원본"
          disabled={disabled}
          value={current}
          onChange={pick}
          notFoundContent="연결할 수 있는 선행 Input이 없습니다"
          options={[
            { value: "", label: "연결 안 함", title: "연결 안 함" },
            ...options.map(({ value, label, title }) => ({ value, label, title })),
          ]}
        />
        {sources.length === 0 && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <span>선행 System이 없습니다</span> · <Link to="?tab=deps">선후행 · 연결 탭으로 →</Link>
          </Typography.Text>
        )}
        {unpublished.length > 0 && (
          <Typography.Text type="warning" style={{ fontSize: 12 }}>
            {`발행된 버전이 없어 연결할 수 없는 선행: ${unpublished.join(", ")}`}
          </Typography.Text>
        )}
        {input.reuse && (
          <Segmented
            disabled={disabled}
            value={input.reuse.mode}
            onChange={(mode: "LINK" | "PREFILL") =>
              change({ ...input, reuse: { ...input.reuse!, mode } })
            }
            options={[
              { value: "LINK", label: "Link" },
              { value: "PREFILL", label: "Prefill" },
            ]}
          />
        )}
        {optionalSource && (
          <Typography.Text type="warning" style={{ fontSize: 12 }}>
            원본 칸이 선행에서 필수가 아니어서, 비어 있으면 이 등록이 &apos;입력 필요&apos;로
            남습니다
          </Typography.Text>
        )}
      </Space>
    </Form.Item>
  );
}

function AttrField({
  def,
  input,
  codes,
  querySqlById,
  onInputChange: change,
  disabled,
}: Props & { def: InputTypeAttrDef; input: EInput; disabled: boolean }) {
  const id = `attr-${def.attrKey}`;
  const values = getAttr(input, def.attrKey);
  const set = (v: string[]) => change(setAttr(input, def.attrKey, v));

  switch (def.valueKind) {
    case "CODE":
      return (
        <Select
          id={id}
          allowClear
          disabled={disabled}
          value={values[0]}
          onChange={(v?: string) => set(v ? [v] : [])}
          options={(codes[def.attrKey.toUpperCase()] ?? []).map((c) => ({
            value: c.code,
            label: c.name,
            title: c.name,
          }))}
        />
      );
    case "YN":
      return (
        <Switch
          id={id}
          aria-label={def.label}
          disabled={disabled}
          checked={values[0] === "Y"}
          onChange={(on) => set([on ? "Y" : "N"])}
        />
      );
    case "NUMBER":
      return (
        <InputNumber
          id={id}
          disabled={disabled}
          value={values[0] ? Number(values[0]) : null}
          onChange={(v) => set(v == null ? [] : [String(v)])}
        />
      );
    case "QUERY_REF": {
      const saved = querySqlById[Number(values[0])] ?? "";
      return (
        <QueryEditor
          purpose={QUERY_ATTR_PURPOSE[def.attrKey] ?? "OPTION"}
          readOnly={disabled}
          value={input.querySql[def.attrKey] ?? saved}
          onChange={(sql) =>
            change({ ...input, querySql: { ...input.querySql, [def.attrKey]: sql } })
          }
        />
      );
    }
    default:
      return def.multi ? (
        <Select id={id} mode="tags" disabled={disabled} value={values} onChange={set} />
      ) : (
        <Input
          id={id}
          disabled={disabled}
          value={values[0] ?? ""}
          onChange={(e) => set(e.target.value ? [e.target.value] : [])}
        />
      );
  }
}

/** A plugin Action: the registered plugin, then a field per param it declares
 * (`action_param.<name>`, spec.md → 플러그인 Action). */
function PluginFields({
  input,
  onInputChange: change,
  disabled,
}: {
  input: EInput;
  onInputChange: (next: EInput) => void;
  disabled: boolean;
}) {
  const plugins = useQuery({
    queryKey: ["action-plugins"],
    queryFn: () => apiFetch<ActionPlugin[]>("/admin/action-plugins"),
  });
  const key = getAttr(input, "action_key")[0];
  const plugin = plugins.data?.find((p) => p.key === key);
  const choose = (next?: string) => {
    // Params belong to the plugin: switching plugins drops the old ones.
    const kept = { ...input, attrs: input.attrs.filter((a) => !a.key.startsWith(PARAM_PREFIX)) };
    change(setAttr(kept, "action_key", next ? [next] : []));
  };
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Select
        id="attr-action_key"
        allowClear
        disabled={disabled}
        loading={plugins.isLoading}
        value={key}
        placeholder="등록된 플러그인"
        onChange={choose}
        options={(plugins.data ?? []).map((p) => ({
          value: p.key,
          label: p.label,
          title: p.label,
        }))}
      />
      {plugin && plugin.params.length > 0 && (
        <>
          {plugin.params.map((p) => {
            const attrKey = PARAM_PREFIX + p.name;
            return (
              <Form.Item
                key={p.name}
                label={`${p.label}${p.required ? " *" : ""}`}
                htmlFor={`param-${p.name}`}
                style={{ marginBottom: 8 }}
              >
                <Input
                  id={`param-${p.name}`}
                  disabled={disabled}
                  value={getAttr(input, attrKey)[0] ?? ""}
                  onChange={(e) =>
                    change(setAttr(input, attrKey, e.target.value ? [e.target.value] : []))
                  }
                />
              </Form.Item>
            );
          })}
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {"{{in.<key>}}로 다른 Input의 값을 넣을 수 있습니다"}
          </Typography.Text>
        </>
      )}
    </Space>
  );
}

function OptionsEditor({
  input,
  onInputChange: change,
  disabled,
}: Props & { input: EInput; disabled: boolean }) {
  const setOption = (i: number, patch: Partial<{ value: string; label: string }>) =>
    change({
      ...input,
      options: input.options.map((o, j) => (j === i ? { ...o, ...patch } : o)),
    });
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Typography.Text strong>정적 옵션</Typography.Text>
      {input.options.map((o, i) => (
        <Space key={i}>
          <Input
            aria-label="옵션 값"
            placeholder="값"
            value={o.value}
            disabled={disabled}
            onChange={(e) => setOption(i, { value: e.target.value })}
          />
          <Input
            aria-label="옵션 이름"
            placeholder="표시 이름"
            value={o.label}
            disabled={disabled}
            onChange={(e) => setOption(i, { label: e.target.value })}
          />
          <Button
            disabled={disabled}
            onClick={() => change({ ...input, options: input.options.filter((_, j) => j !== i) })}
          >
            빼기
          </Button>
        </Space>
      ))}
      <Button
        disabled={disabled}
        onClick={() => change({ ...input, options: [...input.options, { value: "", label: "" }] })}
      >
        옵션 추가
      </Button>
    </Space>
  );
}
