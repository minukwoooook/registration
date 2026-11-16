import { useQuery } from "@tanstack/react-query";
import { message, Result, Spin } from "antd";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { ApiError, apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { EmbedLookup, Hub } from "../../api/types";
import { josa } from "../../components/josa";
import { InputStep } from "../registrations/SystemAddPage";

const UNAVAILABLE: Record<string, string> = {
  NOT_PUBLISHED: "발행된 버전 없음",
  NOT_IN_USE: "사용 중지",
};

function problem(e: Error, projectCode: string, systemCode: string): string {
  const field = e instanceof ApiError ? e.fields[0]?.field : undefined;
  if (field === "projectCode") return `Project ${josa(projectCode, "을/를")} 찾을 수 없습니다`;
  if (field === "systemCode") return `System ${josa(systemCode, "을/를")} 찾을 수 없습니다`;
  if (field === "revisionName") return "Revision별 System이라 Revision이 필요합니다";
  return e.message;
}

// S5-E: a System page popup opens this from codes (screens.md → S5-E, ADR-0037). Opening only
// reads: a Registration goes to its S5, otherwise the S4 input step of that one System shows here.
export function EmbedEntryPage() {
  const [params] = useSearchParams();
  const projectCode = params.get("projectCode") ?? "";
  const systemCode = params.get("systemCode") ?? "";
  const revisionName = params.get("revisionName");
  const navigate = useNavigate();
  const query = new URLSearchParams({ projectCode, systemCode });
  if (revisionName != null) query.set("revisionName", revisionName);
  const found = useQuery({
    queryKey: ["embed-lookup", projectCode, systemCode, revisionName],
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
    return <Result status="warning" title={problem(found.error, projectCode, systemCode)} />;
  if (!entry) return <Spin />;
  if (entry.registrationId != null)
    return <Navigate to={`/registrations/${entry.registrationId}`} replace />;
  if (!entry.available) {
    const name = lookups.data?.systems.find((s) => s.systemId === entry.systemId)?.name;
    const reason = UNAVAILABLE[entry.unavailableReason ?? ""] ?? entry.unavailableReason;
    return (
      <Result
        status="warning"
        title={`${josa(name ?? systemCode, "은/는")} 추가할 수 없습니다(${reason})`}
      />
    );
  }
  if (hub.isError) return <Result status="warning" title={hub.error.message} />;
  const system = lookups.data?.systems.find((s) => s.systemId === entry.systemId);
  if (!hub.data || !lookups.data) return <Spin />;
  if (!system)
    return (
      <Result status="warning" title={`System ${josa(systemCode, "을/를")} 찾을 수 없습니다`} />
    );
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
          ? `${josa(pending, "은/는")} 이 Project에 아직 없습니다. 저장하면 Revision과 그 Revision의 기본 System이 함께 추가됩니다`
          : undefined
      }
      onDone={(regId, saved) =>
        navigate(`/registrations/${regId}`, { replace: true, state: { saved } })
      }
      onConflict={async (e) => {
        const again = await found.refetch();
        if (again.data?.registrationId != null) message.info("다른 사용자가 먼저 추가했습니다");
        else message.error(e.message);
      }}
    />
  );
}
