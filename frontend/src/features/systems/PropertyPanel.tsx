import { Button, Empty, Form, Input, InputNumber, Select, Space, Switch, Typography } from "antd";
import type { InputType, InputTypeAttrDef, SubcatType } from "../../api/types";
import { QueryEditor } from "../../components/QueryEditor";
import {
  QUERY_ATTR_PURPOSE,
  getAttr,
  hasStaticOptions,
  setAttr,
  visibleAttrs,
  type EInput,
  type ESection,
} from "./definitionModel";
import { KeyHelp } from "./KeyHelp";

type CodeList = Record<string, { code: string; name: string }[]>;

type Props = {
  section?: ESection;
  input?: EInput;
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
        <Form.Item key={d.attrKey} label={d.label} htmlFor={`attr-${d.attrKey}`}>
          <AttrField def={d} {...props} disabled={!edit} />
        </Form.Item>
      ))}
      {hasStaticOptions(input) && <OptionsEditor {...props} disabled={!edit} />}
    </Form>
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
