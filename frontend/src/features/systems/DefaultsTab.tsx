import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  Checkbox,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
  Table,
  Typography,
} from "antd";
import { useState } from "react";
import { Link } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { AlarmRule, DefaultPtypes, SystemInfo } from "../../api/types";
import { C } from "../../app/theme";
import { ApplyExistingDialog } from "./ApplyExistingDialog";
import { TabIntro } from "./TabIntro";

const dayChip = {
  display: "inline-flex",
  alignItems: "center",
  height: 22,
  padding: "0 8px",
  borderRadius: 11,
  fontSize: 12,
  border: `1px solid ${C.primaryDashed}`,
  background: C.primarySoft,
  color: C.primary,
};

// S8 기본 적용 · 알람 탭 (canvas A6): the Product Types this System is a Default System of (saved
// at once), warnings for predecessors missing from those lists, [기존 진행 중 Project에 적용…]
// for this System, and the Milestone Alarm Rules with their next send.
export function DefaultsTab({ system }: { system: SystemInfo }) {
  const qc = useQueryClient();
  const lookups = useLookups();
  const key = ["admin", "default-ptypes", system.id];
  const ptypes = useQuery({
    queryKey: key,
    queryFn: () => apiFetch<DefaultPtypes>(`/admin/systems/${system.id}/default-ptypes`),
  });
  const save = useMutation({
    mutationFn: (productTypes: string[]) =>
      apiFetch<DefaultPtypes>(`/admin/systems/${system.id}/default-ptypes`, {
        method: "PUT",
        body: { productTypes },
      }),
    onSuccess: (data) => {
      qc.setQueryData(key, data);
      qc.invalidateQueries({ queryKey: ["admin", "default-ptypes"] });
    },
  });
  const [applying, setApplying] = useState(false);

  if (!ptypes.data || !lookups.data) return <Spin />;
  const names = Object.fromEntries(lookups.data.productTypes.map((p) => [p.code, p.name]));
  const name = (code: string) => names[code] ?? code;
  const checked = ptypes.data.productTypes;

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <TabIntro
        title="기본 적용 · 알람"
        desc="새 Project에 기본으로 추가할 System과 미리 알려 줄 시점을 정합니다."
        note="필요할 때 설정하는 별도 운영 규칙입니다. Input 정의의 발행 여부와 저장 범위가 다릅니다."
      />
      <Card size="small">
        <Space orientation="vertical" size={10} style={{ width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <b>기본 적용 Product Type</b>
            <Typography.Text type="secondary">
              체크한 Product Type의 Project(Project 공통) 또는 Revision(Revision별)이 생기면 자동
              등록
            </Typography.Text>
          </div>
          <Checkbox.Group
            value={checked}
            onChange={(v) => save.mutate(v as string[])}
            options={lookups.data.productTypes.map((p) => ({ value: p.code, label: p.name }))}
          />
          {ptypes.data.missingPredecessors.map((m) => (
            <div
              key={`${m.productType}-${m.systemId}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 14px",
                borderRadius: 6,
                background: "#f6f8fc",
                border: `1px dashed ${C.primaryDashed}`,
                fontSize: 12,
              }}
            >
              <span>
                선행 {m.systemName}가 {name(m.productType)} 기본 구성에 없습니다 —{" "}
                {name(m.productType)} Project에서 {system.systemName}만 자동 등록되고 {m.systemName}
                는 빠집니다
              </span>
              <span style={{ flexGrow: 1 }} />
              <Link
                to={`/admin/defaults?ptype=${m.productType}`}
                aria-label={`${name(m.productType)} 기본 구성 열기`}
              >
                기본 구성 열기
              </Link>
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              변경은 신규 Project·Revision부터 적용
            </Typography.Text>
            <Button size="small" disabled={!checked.length} onClick={() => setApplying(true)}>
              기존 진행 중 Project에 적용…
            </Button>
          </div>
        </Space>
      </Card>
      <AlarmRules system={system} productTypes={lookups.data.productTypes} name={name} />
      {applying && (
        <ApplyExistingDialog
          productTypes={checked.map((code) => ({ code, name: name(code) }))}
          systemIds={[system.id]}
          onApplied={() => qc.invalidateQueries({ queryKey: ["admin", "alarm-rules"] })}
          onClose={() => setApplying(false)}
        />
      )}
    </Space>
  );
}

function AlarmRules({
  system,
  productTypes,
  name,
}: {
  system: SystemInfo;
  productTypes: { code: string; name: string }[];
  name: (code: string) => string;
}) {
  const qc = useQueryClient();
  const key = ["admin", "alarm-rules", system.id];
  const rules = useQuery({
    queryKey: key,
    queryFn: () => apiFetch<AlarmRule[]>(`/admin/systems/${system.id}/alarm-rules`),
  });
  const remove = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/admin/systems/${system.id}/alarm-rules/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
  const [editing, setEditing] = useState<AlarmRule | "new" | null>(null);

  return (
    <Card size="small">
      <Space orientation="vertical" size={10} style={{ width: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <b>Milestone 알람 규칙</b>
          <Typography.Text type="secondary">
            Milestone 도래 전에 추가 전·입력 필요 건을 메일로 알림
          </Typography.Text>
          <span style={{ flexGrow: 1 }} />
          <Button size="small" onClick={() => setEditing("new")}>
            + 규칙
          </Button>
        </div>
        <Table<AlarmRule>
          rowKey="id"
          size="small"
          pagination={false}
          loading={rules.isPending}
          dataSource={rules.data ?? []}
          locale={{ emptyText: "알람 규칙이 없습니다" }}
          columns={[
            { title: "Product Type", key: "pt", render: (_, r) => name(r.productType) },
            { title: "Milestone", dataIndex: "milestone" },
            {
              title: "사전 알림 (D-N)",
              key: "days",
              render: (_, r) => (
                <Space size={6}>
                  {r.days.map((n) => (
                    <span key={n} style={dayChip}>
                      D-{n}
                    </span>
                  ))}
                </Space>
              ),
            },
            {
              title: "기준",
              key: "basis",
              render: () => (
                <Typography.Text type="secondary">
                  {system.scope === "PR" ? "PR: 해당 Revision" : "P: 가장 이른 Revision"}
                </Typography.Text>
              ),
            },
            {
              title: "다음 발송 예정",
              key: "next",
              render: (_, r) =>
                r.nextSend
                  ? `${r.nextSend.label} · ${r.nextSend.date.slice(5)} (D-${r.nextSend.daysBefore})`
                  : "─",
            },
            {
              key: "actions",
              width: 120,
              render: (_, r) => (
                <Space size={0}>
                  <Button type="link" size="small" onClick={() => setEditing(r)}>
                    편집
                  </Button>
                  <Popconfirm
                    title="이 알람 규칙을 삭제할까요?"
                    okText="삭제"
                    cancelText="취소"
                    onConfirm={() => remove.mutate(r.id)}
                  >
                    <Button type="link" size="small">
                      삭제
                    </Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          수신자: Project 생성자 · 그 Project에 System을 등록한 사람 · 이 System 담당자 · 등록이
          입력 필요를 벗어나면 중단 · Milestone 목록은 전사 DB에서 Product Type별로 조회
        </Typography.Text>
      </Space>
      {editing && (
        <RuleDialog
          systemId={system.id}
          rule={editing === "new" ? null : editing}
          productTypes={productTypes}
          onDone={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: key });
          }}
          onCancel={() => setEditing(null)}
        />
      )}
    </Card>
  );
}

type RuleForm = { productType?: string; milestone?: string; days: string };

function parseDays(text: string): number[] | null {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  const days = parts.map(Number);
  return parts.length && days.every((n) => Number.isInteger(n) && n > 0) ? days : null;
}

function RuleDialog({
  systemId,
  rule,
  productTypes,
  onDone,
  onCancel,
}: {
  systemId: number;
  rule: AlarmRule | null;
  productTypes: { code: string; name: string }[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const [form] = Form.useForm<RuleForm>();
  const productType = Form.useWatch("productType", form) ?? rule?.productType;
  const milestones = useQuery({
    queryKey: ["admin", "milestones", productType],
    enabled: !!productType,
    queryFn: () => apiFetch<string[]>(`/admin/product-types/${productType}/milestones`),
  });
  const save = useMutation({
    mutationFn: (v: RuleForm) =>
      apiFetch(`/admin/systems/${systemId}/alarm-rules${rule ? `/${rule.id}` : ""}`, {
        method: rule ? "PATCH" : "POST",
        body: { productType: v.productType, milestone: v.milestone, days: parseDays(v.days) },
      }),
    onSuccess: onDone,
  });
  return (
    <Modal
      open
      title={rule ? "알람 규칙 편집" : "알람 규칙 추가"}
      okText="저장"
      cancelText="취소"
      okButtonProps={{ loading: save.isPending }}
      onOk={() => form.validateFields().then((v) => save.mutate(v))}
      onCancel={onCancel}
    >
      <Form<RuleForm>
        form={form}
        layout="vertical"
        initialValues={{
          productType: rule?.productType,
          milestone: rule?.milestone,
          days: rule ? rule.days.join(", ") : "",
        }}
      >
        <Form.Item
          name="productType"
          label="Product Type"
          rules={[{ required: true, message: "Product Type을 고르세요" }]}
        >
          <Select
            options={productTypes.map((p) => ({ value: p.code, label: p.name, title: p.name }))}
            onChange={() => form.setFieldValue("milestone", undefined)}
          />
        </Form.Item>
        <Form.Item
          name="milestone"
          label="Milestone"
          rules={[{ required: true, message: "Milestone을 고르세요" }]}
        >
          <Select
            disabled={!productType}
            loading={milestones.isFetching}
            notFoundContent="전사 DB에 Milestone이 없습니다"
            options={(milestones.data ?? []).map((m) => ({ value: m, label: m, title: m }))}
          />
        </Form.Item>
        <Form.Item
          name="days"
          label="사전 알림 일수"
          extra="쉼표로 구분 (예: 30, 14, 7)"
          rules={[
            {
              validator: (_, v: string) =>
                parseDays(v ?? "")
                  ? Promise.resolve()
                  : Promise.reject(new Error("1 이상의 정수를 쉼표로 구분해 입력하세요")),
            },
          ]}
        >
          <Input />
        </Form.Item>
      </Form>
    </Modal>
  );
}
