import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  Input,
  Radio,
  Segmented,
  Select,
  Space,
  Spin,
  Table,
  Typography,
  message,
} from "antd";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ApiError, apiFetch, type ErrorField } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { CreateResult, Form, Hub, SystemCandidate, ValuesPatch } from "../../api/types";
import { C } from "../../app/theme";
import { useLeaveGuard } from "../../app/useLeaveGuard";
import { StatusBadge } from "../../components/StatusBadge";
import { StepIndicator } from "../../components/StepIndicator";
import { RevisionAddDialog } from "../projects/RevisionAddDialog";
import { InputForm } from "./InputForm";
import { apiRuntime } from "./runtime";

// Scope in the PM's words (spec.md → System 선택): P is registered once, PR per Revision.
const SCOPE_LABEL: Record<string, string> = { P: "Project 공통", PR: "Revision별" };

const where = (hub: Hub, revision: number | null, withCode = true) => {
  const rev = hub.revisions.find((r) => r.id === revision)?.name;
  const code = withCode ? ` (${hub.project.code})` : "";
  return `${hub.project.displayName}${code}${rev ? ` / ${rev}` : ""}`;
};

// S4 System 추가 (/projects/:pid/systems/new?revision=&system=), canvas "S4 System 추가":
// the System table and the 등록 계획 panel, then [다음] opens the input step (no Registration
// yet), whose save creates it and opens S5. Recommendation cards and 선행 확인 arrive in P6/P7.
export function SystemAddPage() {
  const pid = Number(useParams().pid);
  const [params, setParams] = useSearchParams();
  const revision = params.get("revision") ? Number(params.get("revision")) : null;
  const systemId = params.get("system") ? Number(params.get("system")) : null;
  const hub = useQuery({
    queryKey: ["hub", pid],
    queryFn: () => apiFetch<Hub>(`/projects/${pid}/hub`),
  });
  const candidates = useQuery({
    queryKey: ["system-candidates", pid, revision],
    queryFn: () =>
      apiFetch<SystemCandidate[]>(
        `/projects/${pid}/system-candidates${revision ? `?revisionId=${revision}` : ""}`,
      ),
  });
  if (!hub.data || !candidates.data) return <Spin />;
  const chosen = candidates.data.find((c) => c.systemId === systemId);
  const inputStep = chosen && (chosen.scope === "P" || revision);

  return (
    <Space orientation="vertical" size={14} style={{ width: "100%" }}>
      <Link to={`/projects/${pid}`}>← {hub.data.project.displayName}</Link>
      <StepIndicator project revision={hub.data.revisions.length > 0} system={false} />
      {inputStep ? (
        <InputStep
          projectId={pid}
          system={chosen}
          revisionId={chosen.scope === "PR" ? revision : null}
          where={where(hub.data, chosen.scope === "PR" ? revision : null)}
          onBack={() => setParams(revision ? { revision: String(revision) } : {})}
        />
      ) : (
        <Picker
          hub={hub.data}
          candidates={candidates.data}
          revision={revision}
          onNext={(s, rev) =>
            setParams({ system: String(s), ...(rev ? { revision: String(rev) } : {}) })
          }
        />
      )}
    </Space>
  );
}

