// System Group input rules (spec.md → 시스템 관리): a group is just a name, and names that
// differ only in case are different groups, so the input steers toward the existing one.

const byName = (a: string, b: string) => {
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  return la < lb ? -1 : la > lb ? 1 : a < b ? -1 : a > b ? 1 : 0;
};

/** Groups containing the input (case ignored): the one equal to it first, then name order. */
export function groupMatches(groups: string[], input: string): string[] {
  const q = input.trim().toLowerCase();
  const exact = (g: string) => (g.toLowerCase() === q ? 0 : 1);
  return groups
    .filter((g) => g.toLowerCase().includes(q))
    .sort((a, b) => exact(a) - exact(b) || byName(a, b));
}

/** The filter value for Systems without a group (same as the API's `systemGroup=__NONE__`). */
export const UNCLASSIFIED = "__NONE__";

/** The System Group filter: "" keeps all, UNCLASSIFIED keeps Systems without a group. */
export function inGroup(group: string | null, selected: string): boolean {
  if (!selected) return true;
  return selected === UNCLASSIFIED ? group === null : group === selected;
}

export type GroupHint = { kind: "new" } | { kind: "caseOnly"; existing: string };

/** What saving the input would do, when it is not simply an existing group. */
export function groupHint(groups: string[], input: string): GroupHint | null {
  const name = input.trim();
  if (!name || groups.includes(name)) return null;
  const existing = groups.find((g) => g.toLowerCase() === name.toLowerCase());
  return existing ? { kind: "caseOnly", existing } : { kind: "new" };
}
