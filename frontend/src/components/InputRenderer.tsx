import { Button, Checkbox, Input, Select, Space, Tag, Typography } from "antd";
import { useId } from "react";
import type { InputDef } from "../api/types";

const attr = (input: InputDef, key: string) => input.attrs.find((a) => a.key === key)?.values ?? [];

type Props = { input: InputDef };

// Renders one Input the way the PM will see it. In P2 this is a read-only preview for the
// S8 editor: static options and static defaults are shown, queries are not run.
// P4 reuses it for the real input form.
export function InputRenderer({ input }: Props) {
  const id = useId();
  const defaults =
    attr(input, "default_source")[0] === "STATIC" ? attr(input, "default_value") : [];
  const fromQuery = attr(input, "option_source")[0] === "QUERY";

  return (
    <Space orientation="vertical" size={4} style={{ width: "100%" }}>
      <Space size={6}>
        {input.type !== "CHECKBOX" && (
          <label htmlFor={id}>
            {input.label}
            {input.required && (
              <Typography.Text type="danger" style={{ marginLeft: 4 }}>
                *
              </Typography.Text>
            )}
          </label>
        )}
        {defaults.length > 0 && <Tag color="purple">기본값</Tag>}
      </Space>
      {input.type === "TEXT" && <Input id={id} value={defaults[0] ?? ""} readOnly />}
      {input.type === "DROPDOWN" && (
        <Select
          id={id}
          style={{ width: "100%" }}
          value={defaults[0]}
          placeholder={fromQuery ? "쿼리 결과에서 고릅니다 (미리보기에서는 실행하지 않음)" : "선택"}
          options={input.options.map((o) => ({ value: o.value, label: o.label }))}
        />
      )}
      {input.type === "BUTTON" && (
        <Space wrap>
          <Button>목록에서 선택</Button>
          {attr(input, "multi_yn")[0] === "Y" && (
            <Typography.Text type="secondary">(여러 개 선택)</Typography.Text>
          )}
          {fromQuery && (
            <Typography.Text type="secondary">
              쿼리 결과에서 고릅니다 (미리보기에서는 실행하지 않음)
            </Typography.Text>
          )}
          {defaults.map((v) => (
            <Tag key={v}>{input.options.find((o) => o.value === v)?.label ?? v}</Tag>
          ))}
        </Space>
      )}
      {input.type === "CHECKBOX" && (
        <Space>
          <Checkbox checked={defaults[0] === "Y"}>
            {input.label}
            {input.required && " *"}
          </Checkbox>
          {attr(input, "action_type").length > 0 && (
            <Typography.Text type="secondary">체크하면 확인을 실행합니다</Typography.Text>
          )}
        </Space>
      )}
      {input.description && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {input.description}
        </Typography.Text>
      )}
    </Space>
  );
}
