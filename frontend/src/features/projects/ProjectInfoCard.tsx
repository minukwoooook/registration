import { InfoCircleOutlined, MoreOutlined } from "@ant-design/icons";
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
  Tooltip,
  Typography,
} from "antd";
import { useState } from "react";
import { Link } from "react-router";
import { ApiError, apiFetch } from "../../api/client";
import type { Lookups, ProjectCard } from "../../api/types";
import { C, TITLE } from "../../app/theme";
import { removesRegistrations } from "./hubRows";
import { CODE_TOOLTIP, PLACEHOLDER } from "./fieldHints";

// Compared/resynced ERP fields (spec.md → Project 허브).
const FIELD_LABEL: Record<string, string> = {
  plmName: "PLM Project Name",
  productType: "Product Type",
  praDate: "PRA Date",
};

// The default support end of a Registration (CONTEXT: 지원 기간, screens.md → S3).
const PRA_HELP =
  "Systems without their own end date use this Project's PRA Date as their support end. After that date they change to Support ended.";

type ErpField = "productType" | "plmName" | "plmCode";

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
  /** Registrations the delete removes with the Project (common and per Revision). */
  registrationCount: number;
  onChanged: () => void;
  onDeleted: () => void;
};
type Dialog = "resync" | "edit" | null;

// S3 → Project 정보 카드: values, "전사 값과 다름", edit (with the Project Code), close, delete.
export function ProjectInfoCard({ card, lookups, registrationCount, onChanged, onDeleted }: Props) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const done = () => {
    setDialog(null);
    onChanged();
  };
  const productType = (code: string | null) =>
    lookups.productTypes.find((t) => t.code === code)?.name ?? code;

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
      title: "Delete this Project?",
      content: [
        "Its Revisions, related teams and team aliases are deleted too.",
        removesRegistrations(registrationCount),
      ]
        .filter(Boolean)
        .join(" "),
      okText: "Delete",
      okButtonProps: { danger: true },
      cancelText: "Cancel",
      onOk: () => remove.mutateAsync(),
    });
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
            {/* The code: Projects may share a PLM Project, and a LOCAL one has no PLM name
                (ADR-0048). */}
            <Typography.Title level={1} style={TITLE}>
              {card.code}
            </Typography.Title>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {card.name}
            </Typography.Text>
          </div>
          {card.productType && <Tag variant="filled">{productType(card.productType)}</Tag>}
          {card.source === "LOCAL" && <Tag variant="filled">LOCAL</Tag>}
          <Pill closed={closed} />
          {card.closeSuggested && (
            <span
              title="The PRA Date has passed"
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
              Close this Project?
            </span>
          )}
          <span style={{ flexGrow: 1 }} />
          {/* The ERP row is found by our PLM code (ADR-0025); without it nothing is compared. */}
          {card.erpRowMissing && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              PLM Project Code not found in PLM · Fix it in Edit to compare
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
                Differs from PLM: {card.erpDiff.length}
              </span>
              <Button size="small" onClick={() => setDialog("resync")}>
                Compare &amp; resync
              </Button>
            </>
          )}
          <Button size="small" onClick={() => setDialog("edit")}>
            Edit
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                { key: "status", label: closed ? "Mark as ongoing" : "Mark as closed" },
                { type: "divider" },
                { key: "delete", label: "Delete Project", danger: true },
              ],
              onClick: ({ key }) =>
                key === "status"
                  ? setStatus.mutate(closed ? "ONGOING" : "CLOSED")
                  : confirmDelete(),
            }}
          >
            <Button size="small" icon={<MoreOutlined />} aria-label="Project menu" />
          </Dropdown>
        </div>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 12, color: C.muted }}>
          <span>
            PLM Project Name <b style={{ color: C.text }}>{card.plmName ?? "─"}</b>
          </span>
          <span>PLM Project Code {strong(card.plmCode)}</span>
          {/* The default support end of every Registration (ADR-0028). */}
          <span>
            PRA Date{" "}
            {card.praDate ? strong(card.praDate) : <b style={{ color: C.warn }}>PRA not set</b>}
            <Tooltip title={PRA_HELP}>
              <Button
                type="text"
                size="small"
                aria-label="About PRA Date"
                icon={<InfoCircleOutlined />}
                style={{ marginLeft: 2, width: 18, height: 18, color: C.muted }}
              />
            </Tooltip>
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
      {closed ? "Closed" : "Ongoing"}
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
      title="Compare with PLM"
      okText="Update from PLM"
      cancelText="Cancel"
      okButtonProps={{ disabled: fields.length === 0, loading: resync.isPending }}
      onOk={() => resync.mutate()}
      onCancel={onCancel}
    >
      <Typography.Paragraph type="secondary">
        Only the fields you select are replaced with PLM values. The rest keep their current values.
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
          { title: "Field", render: (_, d) => FIELD_LABEL[d.field] ?? d.field },
          { title: "Current value", dataIndex: "ours" },
          { title: "PLM value", render: (_, d) => d.erp ?? "(none)" },
        ]}
      />
    </Modal>
  );
}

