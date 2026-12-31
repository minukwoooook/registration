import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../api/client";
import type { RevisionCandidate } from "../../api/types";

// Offered in every Project, ERP or not: most Projects have them.
const FIXED = ["EVT0", "EVT1"];
// The server's rule: upper case, no spaces.
export const normalize = (name: string) => name.toUpperCase().replace(/\s/g, "");
export const HINT = "Saved in upper case without spaces (evt 2 → EVT2)";

/** The Revisions to offer: EVT0, EVT1 and, for an ERP Project, its ERP Revisions. Shared by the
 * S3 dialog and the S4 Revision list (screens.md → S4 행 안 추가 설정). */
export function useRevisionCandidates({
  projectId,
  projectCode,
  fromErp,
  added,
}: {
  projectId: number;
  projectCode: string;
  /** An ERP Project: offer its Revisions too. */
  fromErp: boolean;
  /** Names of the Revisions this Project already has. */
  added: string[];
}) {
  const candidates = useQuery({
    queryKey: ["erp", "revisions", projectCode, projectId],
    // `added` is judged on this Project: products may share a code (ADR-0044).
    queryFn: () =>
      apiFetch<RevisionCandidate[]>(
        `/erp/projects/${encodeURIComponent(projectCode)}/revisions?projectId=${projectId}`,
      ),
    enabled: fromErp,
  });
  const erp = candidates.data ?? [];
  const taken = new Set(added.map(normalize));
  const options = [
    ...FIXED.map((name) => erp.find((c) => c.name === name) ?? { name, erpName: name }),
    ...erp.filter((c) => !FIXED.includes(c.name)),
  ];
  return { options, taken };
}
