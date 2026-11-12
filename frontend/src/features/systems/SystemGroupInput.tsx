import { AutoComplete, Typography } from "antd";
import { groupHint, groupMatches } from "./systemGroup";

type Props = {
  id: string;
  groups: string[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

// System Group: pick a group in use or type a new name (S7 새 System, S8 기본 정보).
export function SystemGroupInput({ id, groups, value, onChange, placeholder }: Props) {
  const hint = groupHint(groups, value);
  return (
    <>
      <AutoComplete
        id={id}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        options={groupMatches(groups, value).map((g) => ({ value: g, label: g }))}
        filterOption={false}
        maxLength={100}
        style={{ width: "100%" }}
      />
      {hint && (
        <Typography.Text
          type={hint.kind === "caseOnly" ? "warning" : "secondary"}
          style={{ display: "block", fontSize: 12, marginTop: 4 }}
        >
          {hint.kind === "caseOnly"
            ? `대소문자만 다른 기존 그룹 '${hint.existing}'이 있습니다`
            : "새 그룹으로 저장됩니다"}
        </Typography.Text>
      )}
    </>
  );
}
