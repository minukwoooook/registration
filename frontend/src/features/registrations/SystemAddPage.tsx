import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Input,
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
import { useLeaveGuard } from "../../app/useLeaveGuard";
import { StatusBadge } from "../../components/StatusBadge";
import { StepIndicator } from "../../components/StepIndicator";
import { InputForm } from "./InputForm";

// S4 System 추가 (/projects/:pid/systems/new?revision=&system=): pick a System, then the input
// step (no Registration yet) saves and opens S5. Recommendations and the plan panel: P6/P7.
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

  return (
    <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
      <Space size="large">
        <Link to={`/projects/${pid}`}>← {hub.data.project.displayName}</Link>
        <StepIndicator project revision={hub.data.revisions.length > 0} system={false} />
      </Space>
      {chosen && (chosen.scope === "P" || revision) ? (
        <InputStep
          projectId={pid}
          system={chosen}
          revisionId={chosen.scope === "PR" ? revision : null}
          revisionName={hub.data.revisions.find((r) => r.id === revision)?.name}
          onBack={() => setParams(revision ? { revision: String(revision) } : {})}
        />
      ) : (
        <SystemTable
          hub={hub.data}
          candidates={candidates.data}
          revision={revision}
          onPick={(s, rev) =>
            setParams({ system: String(s), ...(rev ? { revision: String(rev) } : {}) })
          }
          onRevision={(rev) =>
            setParams({ ...(systemId ? { system: String(systemId) } : {}), revision: String(rev) })
          }
        />
      )}
    </Space>
  );
}

function SystemTable({
  hub,
  candidates,
  revision,
  onPick,
  onRevision,
}: {
  hub: Hub;
  candidates: SystemCandidate[];
  revision: number | null;
  onPick: (systemId: number, revision: number | null) => void;
  onRevision: (revision: number) => void;
}) {
  const [q, setQ] = useState("");
  const [scope, setScope] = useState("ALL");
  const [mine, setMine] = useState(false);
  const [pending, setPending] = useState<number | null>(null);
  const shown = candidates.filter(
    (c) =>
      c.name.toLowerCase().includes(q.trim().toLowerCase()) &&
      (scope === "ALL" || c.scope === scope) &&
      (!mine || c.mine),
  );
  return (
    <Card size="small" title="System 추가">
      <Space orientation="vertical" style={{ width: "100%" }}>
        <Space wrap>
          <Input
            aria-label="System 이름 검색"
            placeholder="System 이름"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Segmented
            value={scope}
            onChange={(v) => setScope(String(v))}
            options={[
              { value: "ALL", label: "전체 Scope" },
              { value: "P", label: "P" },
              { value: "PR", label: "PR" },
            ]}
          />
          <Segmented
            value={mine ? "MINE" : "ALL"}
            onChange={(v) => setMine(v === "MINE")}
            options={[
              { value: "ALL", label: "전체" },
              { value: "MINE", label: "내가 담당" },
            ]}
          />
          <Select
            aria-label="Revision"
            placeholder="Revision (PR System)"
            style={{ minWidth: 160 }}
            value={revision ?? undefined}
            onChange={(rev: number) => {
              if (pending) onPick(pending, rev);
              else onRevision(rev);
            }}
            options={hub.revisions.map((r) => ({ value: r.id, label: r.name, title: r.name }))}
          />
        </Space>
        {pending && !revision && (
          <Alert type="info" showIcon message="PR System은 Revision을 고르세요" />
        )}
        <Table
          rowKey="systemId"
          size="small"
          pagination={false}
          dataSource={shown}
          rowClassName={(c) => (c.registrationId ? "row-registered" : "")}
          onRow={(c) => ({ style: c.registrationId ? { opacity: 0.55 } : undefined })}
          columns={[
            { title: "System", dataIndex: "name" },
            { title: "Code", dataIndex: "code" },
            { title: "Scope", dataIndex: "scope" },
            {
              title: "상태",
              render: (_, c) =>
                c.registrationId ? (
                  <Link to={`/registrations/${c.registrationId}`}>
                    <StatusBadge status={c.status!} />
                  </Link>
                ) : null,
            },
            {
              title: "",
              render: (_, c) => (
                <Button
                  size="small"
                  disabled={c.registrationId != null}
                  onClick={() => {
                    if (c.scope === "PR" && !revision) setPending(c.systemId);
                    else onPick(c.systemId, c.scope === "PR" ? revision : null);
                  }}
                >
                  선택
                </Button>
              ),
            },
          ]}
        />
      </Space>
    </Card>
  );
}

function InputStep({
  projectId,
  system,
  revisionId,
  revisionName,
  onBack,
}: {
  projectId: number;
  system: SystemCandidate;
  revisionId: number | null;
  revisionName?: string;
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
      setCreated(r.id);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fields.length) setErrors(e.fields);
      else message.error(e.message);
    },
  });
  if (!form.data || !lookups.data) return <Spin />;
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Space>
        <Button onClick={onBack}>← System 선택</Button>
        <Typography.Title level={5} style={{ margin: 0 }}>
          {system.name}
          {revisionName ? ` · ${revisionName}` : ""}
        </Typography.Title>
      </Space>
      <InputForm
        form={form.data}
        subcatTypes={lookups.data.subcatTypes}
        saving={create.isPending}
        errors={errors}
        onDirtyChange={setDirty}
        saveLabel="저장하고 등록"
        saveUnchanged
        onSave={(patch) => create.mutate(patch)}
      />
    </Space>
  );
}
