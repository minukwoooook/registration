// Running an Input's ADMIN Query or Action with the screen's current values (spec.md → ADMIN
// Query 바인드 변수). S4/S5 call /runtime/*; the S8 preview supplies its own Runtime.
import { apiFetch } from "../../api/client";
import type { ActionResult, FormValues, RuntimeOption } from "../../api/types";

export type Runtime = {
  options(
    inputKey: string,
    item: string | null,
    values: FormValues,
  ): Promise<{ options: RuntimeOption[]; truncated: boolean }>;
  action(inputKey: string, item: string | null, values: FormValues): Promise<ActionResult>;
  candidates(
    sectionKey: string,
    values: FormValues,
  ): Promise<{ candidates: RuntimeOption[]; truncated: boolean }>;
};

export type RuntimeTarget = {
  systemId: number;
  versionId: number;
  projectId: number;
  revisionId: number | null;
  /** A Revision not added yet (S5-E popup), in place of revisionId. */
  revisionName?: string;
};

export function apiRuntime(target: RuntimeTarget): Runtime {
  const post = <T>(path: string, body: object) =>
    apiFetch<T>(`/runtime/${path}`, { method: "POST", body: { ...target, ...body } });
  return {
    options: (inputKey, item, formValues) => post("options", { inputKey, item, formValues }),
    action: (inputKey, item, formValues) => post("action", { inputKey, item, formValues }),
    candidates: (sectionKey, formValues) => post("subcat-candidates", { sectionKey, formValues }),
  };
}

type SectionLike = {
  sectionKey: string;
  subcatType?: string | null;
  inputs: { inputKey: string }[];
};

/** The bind values a query sees: first value of every filled common cell, and of the cells of
 * `item` (the Item the Input belongs to). */
export function formValuesFor(
  sections: SectionLike[],
  value: (inputKey: string, item: string | null) => string[],
  item: string | null,
): FormValues {
  const out: FormValues = { common: {}, item: {} };
  for (const s of sections) {
    const common = s.subcatType == null;
    if (!common && item === null) continue;
    for (const i of s.inputs) {
      const v = value(i.inputKey, common ? null : item)[0];
      if (v) (common ? out.common : out.item)[i.inputKey] = v;
    }
  }
  return out;
}
