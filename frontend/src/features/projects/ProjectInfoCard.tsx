import { useMutation } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import { useState } from "react";
import { Link } from "react-router";
import { ApiError, apiFetch } from "../../api/client";
import type { Lookups, ProjectCard } from "../../api/types";
import { TeamsAliasesDialog } from "./TeamsAliasesDialog";

// Compared/resynced ERP fields (spec.md → Project 허브).
const FIELD_LABEL: Record<string, string> = {
  projectName: "Project 이름",
  plmCode: "PLM 코드",
  plmName: "PLM 이름",
  productType: "Product Type",
  boiCode: "BOI 코드",
};

type Props = {
  card: ProjectCard;
  lookups: Lookups;
  onChanged: () => void;
  onDeleted: () => void;
};
type Dialog = "resync" | "edit" | "code" | "teams" | null;

// S3 → Project 정보 카드: values, "전사 값과 다름", edit, code change, teams, close, delete.
export function ProjectInfoCard({ card, lookups, onChanged, onDeleted }: Props) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const done = () => {
    setDialog(null);
    onChanged();
  };
  const productType = (code: string | null) =>
    lookups.productTypes.find((t) => t.code === code)?.name ?? code;
  const teamName = (code: string) => lookups.teams.find((t) => t.code === code)?.name ?? code;

  const setStatus = useMutation({
    mutationFn: (status: string) =>
      apiFetch(`/projects/${card.id}`, { method: "PATCH", body: { status } }),
    onSuccess: onChanged,
  });
  const remove = useMutation({
    mutationFn: () => apiFetch(`/projects/${card.id}`, { method: "DELETE" }),
    onSuccess: onDeleted,
  });

  const closed = card.status === "CLOSED";
  return (
    <Card
      size="small"
      title={
        <Space wrap>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {card.displayName}
          </Typography.Title>
          {card.displayName !== card.name && (
            <Typography.Text type="secondary">공통명 {card.name}</Typography.Text>
          )}
          <Tag>{card.code}</Tag>
          <Tag color={card.source === "ERP" ? "blue" : "default"}>
            {card.source === "ERP" ? "전사" : "LOCAL"}
          </Tag>
          {closed && <Tag>종료</Tag>}
          {card.erpDiff.length > 0 && <Tag color="orange">전사 값과 다름</Tag>}
        </Space>
      }
      extra={
        <Space wrap>
          {card.erpDiff.length > 0 && (
            <Button onClick={() => setDialog("resync")}>비교 · 재동기화</Button>
          )}
          <Button onClick={() => setDialog("edit")}>수정</Button>
          <Button onClick={() => setDialog("code")}>코드 변경</Button>
          <Button onClick={() => setDialog("teams")}>관련 팀 · 팀별 과제명</Button>
          <Button onClick={() => setStatus.mutate(closed ? "ONGOING" : "CLOSED")}>
            {closed ? "진행으로 전환" : "종료로 전환"}
          </Button>
          <Popconfirm
            title="Project를 삭제할까요?"
            description="Revision, 관련 팀, 팀별 과제명도 함께 지워집니다."
            okText="삭제"
            cancelText="취소"
            onConfirm={() => remove.mutate()}
          >
            <Button danger>Project 삭제</Button>
          </Popconfirm>
        </Space>
      }
    >
      <Descriptions size="small" column={3}>
        <Descriptions.Item label="Product Type">{productType(card.productType)}</Descriptions.Item>
        <Descriptions.Item label="PLM 코드">{card.plmCode}</Descriptions.Item>
        <Descriptions.Item label="PLM 이름">{card.plmName}</Descriptions.Item>
        <Descriptions.Item label="BOI 코드">{card.boiCode}</Descriptions.Item>
        <Descriptions.Item label="관련 팀">{card.teams.map(teamName).join(", ")}</Descriptions.Item>
        {card.attrs.map((a) => (
          <Descriptions.Item key={a.key} label={a.label}>
            {a.value}
          </Descriptions.Item>
        ))}
      </Descriptions>
      {dialog === "resync" && <ResyncDialog card={card} onDone={done} onCancel={close} />}
      {dialog === "edit" && (
        <EditDialog card={card} lookups={lookups} onDone={done} onCancel={close} />
      )}
      {dialog === "code" && <CodeDialog card={card} onDone={done} onCancel={close} />}
      {dialog === "teams" && (
        <TeamsAliasesDialog card={card} lookups={lookups} onSaved={done} onCancel={close} />
      )}
    </Card>
  );
}

type DialogProps = { card: ProjectCard; onDone: () => void; onCancel: () => void };