function Picker({
  hub,
  candidates,
  revision,
  onNext,
}: {
  hub: Hub;
  candidates: SystemCandidate[];
  revision: number | null;
  onNext: (systemId: number, revision: number | null) => void;
}) {
  const [q, setQ] = useState("");
  const [scope, setScope] = useState("ALL");
  const [mine, setMine] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [planRev, setPlanRev] = useState<number | null>(revision);
  const [addingRev, setAddingRev] = useState(false);
  const shown = candidates.filter(
    (c) =>
      c.name.toLowerCase().includes(q.trim().toLowerCase()) &&
      (scope === "ALL" || c.scope === scope) &&
      (!mine || c.mine),
  );
  const pick = candidates.find((c) => c.systemId === picked);
  const needsRev = pick?.scope === "PR" && planRev == null;
  const qc = useQueryClient();
  const reactivate = useMutation({
    mutationFn: (regId: number) =>
      apiFetch(`/registrations/${regId}/reactivate`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["system-candidates"] }),
  });

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Typography.Title level={1} style={{ margin: 0, fontSize: 20 }}>
          System 추가
        </Typography.Title>
        <Typography.Text type="secondary">{where(hub, revision)}</Typography.Text>
        <span style={{ flexGrow: 1 }} />
        <Input
          aria-label="System 이름 검색"
          placeholder="System 이름 검색"
          style={{ width: 240 }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
        <Space orientation="vertical" size={12} style={{ flexGrow: 1, minWidth: 0 }}>
          <Space>
            <Segmented
              value={mine ? "MINE" : "ALL"}
              onChange={(v) => setMine(v === "MINE")}
              options={[
                { value: "ALL", label: `전체 ${candidates.length}` },
                { value: "MINE", label: `내가 담당 ${candidates.filter((c) => c.mine).length}` },
              ]}
            />
            <Select
              aria-label="등록 단위"
              style={{ width: 150 }}
              value={scope}
              onChange={setScope}
              options={[
                { value: "ALL", label: "등록 단위 전체", title: "등록 단위 전체" },
                { value: "P", label: SCOPE_LABEL.P, title: SCOPE_LABEL.P },
                { value: "PR", label: SCOPE_LABEL.PR, title: SCOPE_LABEL.PR },
              ]}
            />
          </Space>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <Typography.Title level={2} style={{ margin: 0, fontSize: 14 }}>
              전체 System
            </Typography.Title>
            <Typography.Text type="secondary">
              {shown.length} · 이름순 · 이미 등록된 System은 흐리게
            </Typography.Text>
          </div>
          <Table
            rowKey="systemId"
            size="small"
            bordered={false}
            pagination={false}
            dataSource={[...shown].sort((a, b) => a.name.localeCompare(b.name))}
            onRow={(c) => ({ style: c.registrationId ? { opacity: 0.5 } : undefined })}
            columns={[
              {
                key: "pick",
                width: 36,
                render: (_, c) =>
                  c.registrationId ? null : (
                    <Radio
                      aria-label={`${c.name} 선택`}
                      checked={picked === c.systemId}
                      onChange={() => setPicked(c.systemId)}
                    />
                  ),
              },
              { title: "System", key: "name", render: (_, c) => <b>{c.name}</b> },
              {
                title: "설명",
                key: "description",
                render: (_, c) => (
                  <Typography.Text type="secondary">{c.description ?? "─"}</Typography.Text>
                ),
              },
              { title: "담당", key: "owners", render: (_, c) => c.ownerNames.join(", ") || "─" },
              {
                title: "등록 단위",
                key: "scope",
                render: (_, c) => (
                  <span
                    style={{
                      padding: "0 6px",
                      borderRadius: 4,
                      background: C.chipBg,
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    {SCOPE_LABEL[c.scope]}
                  </span>
                ),
              },
              {
                title:
                  revision || candidates.every((c) => c.scope === "P") ? "이 Revision" : "등록",
                key: "status",
                render: (_, c) =>
                  c.registrationId ? (
                    <Space size={6}>
                      <Link to={`/registrations/${c.registrationId}`}>
                        <StatusBadge status={c.status!} />
                      </Link>
                      {c.status === "DEACTIVATED" && (
                        <Button
                          size="small"
                          aria-label={`${c.name} 해제`}
                          onClick={() => reactivate.mutate(c.registrationId!)}
                        >
                          해제
                        </Button>
                      )}
                    </Space>
                  ) : (
                    <Typography.Text type="secondary">─</Typography.Text>
                  ),
              },
            ]}
          />
        </Space>
        <Card
          size="small"
          role="region"
          aria-label="등록 계획"
          style={{ width: 320, flexShrink: 0 }}
          styles={{ body: { padding: 18 } }}
        >
          <Space orientation="vertical" size={12} style={{ width: "100%" }}>
            <Typography.Title level={2} style={{ margin: 0, fontSize: 15 }}>
              등록 계획
            </Typography.Title>
            <div>
              <div className="reg-label">선택한 System</div>
              {pick ? (
                <div style={{ marginTop: 4 }}>
                  <b>{pick.name}</b> → {where(hub, pick.scope === "PR" ? planRev : null, false)}
                </div>
              ) : (
                <Typography.Text type="secondary">표에서 System을 고르세요</Typography.Text>
              )}
            </div>
            {pick && (
              <Typography.Text type="secondary">
                {pick.scope === "PR"
                  ? "Revision마다 따로 등록합니다"
                  : "Project 전체에 한 번 등록합니다"}
              </Typography.Text>
            )}
            {pick?.scope === "PR" && (
              <div>
                <div className="reg-label">Revision</div>
                {hub.revisions.length === 0 ? (
                  <Typography.Text type="secondary" style={{ display: "block", marginTop: 4 }}>
                    이 Project에는 아직 Revision이 없습니다
                  </Typography.Text>
                ) : (
                  <Select
                    aria-label="Revision"
                    placeholder="Revision 선택"
                    style={{ width: "100%", marginTop: 4 }}
                    value={planRev ?? undefined}
                    onChange={(v: number) => setPlanRev(v)}
                    options={hub.revisions.map((r) => ({
                      value: r.id,
                      label: r.name,
                      title: r.name,
                    }))}
                  />
                )}
                {needsRev && hub.revisions.length > 0 && (
                  <Typography.Text style={{ color: C.incText, fontSize: 12 }}>
                    Revision을 고르세요
                  </Typography.Text>
                )}
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, display: "block" }}
                  onClick={() => setAddingRev(true)}
                >
                  + 새 Revision 추가
                </Button>
              </div>
            )}
            {addingRev && (
              <RevisionAddDialog
                projectId={hub.project.id}
                projectCode={hub.project.code}
                fromErp={hub.project.source === "ERP"}
                onCancel={() => setAddingRev(false)}
                onDone={(created) => {
                  setAddingRev(false);
                  setPlanRev(created.id);
                  qc.invalidateQueries({ queryKey: ["hub", hub.project.id] });
                }}
              />
            )}
            <Button
              type="primary"
              block
              disabled={!pick || needsRev}
              onClick={() => pick && onNext(pick.systemId, pick.scope === "PR" ? planRev : null)}
            >
              다음
            </Button>
          </Space>
        </Card>
      </div>
    </>
  );
}

