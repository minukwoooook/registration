import { MoreOutlined } from "@ant-design/icons";
import { useMutation } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Dropdown,
  Form,
  Input,
  Modal,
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
import { C, TITLE } from "../../app/theme";
import { TeamsAliasesDialog } from "./TeamsAliasesDialog";

// Compared/resynced ERP fields (spec.md → Project 허브).
const FIELD_LABEL: Record<string, string> = {
  plmName: "PLM Project Name",
  productType: "Product Type",
  plmProjectCode: "PLM Project Code",
  praDate: "PRA Date",
};

type ErpField = "productType" | "plmName" | "plmProjectCode" | "plmCode";

// A linked ERP Project takes these from its ERP row, so they are locked where the row has a value
// (ADR-0027). The row's value is ours unless erpDiff says otherwise; the PLM code is the link.
const lockedInEdit = (card: ProjectCard, f: ErpField) => {
  if (card.source !== "ERP" || card.erpRowMissing) return false;
  const d = card.erpDiff.find((x) => x.field === f);
  return d ? d.erp != null : !!card[f];
};

type Props = {
  card: ProjectCard;
  lookups: Lookups;
  /** Related Teams and Team Aliases are edited by ADMIN only; a PM sees just the values. */
  canManageTeams: boolean;
  onChanged: () => void;
  onDeleted: () => void;
};
type Dialog = "resync" | "edit" | "code" | "teams" | null;

// S3 → Project 정보 카드: values, "전사 값과 다름", edit, code change, teams, close, delete.
export function ProjectInfoCard({ card, lookups, canManageTeams, onChanged, onDeleted }: Props) {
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
  const confirmDelete = () =>
    Modal.confirm({
      title: "Project를 삭제할까요?",
      content: "Revision, 관련 팀, 팀별 과제명도 함께 지워집니다.",
      okText: "삭제",
      okButtonProps: { danger: true },
      cancelText: "취소",
      onOk: () => remove.mutateAsync(),
    });
  const manage = canManageTeams && (
    <Button
      type="link"
      size="small"
      style={{ padding: 0, height: "auto" }}
      onClick={() => setDialog("teams")}
    >
      관리
    </Button>
  );
  const strong = (v: string | null) => (
    <b className="mono" style={{ color: C.text }}>
      {v ?? "─"}
    </b>
  );

  return (
    <Card size="small" styles={{ body: { padding: "16px 20px" } }}>
      <Space orientation="vertical" size={8} style={{ width: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div>
            <Typography.Title level={1} style={TITLE}>
              {card.plmName ?? card.displayName}
            </Typography.Title>
            {card.plmName && (
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                {card.name}
              </Typography.Text>
            )}
          </div>
          <span className="mono" style={{ color: C.muted }}>
            {card.code}
          </span>
          {card.productType && <Tag variant="filled">{productType(card.productType)}</Tag>}
          {card.source === "LOCAL" && <Tag variant="filled">LOCAL</Tag>}
          <Pill closed={closed} />
          {card.closeSuggested && (
            <span
              title="PRA Date가 지났습니다"
              style={{
                display: "inline-flex",
                alignItems: "center",
                height: 22,
                padding: "0 8px",
                borderRadius: 11,
                fontSize: 12,
                border: `1px dashed ${C.offLine}`,
                color: C.textSub,
              }}
            >
              종료 제안
            </span>
          )}
          <span style={{ flexGrow: 1 }} />
          {/* The ERP row is found by our PLM code (ADR-0025); without it nothing is compared. */}
          {card.erpRowMissing && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              전사에서 PLM Functional Project Code를 찾을 수 없음 · 편집에서 고치면 비교합니다
            </Typography.Text>
          )}
          {card.erpDiff.length > 0 && (
            <>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  height: 22,
                  padding: "0 8px",
                  borderRadius: 11,
                  fontSize: 12,
                  fontWeight: 700,
                  border: `1.5px solid ${C.warn}`,
                  color: C.incText,
                }}
              >
                전사 값과 다름 {card.erpDiff.length}
              </span>
              <Button size="small" onClick={() => setDialog("resync")}>
                비교·재동기화
              </Button>
            </>
          )}
          <Button size="small" onClick={() => setDialog("edit")}>
            편집
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                { key: "code", label: "코드 변경" },
                { key: "status", label: closed ? "진행으로 전환" : "종료로 전환" },
                { type: "divider" },
                { key: "delete", label: "Project 삭제", danger: true },
              ],
              onClick: ({ key }) =>
                key === "code"
                  ? setDialog("code")
                  : key === "status"
                    ? setStatus.mutate(closed ? "ONGOING" : "CLOSED")
                    : confirmDelete(),
            }}
          >
            <Button size="small" icon={<MoreOutlined />} aria-label="Project 메뉴" />
          </Dropdown>
        </div>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 12, color: C.muted }}>
          <span>PLM Project Code {strong(card.plmProjectCode)}</span>
          <span>PLM Functional Project Code {strong(card.plmCode)}</span>
          {/* The default support end of every Registration (ADR-0028). */}
          <span>
            PRA Date{" "}
            {card.praDate ? strong(card.praDate) : <b style={{ color: C.warn }}>PRA 미정</b>}
          </span>
          <span>
            관련 팀: {card.teams.map(teamName).join(", ") || "없음"} {manage}
          </span>
          <span>
            팀별 과제명:{" "}
            {card.aliases.map((a) => `${teamName(a.teamCode)} → ${a.alias}`).join(", ") || "없음"}{" "}
            {manage}
          </span>
          {card.attrs.map((a) => (
            <span key={a.key}>
              {a.label} <b style={{ color: C.text }}>{a.value}</b>
            </span>
          ))}
        </div>
      </Space>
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

