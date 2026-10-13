import type { Reason } from "../api/types";

/** D-N before the Milestone, D+N once it has passed (screens.md → 공통 표시 규칙). */
export const dueText = (daysLeft: number) => (daysLeft >= 0 ? `D-${daysLeft}` : `D+${-daysLeft}`);

/** Why a System is recommended, in the mockups' words (S3 칩, S4 카드). */
export function reasonText(r: Reason): string {
  if (r.kind === "DEFAULT_SYSTEM") return "기본 System";
  if (r.kind === "ALARM_DUE") return `알람 ${r.milestone} ${dueText(r.daysLeft ?? 0)}`;
  return `${(r.predecessors ?? []).join(", ")}(선행시스템) 등록됨`;
}
