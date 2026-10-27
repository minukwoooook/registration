// Input zones (spec.md → 입력 폼, P9zg): Common → Input Groups → Item별 Input Groups, all drawn
// alike. Shared by the S8 tree, the S8 preview and S5. Pure function.

export const COMMON = "Common";

type ZoneInput = { inputGroup?: string | null };
type ZoneSection<I extends ZoneInput> = { subcatType?: string | null; name: string; inputs: I[] };

export type Zone<S, I> = {
  kind: "common" | "group" | "item";
  name: string;
  /** The Section the zone's Inputs belong to (the common Section for Common and the groups). */
  section: S;
  inputs: I[];
};

/** The zones of a definition, or null when there are none to draw (a plain list of the common
 * Inputs). `keepEmpty`: the S8 tree keeps zones without Inputs (Common, Item Sections, empty
 * Input Groups); the PM screen and the preview hide them. `groupOrder`: the editor's Input Group
 * order, empty ones included; otherwise the order the Inputs give. */
export function zonesOf<I extends ZoneInput, S extends ZoneSection<I>>(
  sections: S[],
  opts: { keepEmpty: boolean; groupOrder?: string[] },
): Zone<S, I>[] | null {
  const zones: Zone<S, I>[] = [];
  const common = sections.find((s) => !s.subcatType);
  if (common) {
    const groups = new Map<string, I[]>((opts.groupOrder ?? []).map((g) => [g, []]));
    for (const i of common.inputs) {
      if (i.inputGroup) groups.set(i.inputGroup, [...(groups.get(i.inputGroup) ?? []), i]);
    }
    const ungrouped = common.inputs.filter((i) => !i.inputGroup);
    // A fixed name: an old version may still carry a renamed common Section (spec.md → Section).
    zones.push({ kind: "common", name: COMMON, section: common, inputs: ungrouped });
    for (const [name, inputs] of groups)
      zones.push({ kind: "group", name, section: common, inputs });
  }
  for (const s of sections) {
    if (s.subcatType) zones.push({ kind: "item", name: s.name, section: s, inputs: s.inputs });
  }
  const shown = opts.keepEmpty ? zones : zones.filter((z) => z.inputs.length > 0);
  return shown.length === 0 || (shown.length === 1 && shown[0].kind === "common") ? null : shown;
}
