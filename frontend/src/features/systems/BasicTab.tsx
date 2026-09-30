import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Form, Input, Popconfirm, Radio, Select, Space, Switch } from "antd";
import { useState } from "react";
import { ApiError, apiFetch } from "../../api/client";
import type { Scope, SystemInfo, UserSummary } from "../../api/types";
import { violationLabel } from "./labels";

type Props = { system: SystemInfo; onSaved: () => void; onDeleted: () => void };

// S8 → 기본 정보. Not versioned: saved at once (spec → System 정의 항목).
export function BasicTab({ system, onSaved, onDeleted }: Props) {
  const [systemName, setName] = useState(system.systemName);
  const [description, setDescription] = useState(system.description ?? "");
  const [scope, setScope] = useState<Scope>(system.scope);
  const [use, setUse] = useState(system.use);
  const [owners, setOwners] = useState(system.owners.map((o) => o.userId));
  const [q, setQ] = useState("");
  const [errors, setErrors] = useState<string[]>([]);

  const found = useQuery({
    queryKey: ["users", q],
    queryFn: () => apiFetch<UserSummary[]>(`/users?q=${encodeURIComponent(q)}`),
    enabled: q.trim().length > 0,
  });
  const ownerOptions = [
    ...system.owners.map((o) => ({ value: o.userId, label: o.name, title: o.name })),
    ...(found.data ?? [])
      .filter((u) => !system.owners.some((o) => o.userId === u.userId))
      .map((u) => {
        const text = `${u.name} (${u.userId}) · ${u.teamName}`;
        return { value: u.userId, label: text, title: text };
      }),
  ];

  const save = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      await apiFetch(`/admin/systems/${system.id}`, {
        method: "PATCH",
        body: { systemName, description: description || null, scope, use },
      });
      const before = system.owners.map((o) => o.userId);
      if (before.join() !== owners.join()) {
        await apiFetch(`/admin/systems/${system.id}/owners`, {
          method: "PUT",
          body: { userIds: owners },
        });
      }
    },
    onSuccess: () => {
      setErrors([]);
      onSaved();
    },
    onError: (e) =>
      setErrors(
        e instanceof ApiError && e.fields.length ? e.fields.map(violationLabel) : [e.message],
      ),
  });
  const remove = useMutation({
    mutationFn: () => apiFetch(`/admin/systems/${system.id}`, { method: "DELETE" }),
    onSuccess: onDeleted,
  });

  return (
    <Form layout="vertical" style={{ maxWidth: 640 }}>
      <Form.Item label="System Code" htmlFor="basic-code">
        <Input id="basic-code" value={system.systemCode} disabled />
      </Form.Item>
      <Form.Item label="이름" htmlFor="basic-name">
        <Input id="basic-name" value={systemName} onChange={(e) => setName(e.target.value)} />
      </Form.Item>
      <Form.Item label="설명" htmlFor="basic-desc">
        <Input.TextArea
          id="basic-desc"
          value={description}
          autoSize={{ minRows: 2 }}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Form.Item>
      <Form.Item label="Scope" extra="Registration이 생기면 바꿀 수 없습니다">
        <Radio.Group value={scope} onChange={(e) => setScope(e.target.value)}>
          <Radio value="P">Project (P)</Radio>
          <Radio value="PR">Project · Revision (PR)</Radio>
        </Radio.Group>
      </Form.Item>
      <Form.Item label="사용" extra="사용 중지하면 신규 등록만 막습니다">
        <Switch aria-label="사용" checked={use} onChange={setUse} />
      </Form.Item>
      <Form.Item label="담당자" htmlFor="basic-owners">
        <Select
          id="basic-owners"
          mode="multiple"
          showSearch
          filterOption={false}
          onSearch={setQ}
          value={owners}
          onChange={setOwners}
          options={ownerOptions}
          placeholder="이름이나 ID로 검색"
        />
      </Form.Item>
      {errors.length > 0 && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message="저장하지 못했습니다"
          description={
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          }
        />
      )}
      <Space>
        <Button type="primary" loading={save.isPending} onClick={() => save.mutate()}>
          저장
        </Button>
        <Popconfirm
          title="System을 삭제할까요?"
          description="모든 버전과 입력 정의가 함께 지워집니다."
          okText="삭제"
          cancelText="취소"
          onConfirm={() => remove.mutate()}
        >
          <Button danger>System 삭제</Button>
        </Popconfirm>
      </Space>
    </Form>
  );
}
