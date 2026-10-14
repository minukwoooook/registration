import type { FormSection, LinkIssue } from "../api/types";

/** Per predecessor System: the required Link cells its Registration leaves without a value
 * (spec.md → 선행 배지의 "값 필요"). Unregistered predecessors already show 추가 전. */
export function waitingValues(
  sections: FormSection[],
  issues: LinkIssue[],
): Record<number, number> {
  const required = new Set(
    sections.flatMap((s) => s.inputs.filter((i) => i.required).map((i) => i.inputKey)),
  );
  const out: Record<number, number> = {};
  for (const i of issues)
    if (required.has(i.inputKey) && i.predecessorRegistrationId != null)
      out[i.predecessorSystemId] = (out[i.predecessorSystemId] ?? 0) + 1;
  return out;
}