function EditDialog({ card, lookups, onDone, onCancel }: DialogProps & { lookups: Lookups }) {
  const [code, setCode] = useState(card.code);
  const [inUse, setInUse] = useState<string | null>(null);
  const [v, setV] = useState({
    name: card.name,
    productType: card.productType,
    plmCode: card.plmCode,
    plmName: card.plmName,
    praDate: card.praDate,
  });
  const [attrs, setAttrs] = useState<Record<string, string>>(
    Object.fromEntries(card.attrs.map((a) => [a.key, a.value ?? ""])),
  );
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }));
  const save = useMutation({
    meta: { silent: true },
    // The code is checked first, with the new NickName: a code + NickName pair another Project
    // uses saves nothing (ADR-0044).
    mutationFn: async () => {
      if (code.trim() !== card.code) {
        await apiFetch(`/projects/${card.id}/code`, {
          method: "PATCH",
          body: { code, name: v.name },
        });
      }
      return apiFetch(`/projects/${card.id}`, {
        method: "PATCH",
        body: {
          ...v,
          attrs: Object.fromEntries(Object.entries(attrs).map(([k, x]) => [k, x.trim() || null])),
        },
      });
    },
    onMutate: () => setInUse(null),
    onSuccess: onDone,
    onError: (e) => {
      const f = e instanceof ApiError ? e.fields.find((x) => x.reason === "IN_USE") : undefined;
      setInUse(f?.detail ?? null);
    },
  });
  return (
    <Modal
      open
      title="Edit Project details"
      okText="Save"
      cancelText="Cancel"
      okButtonProps={{
        loading: save.isPending,
        disabled: !v.name.trim() || !code.trim() || !v.praDate,
      }}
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
            placeholder={PLACEHOLDER.plmName}
            value={v.plmName ?? ""}
            disabled={lockedInEdit(card, "plmName")}
            onChange={(e) => set({ plmName: e.target.value || null })}
          />
        </Form.Item>
        <Form.Item label="PLM Project Code" htmlFor="e-plm-code">
          <Input
            id="e-plm-code"
            placeholder={PLACEHOLDER.plmCode}
            value={v.plmCode ?? ""}
            disabled={lockedInEdit(card, "plmCode")}
            onChange={(e) => set({ plmCode: e.target.value || null })}
          />
        </Form.Item>
        <Form.Item label="Project NickName" htmlFor="e-name" required>
          <Input
            id="e-name"
            placeholder={PLACEHOLDER.name}
            value={v.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        </Form.Item>
        <Form.Item
          label="Project Code"
          htmlFor="e-code"
          required
          tooltip={CODE_TOOLTIP}
          extra="This change is recorded in history."
        >
          <Input
            id="e-code"
            placeholder={PLACEHOLDER.code}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </Form.Item>
        <Form.Item
          label="PRA Date"
          htmlFor="e-pra-date"
          required
          extra="Default end of the support period"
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
      {inUse && (
        <Alert
          type="error"
          showIcon
          message="Another Project already uses this Project Code and NickName"
          description={<Link to={`/projects/${inUse}`}>Open that Project</Link>}
        />
      )}
      {save.isError && !inUse && <Alert type="error" showIcon message={save.error.message} />}
    </Modal>
  );
}
