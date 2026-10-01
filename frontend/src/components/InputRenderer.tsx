import { Button, Checkbox, Input, Select, Space, Tag, Typography } from "antd";
import { useId, useState } from "react";
import type { InputDef } from "../api/types";
import { C } from "../app/theme";
import { SourceBadge } from "./SourceBadge";

const attr = (input: InputDef, key: string) => input.attrs.find((a) => a.key === key)?.values ?? [];

type Props = {
  input: InputDef;
  /** Current values of the cell. Omitted: S8 preview (static defaults shown). */
  values?: string[];
  /** Given: the field is editable (S4/S5 input form). */
  onChange?: (values: string[]) => void;
  /** VALUE_SOURCE of the saved cell (DEFAULT shows the 기본값 badge). */
  source?: string | null;
  missing?: boolean;
};

// One Input as the PM sees it. In the S8 preview it shows static options and defaults and runs
// no query; static option lists can be opened and tried there, without saving anything
// (screens.md → PM 화면 미리보기). In the input form it edits the cell. Query options
// (Dropdown/Button) arrive in P5.
export function InputRenderer(props: Props) {
  const [tried, setTried] = useState<string[]>();
  const { input } = props;
  const tryable =
    props.onChange === undefined &&
    (input.type === "DROPDOWN" || input.type === "BUTTON") &&
    attr(input, "option_source")[0] === "STATIC";
  if (!tryable) return <Field {...props} />;
  const staticDefaults =
    attr(input, "default_source")[0] === "STATIC" ? attr(input, "default_value") : [];
  return (
    <Field
      {...props}
      values={tried ?? staticDefaults}
      source={tried === undefined && staticDefaults.length > 0 ? "DEFAULT" : null}
      onChange={setTried}
    />
  );
}

function Field({ input, values, onChange, source, missing }: Props) {
  const id = useId();
  const editing = onChange !== undefined;
  const staticDefaults =
    attr(input, "default_source")[0] === "STATIC" ? attr(input, "default_value") : [];
  const shown = values ?? staticDefaults;
  const isDefault = editing ? source === "DEFAULT" : staticDefaults.length > 0;
  const fromQuery = attr(input, "option_source")[0] === "QUERY";
  const multi = attr(input, "multi_yn")[0] === "Y";
  const options = input.options.map((o) => ({ value: o.value, label: o.label, title: o.label }));
  const set = (v: string[]) => onChange?.(v);

  const status = missing ? ("warning" as const) : undefined;
  const label = (
    <Space size={6}>
      {input.type !== "CHECKBOX" && (
        <label htmlFor={id} className="reg-label">
          {input.label}
          {input.required && <span style={{ color: C.required, marginLeft: 4 }}>*</span>}
        </label>
      )}
      {isDefault && <SourceBadge kind="default" />}
    </Space>
  );

  let control;
  if (input.type === "TEXT") {
    control = (
      <Input
        id={id}
        value={shown[0] ?? ""}
        readOnly={!editing}
        status={status}
        placeholder={missing ? "필수 입력" : undefined}
        onChange={(e) => set(e.target.value ? [e.target.value] : [])}
      />
    );
  } else if (input.type === "CHECKBOX") {
    control = (
      <Space>
        <Checkbox
          checked={shown[0] === "Y"}
          onChange={(e) => editing && set(e.target.checked ? ["Y"] : [])}
        >
          {input.label}
          {input.required && " *"}
        </Checkbox>
        {attr(input, "action_type").length > 0 && (
          <Typography.Text type="secondary">체크하면 확인을 실행합니다</Typography.Text>
        )}
      </Space>
    );
  } else if (fromQuery && editing) {
    control = (
      <Space wrap>
        {shown.map((v) => (
          <Tag key={v}>{v}</Tag>
        ))}
        <Typography.Text type="secondary">
          쿼리 목록은 다음 단계(P5)에서 고를 수 있습니다
        </Typography.Text>
      </Space>
    );
  } else if (input.type === "DROPDOWN" || editing) {
    const many = input.type === "BUTTON" && multi;
    control = (
      <Select
        id={id}
        style={{ width: "100%" }}
        mode={many ? "multiple" : undefined}
        allowClear={editing}
        open={editing ? undefined : false}
        status={status}
        value={many ? shown : shown[0]}
        placeholder={
          fromQuery
            ? "쿼리 결과에서 고릅니다 (미리보기에서는 실행하지 않음)"
            : missing
              ? "필수 입력"
              : "선택"
        }
        options={options}
        onChange={(v?: string | string[]) => set(v == null ? [] : Array.isArray(v) ? v : [v])}
      />
    );
  } else {
    // BUTTON preview in S8
    control = (
      <Space wrap>
        <Button>목록에서 선택</Button>
        {multi && <Typography.Text type="secondary">(여러 개 선택)</Typography.Text>}
        {fromQuery && (
          <Typography.Text type="secondary">
            쿼리 결과에서 고릅니다 (미리보기에서는 실행하지 않음)
          </Typography.Text>
        )}
        {shown.map((v) => (
          <Tag key={v}>{input.options.find((o) => o.value === v)?.label ?? v}</Tag>
        ))}
      </Space>
    );
  }

  return (
    <Space orientation="vertical" size={4} style={{ width: "100%" }}>
      {label}
      {control}
      {input.description && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {input.description}
        </Typography.Text>
      )}
    </Space>
  );
}
