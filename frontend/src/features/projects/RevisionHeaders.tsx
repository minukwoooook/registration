import { MoreOutlined, PlusOutlined } from "@ant-design/icons";
import { useMutation } from "@tanstack/react-query";
import { Button, Checkbox, Dropdown, Form, Input, Modal } from "antd";
import { useState, type CSSProperties, type ReactNode } from "react";
import { apiFetch } from "../../api/client";
import type { HubMatrixRow, Revision } from "../../api/types";
import { C } from "../../app/theme";
import { RevisionAddDialog } from "./RevisionAddDialog";

type Props = {
  projectId: number;
  projectCode: string;
  source: string;
  revisions: Revision[];
  onChanged: () => void;
  /** System rows of the matrix; each cell is drawn by `renderCell`. */
  rows?: HubMatrixRow[];
  /** Recommended Systems registered in no Revision, under their own heading (canvas F3). */
  recommendedRows?: HubMatrixRow[];
  renderCell?: (row: HubMatrixRow, revision: Revision) => ReactNode;
};
type Editing = { kind: "rename" | "mto"; revision: Revision } | { kind: "add" } | null;

const monthDay = (iso: string | null | undefined) => (iso ? iso.slice(5) : "");
const short = (iso: string) => iso.slice(2);
const th: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: C.textSub,
  textAlign: "left",
  padding: "10px 12px",
  background: C.headBg,
  borderBottom: `1px solid ${C.line}`,
  verticalAlign: "top",
};
const td: CSSProperties = {
  padding: "9px 12px",
  borderBottom: `1px solid ${C.lineSoft}`,
  verticalAlign: "middle",
};

// The S3 System × Revision table. Column headers show name, MTO and ERP milestones with the
// header menu ([이름 변경] [MTO 수정] [삭제]); the last column is [+ Revision 추가].
export function RevisionHeaders({
  projectId,
  projectCode,
  source,
  revisions,
  onChanged,
  rows = [],
  recommendedRows = [],
  renderCell,
}: Props) {
  const [editing, setEditing] = useState<Editing>(null);
  const done = () => {
    setEditing(null);
    onChanged();
  };
  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/revisions/${id}`, { method: "DELETE" }),
    onSuccess: onChanged,
  });
  const confirmDelete = (r: Revision) =>
    Modal.confirm({
      title: `${r.name}을(를) 삭제할까요?`,
      okText: "삭제",
      okButtonProps: { danger: true },
      cancelText: "취소",
      onOk: () => remove.mutateAsync(r.id),
    });
  const systemRow = (row: HubMatrixRow, recommended = false) => (
    <tr key={row.systemId}>
      <td style={{ ...td, ...(recommended ? { background: "#fbfbfc" } : {}) }}>
        <b>{row.name}</b>
        {row.defaultSystem && (
          <span
            style={{
              marginLeft: 6,
              padding: "0 6px",
              borderRadius: 4,
              background: C.chipBg,
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            기본
          </span>
        )}
        {row.predecessors.length > 0 && (
          <span style={{ marginLeft: 6, color: C.muted }}>선행 {row.predecessors.join(", ")}</span>
        )}
      </td>
      {revisions.map((r) => (
        <td key={r.id} style={{ ...td, ...(recommended ? { background: "#fbfbfc" } : {}) }}>
          {renderCell?.(row, r)}
        </td>
      ))}
      <td style={td} />
    </tr>
  );

  return (
    <>
      <table
        style={{
          borderCollapse: "separate",
          borderSpacing: 0,
          width: "100%",
          background: "#fff",
          border: `1px solid ${C.line}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <thead>
          <tr>
            <th scope="col" style={{ ...th, width: 220 }}>
              System
            </th>
            {revisions.map((r) => (
              <th scope="col" key={r.id} data-revision style={th}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <span>{r.name}</span>
                  <Dropdown
                    trigger={["click"]}
                    menu={{
                      items: [
                        { key: "rename", label: "이름 변경" },
                        { key: "mto", label: "MTO 수정" },
                        { key: "delete", label: "삭제", danger: true },
                      ],
                      onClick: ({ key }) =>
                        key === "delete"
                          ? confirmDelete(r)
                          : setEditing({ kind: key as "rename" | "mto", revision: r }),
                    }}
                  >
                    <Button
                      size="small"
                      type="text"
                      icon={<MoreOutlined />}
                      aria-label={`${r.name} 메뉴`}
                    />
                  </Dropdown>
                </div>
                <div style={{ fontWeight: 400, color: r.mto ? C.muted : C.warn }}>
                  {[
                    r.mto ? `MTO ${short(r.mto)}` : "MTO 미정",
                    ...r.milestones.map((m) => `${m.code} ${monthDay(m.date)}`),
                  ].join(" · ")}
                </div>
              </th>
            ))}
            <th scope="col" style={{ ...th, width: 160 }}>
              <Button
                type="text"
                size="small"
                icon={<PlusOutlined />}
                aria-label="Revision 추가"
                style={{ color: C.primary }}
                onClick={() => setEditing({ kind: "add" })}
              >
                Revision 추가
              </Button>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => systemRow(row))}
          {recommendedRows.length > 0 && (
            <tr>
              <td
                colSpan={revisions.length + 2}
                style={{ ...td, background: C.headBg, fontSize: 12, fontWeight: 600 }}
              >
                추천 · 아직 어느 Revision에도 없음
              </td>
            </tr>
          )}
          {recommendedRows.map((row) => systemRow(row, true))}
          {rows.length === 0 && recommendedRows.length === 0 && (
            <tr>
              <td colSpan={revisions.length + 2} style={{ ...td, color: C.muted }}>
                Revision별로 등록된 System이 없습니다 · [+ System 추가]에서 추가하세요
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {editing?.kind === "add" && (
        <RevisionAddDialog
          projectId={projectId}
          projectCode={projectCode}
          fromErp={source === "ERP"}
          onDone={done}
          onCancel={() => setEditing(null)}
        />
      )}
      {editing?.kind === "rename" && (
        <RenameDialog revision={editing.revision} onDone={done} onCancel={() => setEditing(null)} />
      )}
      {editing?.kind === "mto" && (
        <MtoDialog revision={editing.revision} onDone={done} onCancel={() => setEditing(null)} />
      )}
    </>
  );
}

