import type { Reason } from "../api/types";

/** D-N before the Milestone, D+N once it has passed (screens.md → 공통 표시 규칙). */
export const dueText = (daysLeft: number) => (daysLeft >= 0 ? `D-${daysLeft}` : `D+${-daysLeft}`);

/** A due alarm as a sentence for S3·S4 (spec.md → 추천 사유 문구), with the Revision if given. */
export function alarmText(r: Reason, revisionName?: string): string {
  const left = r.daysLeft ?? 0;
  const when = left === 0 ? "오늘" : left > 0 ? `${left}일 남음` : `${-left}일 지남`;
  const date = r.milestoneDate ? `(${r.milestoneDate.slice(2)})` : "";
  const where = revisionName ? `${revisionName} ` : "";
  return `${where}${r.milestone}${date}까지 추가 필요 · ${when}`;
}

/** Why a System is recommended, short (S1 칩); S3·S4 write alarms with `alarmText`. */
export function reasonText(r: Reason): string {
  if (r.kind === "DEFAULT_SYSTEM") return "기본 System";
  if (r.kind === "ALARM_DUE") return `알람 ${r.milestone} ${dueText(r.daysLeft ?? 0)}`;
  if (r.kind === "PREDECESSOR_OF_REGISTERED") return `${r.successors.join(", ")}의 선행 시스템`;
  return `${(r.predecessors ?? []).join(", ")}(선행시스템) 등록됨`;
}
