import type { OverviewRow, OverviewSystemRow, Reason } from "../../api/types";
import { alarmText } from "../../components/recommendText";

/** One 남은 일 card (spec.md → Project System 현황 페이지): an INCOMPLETE Registration (→ S5) or
 *  a 추가 필요 cell (→ S4). `title` is the System (Project view) or the Project (System view). */
export type WorkTask = {
  key: string;
  kind: "INCOMPLETE" | "ADD_NEEDED";
  title: string;
  revisionName: string | null;
  to: string;
  reason: string;
  daysLeft: number | null;
};

const when = (left: number) =>
  left === 0 ? "오늘" : left > 0 ? `${left}일 남음` : `${-left}일 지남`;

/** The second line of a card (spec.md → 추천 사유 문구, S1 남은 일 카드). */
export function taskReason(t: {
  kind: string;
  missingCount?: number | null;
  daysLeft?: number | null;
  recommend?: Reason[] | null;
}): string {
  if (t.kind === "INCOMPLETE") {
    const n = t.missingCount ?? 0;
    const head = n > 0 ? `필수 ${n}개 입력 필요` : "입력 필요";
    return t.daysLeft != null ? `${head} · ${when(t.daysLeft)}` : head;
  }
  const reasons = t.recommend ?? [];
  const alarm = reasons.find((r) => r.kind === "ALARM_DUE");
  const successors = reasons
    .filter((r) => r.kind === "PREDECESSOR_OF_REGISTERED")
    .flatMap((r) => r.successors);
  const pred = successors.length ? `${successors.join(", ")}의 선행 시스템` : "";
  if (alarm) return pred ? `${alarmText(alarm)} · ${pred}` : alarmText(alarm);
  return pred || "추가 필요";
}

const addPath = (projectId: number, systemId: number, revisionId: number | null) =>
  `/projects/${projectId}/systems/new?${revisionId != null ? `revision=${revisionId}&` : ""}system=${systemId}`;

/** The 남은 일 of a Project row, in the server's order. */
export function projectTasks(row: OverviewRow): WorkTask[] {
  return row.tasks.map((t) => ({
    key: `${t.kind}-${t.systemId}-${t.revisionId ?? 0}`,
    kind: t.kind as WorkTask["kind"],
    title: t.systemName,
    revisionName: t.revisionName,
    to:
      t.registrationId != null
        ? `/registrations/${t.registrationId}`
        : addPath(row.projectId, t.systemId, t.revisionId),
    reason: taskReason(t),
    daysLeft: t.daysLeft ?? null,
  }));
}

/** The 남은 일 of a System row, from its chips: INCOMPLETE ones and the unregistered (추가 필요)
 *  ones, by days left, then the rest by Project and Revision (as the server orders a row). */
export function systemTasks(row: OverviewSystemRow): WorkTask[] {
  const tasks = row.chips
    .filter((c) => c.registrationId == null || c.status === "INCOMPLETE")
    .map((c): WorkTask => {
      const kind = c.registrationId == null ? "ADD_NEEDED" : "INCOMPLETE";
      return {
        key: `${c.projectId}-${c.revisionId ?? 0}`,
        kind,
        title: c.displayName,
        revisionName: c.revisionName,
        to:
          c.registrationId != null
            ? `/registrations/${c.registrationId}`
            : addPath(c.projectId, row.systemId, c.revisionId),
        reason: taskReason({ ...c, kind }),
        daysLeft: c.daysLeft ?? null,
      };
    });
  return tasks.sort(
    (a, b) =>
      Number(a.daysLeft == null) - Number(b.daysLeft == null) ||
      (a.daysLeft ?? 0) - (b.daysLeft ?? 0) ||
      a.title.localeCompare(b.title) ||
      (a.revisionName ?? "").localeCompare(b.revisionName ?? ""),
  );
}
