import { MoreOutlined } from "@ant-design/icons";
import { useMutation } from "@tanstack/react-query";
import { Button, Checkbox, Dropdown, Form, Input, Modal } from "antd";
import { useState, type ReactNode } from "react";
import { apiFetch } from "../../api/client";
import type { HubMatrixRow, Revision } from "../../api/types";
import { C } from "../../app/theme";
import { HubSystemTable } from "./HubSystemTable";

type Props = {
  revisions: Revision[];
  onChanged: () => void;
  /** System rows of the matrix; each cell is drawn by `renderCell`. */
  rows?: HubMatrixRow[];
  renderCell?: (row: HubMatrixRow, revision: Revision) => ReactNode;
};
type Editing = { kind: "rename" | "mto"; revision: Revision } | null;

const monthDay = (iso: string | null | undefined) => (iso ? iso.slice(5) : "");
const short = (iso: string) => iso.slice(2);

// The S3 System × Revision table. Column headers show name, MTO and ERP milestones with the
// header menu ([이름 변경] [MTO 수정] [삭제]). Revisions are added from the hub's top button.
export function RevisionHeaders({ revisions, onChanged, rows = [], renderCell }: Props) {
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
  const byId = new Map(revisions.map((r) => [String(r.id), r]));

  return (
    <>
      <HubSystemTable
        rows={rows}
        renderCell={(row, key) => renderCell?.(row, byId.get(key)!)}
        empty={
          revisions.length === 0
            ? "아직 Revision이 없습니다 · Revision별 System은 먼저 [+ Revision 추가]로 Revision을 추가한 뒤 등록하세요"
            : "Revision별로 등록된 System이 없습니다 · [+ System 추가]에서 추가하세요"
        }
        columns={revisions.map((r) => ({
          key: String(r.id),
          title: (
            <div data-revision>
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
            </div>
          ),
        }))}
      />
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