function Pill({ closed }: { closed: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: 22,
        padding: "0 8px",
        borderRadius: 11,
        fontSize: 12,
        fontWeight: 500,
        ...(closed
          ? { background: C.doneBg, color: C.doneText }
          : { background: C.primary, color: "#fff" }),
      }}
    >
      {closed ? "종료" : "진행 중"}
    </span>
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
          { title: "전사 값", render: (_, d) => d.erp ?? "(없음)" },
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
    plmProjectCode: card.plmProjectCode,
    praDate: card.praDate,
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
      okButtonProps={{ loading: save.isPending, disabled: !v.name.trim() || !v.praDate }}
      onOk={() => save.mutate()}
      onCancel={onCancel}
    >
      <Form layout="vertical">
        <Form.Item label="Product Type" htmlFor="e-ptype">
          <Select
            id="e-ptype"
            allowClear
            disabled={lockedInEdit(card, "productType")}
            value={v.productType ?? undefined}
            onChange={(x) => set({ productType: x ?? null })}
            options={lookups.productTypes.map((t) => ({ value: t.code, label: t.name }))}
          />
        </Form.Item>
        <Form.Item label="PLM Project Name" htmlFor="e-plm-name">
          <Input
            id="e-plm-name"
            value={v.plmName ?? ""}
            disabled={lockedInEdit(card, "plmName")}
            onChange={(e) => set({ plmName: e.target.value || null })}
          />
        </Form.Item>
        <Form.Item label="PLM Project Code" htmlFor="e-plm-project-code">
          <Input
            id="e-plm-project-code"
            value={v.plmProjectCode ?? ""}
            disabled={lockedInEdit(card, "plmProjectCode")}
            onChange={(e) => set({ plmProjectCode: e.target.value || null })}
          />
        </Form.Item>
        <Form.Item label="Project NickName" htmlFor="e-name" required>
          <Input id="e-name" value={v.name} onChange={(e) => set({ name: e.target.value })} />
        </Form.Item>
        <Form.Item label="PLM Functional Project Code" htmlFor="e-plm-code">
          <Input
            id="e-plm-code"
            value={v.plmCode ?? ""}
            disabled={lockedInEdit(card, "plmCode")}
            onChange={(e) => set({ plmCode: e.target.value || null })}
          />
        </Form.Item>
        <Form.Item
          label="PRA Date"
          htmlFor="e-pra-date"
          required
          extra="지원 기간의 기본 종료일입니다"
        >
          <Input
            id="e-pra-date"
            type="date"
            style={{ width: 180 }}
            value={v.praDate ?? ""}
            onChange={(e) => set({ praDate: e.target.value || null })}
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
      <Typography.Paragraph type="secondary">변경 이력이 남습니다.</Typography.Paragraph>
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
