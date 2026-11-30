import type { Hub, Reason } from "../../api/types";
import { alarmText, reasonText } from "../../components/recommendText";
import { taskReason } from "../overview/overviewTasks";

/** What the hub tables need of a System row (spec.md → Project 허브). */
export type SystemRow = {
  systemId: number;
  name: string;
  group?: string | null;
  description?: string | null;
};

type Cell = { daysLeft?: number | null; recommend?: Reason[] | null };

const byName = (a: string, b: string) => a.localeCompare(b);

/** Group name order with 미분류 (null) last, then System name. */
export function sortByGroup<T extends SystemRow>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const ga = a.group ?? null;
    const gb = b.group ?? null;
    if (ga !== gb) return ga == null ? 1 : gb == null ? -1 : byName(ga, gb);
    return byName(a.name, b.name);
  });
}

/** rowSpan of each row's Group cell in sorted rows: the run length on its first row, else 0. */
export function groupSpans(rows: SystemRow[]): number[] {
  const spans = rows.map(() => 0);
  let start = 0;
  rows.forEach((r, i) => {
    if (i > 0 && (r.group ?? null) === (rows[start].group ?? null)) spans[start]++;
    else {
      start = i;
      spans[i] = 1;
    }
  });
  return spans;
}

/** One 추가 필요 target of the 남은 일 패널: an unregistered cell whose alarm is due, or the
 * missing predecessor of a registered successor (spec.md → 추천 3번). */
export type NeedAdd = {
  systemId: number;
  name: string;
  group: string | null;
  revisionId: number | null;
  /** The Revision name; null for Project 공통 (the line names no target). */
  target: string | null;
  /** The alarm sentence without the Revision (the target says it), `<후행>의 선행 시스템`, or
   * both joined by ` · ` when the cell has both. */
  reason: string;
  /** null: a missing predecessor, no alarm. */
  daysLeft: number | null;
};

/** One 입력 필요 line of the 남은 일 패널: an INCOMPLETE Registration (→ its input screen). */
export type NeedInput = {
  systemId: number;
  name: string;
  group: string | null;
  revisionId: number | null;
  /** The Revision name; null for Project 공통. */
  target: string | null;
  registrationId: number;
  /** `필수 N개 입력 필요`, as on the S1 남은 일 card. */
  reason: string;
};

// Project 공통 first, then Revision order, then Group (미분류 last) and System name.
function inWorkOrder<T extends { name: string; group: string | null }>(
  items: { place: number; item: T }[],
): T[] {
  return [...items]
    .sort((a, b) => {
      if (a.place !== b.place) return a.place - b.place;
      const [ga, gb] = [a.item.group, b.item.group];
      if (ga !== gb) return ga == null ? 1 : gb == null ? -1 : byName(ga, gb);
      return byName(a.item.name, b.item.name);
    })
    .map((x) => x.item);
}

/**
 * What is left on a Project (screens.md → S3 남은 일 패널): the 입력 필요 Registrations and the
 * unregistered cells whose alarm is due (추가 필요, overdue
 * included) or that a registered successor needs as its predecessor. Other recommendations without
 * an alarm are not listed.
 */
export function remainingWork(hub: Hub): { needInput: NeedInput[]; needAdd: NeedAdd[] } {
  const placeOf = new Map(hub.revisions.map((r, i) => [r.id, i]));
  const input: { place: number; item: NeedInput }[] = [];
  const add: { place: number; item: NeedAdd }[] = [];

  const collect = (
    s: SystemRow,
    revision: { id: number; name: string } | null,
    c: Cell & {
      registrationId: number | null;
      status?: string | null;
      missingCount?: number | null;
    },
  ) => {
    const place = revision ? (placeOf.get(revision.id) ?? 0) : -1;
    if (c.registrationId != null) {
      if (c.status === "INCOMPLETE")
        input.push({
          place,
          item: {
            systemId: s.systemId,
            name: s.name,
            group: s.group ?? null,
            revisionId: revision?.id ?? null,
            target: revision?.name ?? null,
            registrationId: c.registrationId,
            reason: taskReason({ kind: "INCOMPLETE", missingCount: c.missingCount }),
          },
        });
      return;
    }
    const due = (c.recommend ?? [])
      .filter((r) => r.kind === "ALARM_DUE")
      .sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0))[0];
    const pred = (c.recommend ?? []).find((r) => r.kind === "PREDECESSOR_OF_REGISTERED");
    if (!due && !pred) return;
    add.push({
      place,
      item: {
        systemId: s.systemId,
        name: s.name,
        group: s.group ?? null,
        revisionId: revision?.id ?? null,
        target: revision?.name ?? null,
        reason: [due && alarmText(due), pred && reasonText(pred)].filter(Boolean).join(" · "),
        daysLeft: due ? (due.daysLeft ?? 0) : null,
      },
    });
  };

  for (const s of hub.commonSystems) collect(s, null, s);
  for (const s of [...hub.revisionMatrix, ...hub.recommendedOnly]) {
    for (const r of hub.revisions) {
      const c = s.cells[String(r.id)];
      if (c) collect(s, r, c);
    }
  }
  return { needInput: inWorkOrder(input), needAdd: inWorkOrder(add) };
}

/** The delete confirmation's warning, or "" when nothing is registered (screens.md → S3). */
export const removesRegistrations = (n: number) =>
  n > 0
    ? `${n} added ${n === 1 ? "System and its values are" : "Systems and their values are"} deleted too. This can't be undone.`
    : "";

export type HubActionKind = "edit" | "view" | "add";

/** The kind of a hub cell's action (screens.md → S3): add when unregistered, view when
 * DEACTIVATED, edit otherwise. */
export const actionKind = (
  registrationId: number | null | undefined,
  status?: string | null,
): HubActionKind => (registrationId == null ? "add" : status === "DEACTIVATED" ? "view" : "edit");
