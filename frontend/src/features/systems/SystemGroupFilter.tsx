import { Select } from "antd";
import { UNCLASSIFIED } from "./systemGroup";

type Props = { groups: string[]; value: string; onChange: (value: string) => void };

// System Group filter (S1, S4, S6, S7): "" = all groups, UNCLASSIFIED = Systems without one.
export function SystemGroupFilter({ groups, value, onChange }: Props) {
  return (
    <Select
      aria-label="System Group 필터"
      value={value}
      onChange={(v: string) => onChange(v)}
      style={{ width: 160 }}
      options={[
        { value: "", label: "전체 그룹" },
        ...groups.map((g) => ({ value: g, label: g })),
        { value: UNCLASSIFIED, label: "미분류" },
      ]}
    />
  );
}
