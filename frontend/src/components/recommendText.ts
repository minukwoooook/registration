import type { Reason } from "../api/types";

/** D-N before the Milestone, D-day on it, D+N once it has passed (spec.md → 추천 사유 문구). */
export const dueText = (daysLeft: number) =>
  daysLeft === 0 ? "D-day" : daysLeft > 0 ? `D-${daysLeft}` : `D+${-daysLeft}`;

/** A due alarm as a sentence for S3·S4 (spec.md → 추천 사유 문구), with the Revision if given. */
export function alarmText(r: Reason, revisionName?: string): string {
  const date = r.milestoneDate ? ` (${r.milestoneDate.slice(2)})` : "";
  const where = revisionName ? `${revisionName}: ` : "";
  return `${where}Add by ${r.milestone}${date} · ${dueText(r.daysLeft ?? 0)}`;
}

/** Why a System is recommended, short (S1 칩); S3·S4 write alarms with `alarmText`. */
export function reasonText(r: Reason): string {
  if (r.kind === "DEFAULT_SYSTEM") return "Default System";
  if (r.kind === "ALARM_DUE") return `Reminder ${r.milestone} ${dueText(r.daysLeft ?? 0)}`;
  return `Required by ${r.successors.join(", ")}`;
}