function ResyncDialog({ card, onDone, onCancel }: DialogProps) {
  const [fields, setFields] = useState<string[]>([]);
  const resync = useMutation({
    mutationFn: () => apiFetch(`/projects/${card.id}/resync`, { method: "POST", body: { fields } }),
    onSuccess: onDone,
  });
  return (
    <Modal
      open
      width={640}
      title="전사 값과 비교"
      okText="재동기화"
      cancelText="취소"
      okButtonProps={{ disabled: fields.length === 0, loading: resync.isPending }}
      onOk={() => resync.mutate()}
      onCancel={onCancel}
    >
      <Typography.Paragraph type="secondary">
        고른 필드만 전사 값으로 바꿉니다. 나머지는 우리 값을 유지합니다.
      </Typography.Paragraph>
      <Table
        rowKey="field"
        size="small"
        pagination={false}
        dataSource={card.erpDiff}
        columns={[
          {
            title: "",
            render: (_, d) => (
              <Checkbox
                aria-label={FIELD_LABEL[d.field] ?? d.field}
                checked={fields.includes(d.field)}
                onChange={(e) =>
                  setFields((fs) =>
                    e.target.checked ? [...fs, d.field] : fs.filter((f) => f !== d.field),
                  )
                }
              />
            ),
          },
          { title: "필드", render: (_, d) => FIELD_LABEL[d.field] ?? d.field },
          { title: "우리 값", dataIndex: "ours" },
          { title: "전사 값", dataIndex: "erp" },
        ]}
      />
    </Modal>
  );
}

function EditDialog({ card, lookups, onDone, onCancel }: DialogProps & { lookups: Lookups }) {
  const [v, setV] = useState({
    name: card.name,
    productType: card.productType,
    plmCode: card.plmCode,
    plmName: card.plmName,
    boiCode: card.boiCode,
  });
  const [attrs, setAttrs] = useState<Record<string, string>>(
    Object.fromEntries(card.attrs.map((a) => [a.key, a.value ?? ""])),
  );
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }));
  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/projects/${card.id}`, {
        method: "PATCH",
        body: {
          ...v,
          attrs: Object.fromEntries(Object.entries(attrs).map(([k, x]) => [k, x.trim() || null])),
        },
      }),
    onSuccess: onDone,
  });
  return (
    <Modal
      open
      title="Project 정보 수정"
      okText="저장"
      cancelText="취소"
      okButtonProps={{ loading: save.isPending, disabled: !v.name.trim() }}
      onOk={() => save.mutate()}
      onCancel={onCancel}
    >
      <Form layout="vertical">
        <Form.Item label="Project 이름" htmlFor="e-name">
          <Input id="e-name" value={v.name} onChange={(e) => set({ name: e.target.value })} />
        </Form.Item>
        <Form.Item label="Product Type" htmlFor="e-ptype">
          <Select
            id="e-ptype"
            allowClear
            value={v.productType ?? undefined}
            onChange={(x) => set({ productType: x ?? null })}
            options={lookups.productTypes.map((t) => ({ value: t.code, label: t.name }))}
          />
        </Form.Item>
        <Form.Item label="PLM 코드" htmlFor="e-plm-code">
          <Input
            id="e-plm-code"
            value={v.plmCode ?? ""}
            onChange={(e) => set({ plmCode: e.target.value || null })}
          />
        </Form.Item>
        <Form.Item label="PLM 이름" htmlFor="e-plm-name">
          <Input
            id="e-plm-name"
            value={v.plmName ?? ""}
            onChange={(e) => set({ plmName: e.target.value || null })}
          />
        </Form.Item>
        <Form.Item label="BOI 코드" htmlFor="e-boi">
          <Input
            id="e-boi"
            value={v.boiCode ?? ""}
            onChange={(e) => set({ boiCode: e.target.value || null })}
          />
        </Form.Item>
        {card.attrs.map((a) => (
          <Form.Item key={a.key} label={a.label} htmlFor={`e-attr-${a.key}`}>
            <Input
              id={`e-attr-${a.key}`}
              value={attrs[a.key] ?? ""}
              onChange={(e) => setAttrs((x) => ({ ...x, [a.key]: e.target.value }))}
            />
          </Form.Item>
        ))}
      </Form>
    </Modal>
  );
}

function CodeDialog({ card, onDone, onCancel }: DialogProps) {
  const [code, setCode] = useState(card.code);
  const [inUse, setInUse] = useState<string | null>(null);
  const change = useMutation({
    meta: { silent: true },
    mutationFn: () => apiFetch(`/projects/${card.id}/code`, { method: "PATCH", body: { code } }),
    onSuccess: onDone,
    onError: (e) => {
      const f = e instanceof ApiError ? e.fields.find((x) => x.reason === "IN_USE") : undefined;
      setInUse(f?.detail ?? null);
    },
  });
  return (
    <Modal
      open
      title="Project Code 변경"
      okText="변경"
      cancelText="취소"
      okButtonProps={{ loading: change.isPending, disabled: !code.trim() || code === card.code }}
      onOk={() => change.mutate()}
      onCancel={onCancel}
    >
      <Typography.Paragraph type="secondary">
        전사에 있는 코드로 바꾸면 전사 Project와 연결되고, 값은 그대로 둔 채 차이를 보여줍니다. 변경
        이력이 남습니다.
      </Typography.Paragraph>
      <Form layout="vertical">
        <Form.Item label="새 Project Code" htmlFor="new-code">
          <Input id="new-code" value={code} onChange={(e) => setCode(e.target.value)} />
        </Form.Item>
      </Form>
      {inUse && (
        <Alert
          type="error"
          showIcon
          message="이미 다른 Project가 쓰는 코드입니다"
          description={<Link to={`/projects/${inUse}`}>그 Project 열기</Link>}
        />
      )}
      {change.isError && !inUse && <Alert type="error" showIcon message={change.error.message} />}
    </Modal>
  );
}
