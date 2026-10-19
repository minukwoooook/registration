import type { QueryPurpose, Scope } from "../api/types";

// Example Input queries S8 writes when a query source is chosen; publishing refuses them while a
// placeholder is left (spec.md → 저장과 동시 편집, the server's TEMPLATE_PLACEHOLDERS).
export const INPUT_QUERY_PLACEHOLDERS = [
  "<CODE_COLUMN>",
  "<NAME_COLUMN>",
  "<VALUE_COLUMN>",
  "<CONDITION>",
  "<MESSAGE_COLUMN>",
  "<YOUR_TABLE>",
];

const SELECT: Partial<Record<QueryPurpose, string>> = {
  OPTION: "SELECT <CODE_COLUMN> AS VALUE, <NAME_COLUMN> AS LABEL",
  DEFAULT: "SELECT <VALUE_COLUMN> AS VALUE",
  ACTION:
    "SELECT CASE WHEN <CONDITION> THEN 'OK' ELSE 'FAIL' END AS STATUS, <MESSAGE_COLUMN> AS MESSAGE",
};

export function inputQueryExample(purpose: QueryPurpose, scope: Scope): string {
  return (
    `${SELECT[purpose]}\nFROM <YOUR_TABLE>\nWHERE PROJECT = :project_code` +
    (scope === "PR" ? " AND REVISION = :revision" : "")
  );
}