function RenameDialog({
  revision,
  onDone,
  onCancel,
}: {
  revision: Revision;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(revision.name);
  const save = useMutation({
    mutationFn: () => apiFetch(`/revisions/${revision.id}`, { method: "PATCH", body: { name } }),
    onSuccess: onDone,
  });
  return (
    <Modal
      open
      title="Revision 이름 변경"
      okText="저장"
      cancelText="취소"
      okButtonProps={{ disabled: !name.trim(), loading: save.isPending }}
      onOk={() => save.mutate()}
      onCancel={onCancel}
    >
      <Form layout="vertical">
        <Form.Item label="Revision 이름" htmlFor="rename-rev" extra="변경 이력이 남습니다">
          <Input id="rename-rev" value={name} onChange={(e) => setName(e.target.value)} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

function MtoDialog({
  revision,
  onDone,
  onCancel,
}: {
  revision: Revision;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [mto, setMto] = useState(revision.mto ?? "");
  const [undecided, setUndecided] = useState(!revision.mto);
  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/revisions/${revision.id}`, {
        method: "PATCH",
        body: { mto: undecided ? null : mto },
      }),
    onSuccess: onDone,
  });
  return (
    <Modal
      open
      title={`${revision.name} MTO 수정`}
      okText="저장"
      cancelText="취소"
      okButtonProps={{ disabled: !undecided && !mto, loading: save.isPending }}
      onOk={() => save.mutate()}
      onCancel={onCancel}
    >
      <Form layout="vertical">
        <Form.Item label="MTO" htmlFor="mto-date">
          <Input
            id="mto-date"
            type="date"
            value={mto}
            disabled={undecided}
            onChange={(e) => setMto(e.target.value)}
          />
        </Form.Item>
        <Checkbox checked={undecided} onChange={(e) => setUndecided(e.target.checked)}>
          MTO 미정
        </Checkbox>
      </Form>
    </Modal>
  );
}
