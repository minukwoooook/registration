// Fields shared by the new System dialog (S7) and the basic info tab (S8), screens.md → S7.
import { InfoCircleOutlined } from "@ant-design/icons";
import { Radio, Tag, Tooltip } from "antd";
import type { Scope } from "../../api/types";
import { C } from "../../app/theme";

/** "System Code" with the owner-view note in a tooltip. */
export function CodeLabel({ code }: { code: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      System Code
      <Tooltip
        title={`담당자가 View에서 SYSTEM_CODE = '${code || "<code>"}'로 이 System의 등록을 조회할 때 쓰는 이름입니다. 만든 뒤에는 바꿀 수 없습니다.`}
      >
        <InfoCircleOutlined aria-label="System Code 안내" style={{ color: C.muted }} />
      </Tooltip>
    </span>
  );
}

const SCOPES: { value: Scope; title: string; desc: string }[] = [
  { value: "P", title: "Project마다 한 번", desc: "Project 전체에서 같은 정보를 사용합니다." },
  { value: "PR", title: "Revision마다 각각", desc: "예: EVT0와 EVT1에서 따로 정보를 받습니다." },
];

/** The two Scope cards. */
export function ScopeCards({
  value,
  onChange,
}: {
  value: Scope | null;
  onChange: (s: Scope) => void;
}) {
  return (
    <Radio.Group
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{ display: "flex", gap: 8, flexWrap: "wrap", width: "100%" }}
    >
      {SCOPES.map((s) => (
        <Radio
          key={s.value}
          value={s.value}
          style={{
            flex: "1 1 200px",
            marginInlineEnd: 0,
            padding: "10px 12px",
            borderRadius: 8,
            border: `1px solid ${value === s.value ? C.primary : C.line}`,
            background: value === s.value ? C.primarySoft : "#fff",
          }}
        >
          <span style={{ fontWeight: 600 }}>{s.title}</span>
          <Tag variant="filled" style={{ marginInlineStart: 6 }}>
            {s.value}
          </Tag>
          <span style={{ display: "block", fontSize: 12, color: C.muted }}>{s.desc}</span>
        </Radio>
      ))}
    </Radio.Group>
  );
}