function InputStep({
  projectId,
  system,
  revisionId,
  where,
  onBack,
}: {
  projectId: number;
  system: SystemCandidate;
  revisionId: number | null;
  where: string;
  onBack: () => void;
}) {
  const navigate = useNavigate();
  const lookups = useLookups();
  const [errors, setErrors] = useState<ErrorField[]>([]);
  const [dirty, setDirty] = useState(false);
  const [created, setCreated] = useState<number | null>(null);
  useLeaveGuard(dirty && created == null);
  // Navigate once the guard is released (a navigate in the same tick would still be blocked).
  useEffect(() => {
    if (created != null) navigate(`/registrations/${created}`);
  }, [created, navigate]);
  const form = useQuery({
    queryKey: ["new-form", system.systemId, projectId, revisionId],
    queryFn: () =>
      apiFetch<Form>(
        `/systems/${system.systemId}/new-form?projectId=${projectId}${revisionId ? `&revisionId=${revisionId}` : ""}`,
      ),
  });
  const create = useMutation({
    meta: { silent: true },
    mutationFn: (patch: ValuesPatch) =>
      apiFetch<CreateResult>("/registrations", {
        method: "POST",
        body: { systemId: system.systemId, projectId, revisionId, ...patch },
      }),
    onSuccess: (r) => {
      if (r.warnings.length)
        message.warning(`옵션에 없는 기본값 ${r.warnings.length}건을 채우지 않았습니다`);
      if (r.invalidated.length)
        message.warning(`확인에 실패한 체크 ${r.invalidated.length}건을 해제하고 등록했습니다`);
      setCreated(r.id);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fields.length) setErrors(e.fields);
      else message.error(e.message);
    },
  });
  if (!form.data || !lookups.data) return <Spin />;
  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Typography.Title level={1} style={{ margin: 0, fontSize: 20 }}>
          {system.name}
        </Typography.Title>
        <Typography.Text type="secondary">{where}</Typography.Text>
        <span style={{ flexGrow: 1 }} />
        <Button onClick={onBack}>← System 선택</Button>
      </div>
      <InputForm
        form={form.data}
        subcatTypes={lookups.data.subcatTypes}
        saving={create.isPending}
        errors={errors}
        onDirtyChange={setDirty}
        saveLabel="저장하고 등록"
        saveUnchanged
        runtime={apiRuntime({
          systemId: system.systemId,
          versionId: form.data.versionId,
          projectId,
          revisionId,
        })}
        onSave={(patch) => create.mutate(patch)}
      />
    </Space>
  );
}
