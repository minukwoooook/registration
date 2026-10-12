import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Popconfirm,
  Radio,
  Select,
  Space,
  Switch,
  Typography,
} from "antd";
import { useState } from "react";
import { ApiError, apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Scope, SystemInfo, UserSummary } from "../../api/types";
import { C } from "../../app/theme";
import { violationLabel } from "./labels";
import { SystemGroupInput } from "./SystemGroupInput";

type Props = { system: SystemInfo; onSaved: () => void; onDeleted: () => void };

// S8 → 기본 정보. Not versioned: saved at once (spec → System 정의 항목).
export function BasicTab({ system, onSaved, onDeleted }: Props) {
  const qc = useQueryClient();
  const lookups = useLookups();
  const [systemName, setName] = useState(system.systemName);
  // An unclassified System keeps an empty group; a group once set cannot be emptied.
  const [systemGroup, setGroup] = useState(system.systemGroup ?? "");
  const groupEmptied = system.systemGroup !== null && !systemGroup.trim();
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
        body: {
          systemName,
          systemGroup: systemGroup.trim() || null,
          description: description || null,
          scope,
          use,
        },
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
      qc.invalidateQueries({ queryKey: ["lookups"] }); // the group list may change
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
    <Space orientation="vertical" size={12} style={{ width: "100%", maxWidth: 900 }}>
      <Card styles={{ body: { padding: 20 } }}>
        <Form
          layout="vertical"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            columnGap: 18,
          }}
        >
          <Form.Item
            label="System Group"
            htmlFor="basic-group"
            validateStatus={groupEmptied ? "error" : undefined}
            help={groupEmptied ? "System Group은 비울 수 없습니다" : undefined}
            style={{ gridColumn: "span 2" }}
          >
            <SystemGroupInput
              id="basic-group"
              groups={lookups.data?.systemGroups ?? []}
              value={systemGroup}
              onChange={setGroup}
            />
          </Form.Item>
          <Form.Item label="이름" htmlFor="basic-name">
            <Input id="basic-name" value={systemName} onChange={(e) => setName(e.target.value)} />
          </Form.Item>
          <Form.Item
            label="System Code"
            htmlFor="basic-code"
            extra="담당자 View에서 쓰는 키 · 만든 뒤에는 바꿀 수 없습니다"
          >
            <Input id="basic-code" className="mono" value={system.systemCode} disabled />
          </Form.Item>
          <Form.Item
            label="설명"
            htmlFor="basic-desc"
            extra="System 추가 화면의 표에 표시됩니다"
            style={{ gridColumn: "span 2" }}
          >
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
          <Form.Item label="사용" extra="사용 중지하면 신규 등록만 막고 기존 등록은 유지합니다">
            <Switch aria-label="사용" checked={use} onChange={setUse} />
          </Form.Item>
          <Form.Item
            label="담당자"
            htmlFor="basic-owners"
            extra="알람·상태 체크 메일을 받습니다 · 여러 명 가능"
            style={{ gridColumn: "span 2" }}
          >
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
              style={{ marginBottom: 16, gridColumn: "span 2" }}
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
          <div style={{ gridColumn: "span 2", display: "flex", alignItems: "center", gap: 12 }}>
            <Button
              type="primary"
              loading={save.isPending}
              disabled={groupEmptied}
              onClick={() => save.mutate()}
            >
              저장
            </Button>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              기본 정보는 버전 관리 대상이 아니라 Draft와 관계없이 바로 저장됩니다
            </Typography.Text>
          </div>
        </Form>
      </Card>
      <Card styles={{ body: { padding: "14px 20px" } }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div>
            <b>System 삭제</b>
            <div style={{ fontSize: 12, color: C.muted }}>
              Registration이 있거나 다른 System이 참조하면 삭제할 수 없습니다. 사용 중지를
              이용하세요.
            </div>
          </div>
          <span style={{ flexGrow: 1 }} />
          <Popconfirm
            title="System을 삭제할까요?"
            description="모든 버전과 입력 정의가 함께 지워집니다."
            okText="삭제"
            cancelText="취소"
            onConfirm={() => remove.mutate()}
          >
            <Button danger>System 삭제</Button>
          </Popconfirm>
        </div>
      </Card>
    </Space>
  );
}
