import { CheckCircleOutlined, ClockCircleOutlined } from "@ant-design/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Popconfirm,
  Space,
  Switch,
  Typography,
  message,
} from "antd";
import { useEffect, useState } from "react";
import { ApiError, apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Scope, SystemInfo } from "../../api/types";
import { C } from "../../app/theme";
import { violationLabel } from "./labels";
import { OwnerInput } from "./OwnerInput";
import { SystemGroupInput } from "./SystemGroupInput";
import { CodeLabel, ScopeCards } from "./SystemFields";

type Props = {
  system: SystemInfo;
  onSaved: () => void;
  onDeleted: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onGoInputs?: () => void;
};

// S8 → 기본 정보. Not versioned: saved at once (spec → System 정의 항목).
export function BasicTab({ system, onSaved, onDeleted, onDirtyChange, onGoInputs }: Props) {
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
  const [errors, setErrors] = useState<string[]>([]);
  const dirty =
    systemName !== system.systemName ||
    systemGroup !== (system.systemGroup ?? "") ||
    description !== (system.description ?? "") ||
    scope !== system.scope ||
    use !== system.use ||
    owners.join() !== system.owners.map((o) => o.userId).join();
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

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
      message.success("기본 정보를 저장했습니다. Input Draft는 별도로 저장합니다.");
      onSaved();
    },
    onError: (e) =>
      setErrors(
        e instanceof ApiError && e.fields.length
          ? e.fields.map((f) => violationLabel(f))
          : [e.message],
      ),
  });
  const remove = useMutation({
    mutationFn: () => apiFetch(`/admin/systems/${system.id}`, { method: "DELETE" }),
    onSuccess: onDeleted,
  });

  const published = system.latestVersionNo != null;

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <div>
        <Typography.Title level={2} style={{ fontSize: 16, margin: 0 }}>
          기본 정보
        </Typography.Title>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          System의 이름, 사용 범위와 담당자를 관리합니다.
        </Typography.Text>
      </div>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
        <Card styles={{ body: { padding: 20 } }} style={{ flex: "1 1 520px", maxWidth: 900 }}>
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
              help={groupEmptied ? "System Group을 선택하거나 새 이름을 입력하세요." : undefined}
              extra="System 목록에서 묶어 볼 이름입니다. Input을 묶는 Group과는 별개입니다."
              style={{ gridColumn: "span 2" }}
            >
              <SystemGroupInput
                id="basic-group"
                groups={lookups.data?.systemGroups ?? []}
                value={systemGroup}
                onChange={setGroup}
                placeholder="기존 Group 선택 또는 새 이름 입력"
              />
            </Form.Item>
            <Form.Item label="System 이름" htmlFor="basic-name">
              <Input id="basic-name" value={systemName} onChange={(e) => setName(e.target.value)} />
            </Form.Item>
            <Form.Item
              label={<CodeLabel code={system.systemCode} />}
              htmlFor="basic-code"
              extra="System 생성 시 정한 Code · 변경할 수 없습니다"
            >
              <Input id="basic-code" className="mono" value={system.systemCode} disabled />
            </Form.Item>
            <Form.Item
              label="사용 단위 · Scope"
              extra="Registration이 생기면 Scope를 바꿀 수 없습니다."
              style={{ gridColumn: "span 2" }}
            >
              <ScopeCards value={scope} onChange={setScope} />
            </Form.Item>
            <Form.Item
              label="설명 · 선택"
              htmlFor="basic-desc"
              extra="System 추가 화면의 표에 표시됩니다"
              style={{ gridColumn: "span 2" }}
            >
              <Input.TextArea
                id="basic-desc"
                placeholder="어떤 용도로 사용하는 System인지 적어 주세요."
                value={description}
                autoSize={{ minRows: 2 }}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Form.Item>
            <Form.Item
              label="System 사용"
              extra="기본 정보 저장 후 적용됩니다. 사용 중지하면 신규 System 추가만 막고 기존 Registration은 유지됩니다."
              style={{ gridColumn: "span 2" }}
            >
              <Switch aria-label="System 사용" checked={use} onChange={setUse} />
            </Form.Item>
            <Form.Item
              label="담당자 · Knox ID"
              htmlFor="basic-owners"
              extra="알람·상태 체크 메일을 받습니다 · 입력한 ID 그대로 저장됩니다"
              style={{ gridColumn: "span 2" }}
            >
              <OwnerInput
                id="basic-owners"
                value={owners}
                known={system.owners}
                onChange={setOwners}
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
              {dirty ? (
                <Typography.Text style={{ fontSize: 12, color: C.incText }}>
                  <ClockCircleOutlined /> 기본 정보 변경 · 저장 안 됨
                </Typography.Text>
              ) : (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  <CheckCircleOutlined /> 기본 정보 저장됨
                </Typography.Text>
              )}
              <span style={{ flexGrow: 1 }} />
              <Button
                type="primary"
                loading={save.isPending}
                disabled={groupEmptied}
                onClick={() => save.mutate()}
              >
                기본 정보 저장
              </Button>
            </div>
          </Form>
        </Card>
        <div
          style={{
            flex: "0 1 280px",
            padding: "12px 14px",
            borderRadius: 7,
            background: C.primarySoft,
            fontSize: 12,
          }}
        >
          <div style={{ fontWeight: 600 }}>
            {published ? "입력 폼을 확인하려면" : "다음은 입력 정의입니다"}
          </div>
          <div style={{ margin: "4px 0 10px" }}>
            {published
              ? "발행한 Input과 입력 화면은 입력 정의 탭에서 확인할 수 있습니다."
              : "기본 정보가 준비됐어요. 입력 정의 탭에서 사용자에게 받을 Input을 추가하세요."}
          </div>
          {!published && <Button onClick={onGoInputs}>입력 정의로 이동 →</Button>}
        </div>
      </div>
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
