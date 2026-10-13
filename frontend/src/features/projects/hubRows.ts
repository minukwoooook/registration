import type { Hub, Reason } from "../../api/types";
import { alarmText, reasonText } from "../../components/recommendText";

/** What the hub tables need of a System row (spec.md → Project 허브). */
export type SystemRow = {
  systemId: number;
  name: string;
  group?: string | null;
  description?: string | null;
};

/** Where a System is recommended: Project 공통 (revisionId null) or one Revision. */
export type Target = {
  label: string;
  revisionId: number | null;
  daysLeft?: number | null;
  recommend?: Reason[] | null;
  /** This target's reasons, one line each (spec.md → 추천 사유 문구). */
  reasons: string[];
};

type Cell = { daysLeft?: number | null; recommend?: Reason[] | null };

function target(label: string, revisionId: number | null, c: Cell): Target {
  const revision = revisionId != null ? label : undefined;
  const reasons = (c.recommend ?? []).map((r) =>
    r.kind === "ALARM_DUE" ? alarmText(r, revision) : reasonText(r),
  );
  return { label, revisionId, daysLeft: c.daysLeft, recommend: c.recommend, reasons };
}

export type RecommendRow = SystemRow & { targets: Target[]; reasons: string[] };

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

/** The unregistered recommendations of the hub, one row per System, targets in Revision order. */
export function recommendRows(hub: Hub): RecommendRow[] {
  const rows: RecommendRow[] = [];
  const add = (s: SystemRow, targets: Target[]) => {
    if (!targets.length) return;
    const reasons = [...new Set(targets.flatMap((t) => t.reasons))];
    rows.push({
      systemId: s.systemId,
      name: s.name,
      group: s.group ?? null,
      description: s.description ?? null,
      targets,
      reasons,
    });
  };
  for (const s of hub.commonSystems) {
    if (s.registrationId == null && s.recommend?.length) {
      add(s, [target("Project 공통", null, s)]);
    }
  }
  for (const s of [...hub.revisionMatrix, ...hub.recommendedOnly]) {
    const targets: Target[] = [];
    for (const r of hub.revisions) {
      const c = s.cells[String(r.id)];
      if (c && c.registrationId == null && c.recommend?.length)
        targets.push(target(r.name, r.id, c));
    }
    add(s, targets);
  }
  return rows;
}
