import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Form, Input, Result, Space, Spin, Tag, Typography, message } from "antd";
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
    <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
      <StepIndicator project revision={reg.revision != null || reg.system.scope === "P"} system />
      <Space align="center" wrap data-testid="reg-header">
        <Typography.Title level={4} style={{ margin: 0 }}>
          {reg.system.name}
        </Typography.Title>
        <Link to={`/projects/${reg.project.id}`}>
          {reg.project.displayName}
          {reg.revision ? ` / ${reg.revision.name}` : ""}
        </Link>
        <StatusBadge status={reg.status} missingCount={reg.missingCount} />
        <Tag>v{reg.versionNo}</Tag>
      </Space>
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
    <Card size="small" title="지원 기간">
      <Form layout="inline">
        <Form.Item label="지원 시작일" htmlFor="support-start">
          <Input
            id="support-start"
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </Form.Item>
        <Form.Item label="지원 종료일" htmlFor="support-end">
          <Input
            id="support-end"
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </Form.Item>
        <Button disabled={!changed} loading={save.isPending} onClick={() => save.mutate()}>
          기간 저장
        </Button>
      </Form>
      <Space size={4}>
        <Typography.Text type="secondary">
          {reg.supportEndDefault
            ? `기본 종료일 ${reg.supportEndDefault} (MTO)`
            : "기본 종료일 없음 (MTO 미정)"}
        </Typography.Text>
        <Typography.Text type="secondary">· 비워 두면 기본 종료일을 따릅니다</Typography.Text>
      </Space>
    </Card>
  );
}
