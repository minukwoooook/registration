import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, Result, Space, Spin, Tag, Typography, message } from "antd";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { ApiError, apiFetch, type ErrorField } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type {
  Form as FormData,
  RegistrationHeader,
  SaveResult,
  ValuesPatch,
} from "../../api/types";
import { C } from "../../app/theme";
import { useLeaveGuard } from "../../app/useLeaveGuard";
import { StatusBadge } from "../../components/StatusBadge";
import { StepIndicator } from "../../components/StepIndicator";
import { InputForm } from "./InputForm";

// S5 등록 입력 (/registrations/:regId). Values, Items, support period.
export function RegistrationPage() {
  const regId = Number(useParams().regId);
  const qc = useQueryClient();
  const lookups = useLookups();
  const key = ["registration", regId];
  const form = useQuery({
    queryKey: key,
    queryFn: () => apiFetch<FormData>(`/registrations/${regId}/form`),
    meta: { silent: true },
  });
  const [errors, setErrors] = useState<ErrorField[]>([]);
  const [dirty, setDirty] = useState(false);
  useLeaveGuard(dirty);

  const save = useMutation({
    meta: { silent: true },
    mutationFn: (patch: ValuesPatch) =>
      apiFetch<SaveResult>(`/registrations/${regId}/values`, { method: "PATCH", body: patch }),
    onSuccess: (r) => {
      setErrors([]);
      if (r.warnings.length) {
        message.warning(`옵션에 없는 기본값 ${r.warnings.length}건을 채우지 않았습니다`);
      }
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fields.length) setErrors(e.fields);
      else message.error(e.message);
    },
  });

  if (form.isError) return <Result status="404" title={form.error.message} />;
  if (!form.data || !lookups.data) return <Spin />;
  const reg = form.data.registration!;

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <StepIndicator project revision={reg.revision != null || reg.system.scope === "P"} system />
      <div
        data-testid="reg-header"
        style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}
      >
        <Typography.Title level={1} style={{ margin: 0, fontSize: 20 }}>
          {reg.system.name}
        </Typography.Title>
        <Link to={`/projects/${reg.project.id}`} style={{ color: C.muted }}>
          {`${reg.project.displayName} (${reg.project.code})`}
          {reg.revision ? ` / ${reg.revision.name}` : ""}
        </Link>
        <StatusBadge status={reg.status} missingCount={reg.missingCount} />
        <Tag variant="filled">v{reg.versionNo}</Tag>
      </div>
      <SupportPeriod
        key={`${reg.supportStart}-${reg.supportEnd}`}
        reg={reg}
        onSaved={() => qc.invalidateQueries({ queryKey: key })}
      />
      <InputForm
        key={form.dataUpdatedAt}
        form={form.data}
        subcatTypes={lookups.data.subcatTypes}
        saving={save.isPending}
        errors={errors}
        onDirtyChange={setDirty}
        onSave={(patch) => save.mutate(patch)}
      />
    </Space>
  );
}

function SupportPeriod({ reg, onSaved }: { reg: RegistrationHeader; onSaved: () => void }) {
  const [start, setStart] = useState(reg.supportStart ?? "");
  const [end, setEnd] = useState(reg.supportEnd ?? "");
  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/registrations/${reg.id}`, {
        method: "PATCH",
        body: { supportStart: start || null, supportEnd: end || null },
      }),
    onSuccess: onSaved,
  });
  const changed = (start || null) !== reg.supportStart || (end || null) !== reg.supportEnd;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span className="reg-label">지원 기간</span>
      <Input
        aria-label="지원 시작일"
        type="date"
        style={{ width: 150 }}
        value={start}
        onChange={(e) => setStart(e.target.value)}
      />
      ~
      <Input
        aria-label="지원 종료일"
        type="date"
        style={{ width: 150 }}
        value={end}
        onChange={(e) => setEnd(e.target.value)}
      />
      <Typography.Text type="secondary">
        {reg.supportEndDefault
          ? `비우면 MTO ${reg.supportEndDefault}`
          : "비우면 종료일 없음 (MTO 미정)"}
      </Typography.Text>
      {changed && (
        <Button size="small" loading={save.isPending} onClick={() => save.mutate()}>
          기간 저장
        </Button>
      )}
    </div>
  );
}
