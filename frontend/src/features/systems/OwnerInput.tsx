import { Select } from "antd";

type Props = {
  id: string;
  value: string[];
  /** Owners already saved, to show their HR name next to the ID. */
  known?: { userId: string; name: string }[];
  onChange: (ids: string[]) => void;
};

/** Knox IDs as typed (ADR-0024): trimmed, blanks and duplicates dropped, order kept. */
function cleanOwnerIds(ids: string[]): string[] {
  return [...new Set(ids.map((i) => i.trim()).filter(Boolean))];
}

// 담당자(Knox ID): typed IDs, saved as they are; no user search (S7 새 System, S8 기본 정보).
export function OwnerInput({ id, value, known = [], onChange }: Props) {
  const options = known
    .filter((o) => o.name !== o.userId)
    .map((o) => ({ value: o.userId, label: `${o.name} (${o.userId})` }));
  return (
    <Select
      id={id}
      mode="tags"
      value={value}
      options={options}
      open={false}
      suffixIcon={null}
      tokenSeparators={[",", " "]}
      placeholder="Knox ID 입력 후 Enter · 여러 명 가능"
      onChange={(ids: string[]) => onChange(cleanOwnerIds(ids))}
    />
  );
}
