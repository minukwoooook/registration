import { useQuery } from "@tanstack/react-query";
import { message, Result, Spin } from "antd";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { ApiError, apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { EmbedLookup, Hub } from "../../api/types";
import { InputStep } from "../registrations/SystemAddPage";

const UNAVAILABLE: Record<string, string> = {
  NOT_PUBLISHED: "Not published",
  NOT_IN_USE: "Retired",
};

// The Project keys a System page may send; it names the Project by exactly one (ADR-0044).
const PROJECT_KEYS = ["projectId", "plmCode", "projectCode", "projectName"] as const;

function problem(e: Error, params: URLSearchParams, systemCode: string): string {
  const f = e instanceof ApiError ? e.fields[0] : undefined;
  const field = f?.field;
  // A PLM Project Code may be shared too (ADR-0048).
  if (f?.reason === "AMBIGUOUS" && field === "plmCode")
    return `More than one Project uses PLM Project Code ${params.get("plmCode")}. The System page must send the Project ID or the Project Code and NickName.`;
  if (f?.reason === "AMBIGUOUS")
    return `More than one Project uses code ${params.get("projectCode")}. The System page must also send the Project NickName.`;
  if (f?.reason === "ONE_KEY_REQUIRED") return "The System page sent an invalid Project reference";
  if (field === "projectId" || field === "plmCode" || field === "projectCode")
    return `Project ${params.get(field)} not found`;
  if (field === "systemCode") return `System ${systemCode} not found`;
  if (field === "revisionName") return "This is a per-Revision System, so a Revision is required";
  return e.message;
}

// S5-E: a System page popup opens this from a Project key and codes (screens.md → S5-E, ADR-0037). Opening only
// reads: a Registration goes to its S5, otherwise the S4 input step of that one System shows here.
export function EmbedEntryPage() {
  const [params] = useSearchParams();
  const systemCode = params.get("systemCode") ?? "";
  const revisionName = params.get("revisionName");
  const navigate = useNavigate();
  const query = new URLSearchParams();
  for (const k of PROJECT_KEYS) {
    const v = params.get(k);
    if (v != null) query.set(k, v);
  }
  query.set("systemCode", systemCode);
  if (revisionName != null) query.set("revisionName", revisionName);
  const found = useQuery({
    queryKey: ["embed-lookup", query.toString()],
    queryFn: () => apiFetch<EmbedLookup>(`/embed/registration?${query}`),
    meta: { silent: true },
    retry: false,
  });
  const entry = found.data;
  const toAdd = entry != null && entry.registrationId == null && entry.available;
  const hub = useQuery({
    queryKey: ["hub", entry?.projectId],
    queryFn: () => apiFetch<Hub>(`/projects/${entry!.projectId}/hub`),
    enabled: toAdd,
  });
  const lookups = useLookups();

  if (found.isError)
    return <Result status="warning" title={problem(found.error, params, systemCode)} />;
  if (!entry) return <Spin />;
  if (entry.registrationId != null)
    return <Navigate to={`/registrations/${entry.registrationId}`} replace />;
  if (!entry.available) {
    const name = lookups.data?.systems.find((s) => s.systemId === entry.systemId)?.name;
    const reason = UNAVAILABLE[entry.unavailableReason ?? ""] ?? entry.unavailableReason;
    return <Result status="warning" title={`${name ?? systemCode} can't be added (${reason})`} />;
  }
  if (hub.isError) return <Result status="warning" title={hub.error.message} />;
  const system = lookups.data?.systems.find((s) => s.systemId === entry.systemId);
  if (!hub.data || !lookups.data) return <Spin />;
  if (!system) return <Result status="warning" title={`System ${systemCode} not found`} />;
  const pending = entry.scope === "PR" && entry.revisionId == null ? entry.revisionName! : null;
  return (
    <InputStep
      projectId={entry.projectId}
      system={{ systemId: system.systemId, name: system.name }}
      revisionId={entry.revisionId ?? null}
      {...(pending ? { revisionName: pending } : {})}
      where={`${hub.data.project.displayName} (${hub.data.project.code})${entry.revisionName ? ` / ${entry.revisionName}` : ""}`}
      predecessorStep={false}
      why={null}
      notice={
        pending
          ? `${pending} doesn't exist in this Project yet. Saving adds the Revision and its Default Systems.`
          : undefined
      }
      onDone={(regId, saved) =>
        navigate(`/registrations/${regId}`, { replace: true, state: { saved } })
      }
      onConflict={async (e) => {
        const again = await found.refetch();
        if (again.data?.registrationId != null) message.info("Someone else added it first");
        else message.error(e.message);
      }}
    />
  );
}
