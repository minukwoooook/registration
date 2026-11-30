import { MoreOutlined } from "@ant-design/icons";
import { useMutation } from "@tanstack/react-query";
import { Button, Dropdown, Form, Input, Modal } from "antd";
import { useState, type ReactNode } from "react";
import { apiFetch } from "../../api/client";
import type { HubMatrixRow, Revision } from "../../api/types";
import { C } from "../../app/theme";
import { HubSystemTable } from "./HubSystemTable";
import { removesRegistrations } from "./hubRows";

type Props = {
  revisions: Revision[];
  onChanged: () => void;
  /** System rows of the matrix; each cell is drawn by `renderCell`. */
  rows?: HubMatrixRow[];
  renderCell?: (row: HubMatrixRow, revision: Revision) => ReactNode;
  /** revisionId → Registrations its delete removes (all of them, not only the found rows). */
  registrationCounts?: Record<number, number>;
  /** Replaces the empty notice, e.g. when [System 찾기] finds nothing. */
  empty?: ReactNode;
  scroll?: { id: string; label: string; describedBy: string };
};
const monthDay = (iso: string | null | undefined) => (iso ? iso.slice(5) : "");

// The S3 System × Revision table. Column headers show name and ERP milestones with the header
// menu ([이름 변경] [삭제]). Revisions are added from the hub's top button. The default support
// end is the Project's PRA Date, so a Revision has no date of its own (ADR-0028).
export function RevisionHeaders({
  revisions,
  onChanged,
  rows = [],
  renderCell,
  registrationCounts = {},
  empty,
  scroll,
}: Props) {
  const [editing, setEditing] = useState<Revision | null>(null);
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
      title: `Delete ${r.name}?`,
      content: removesRegistrations(registrationCounts[r.id] ?? 0) || undefined,
      okText: "Delete",
      okButtonProps: { danger: true },
      cancelText: "Cancel",
      onOk: () => remove.mutateAsync(r.id),
    });
  const byId = new Map(revisions.map((r) => [String(r.id), r]));

  return (
    <>
      <HubSystemTable
        rows={rows}
        renderCell={(row, key) => renderCell?.(row, byId.get(key)!)}
        scroll={scroll}
        empty={
          empty ??
          (revisions.length === 0
            ? "No Revisions yet · Add one with [+ Add Revision] before adding per-Revision Systems"
            : "No per-Revision Systems yet · Add them with [+ Add System]")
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
                      { key: "rename", label: "Rename" },
                      { key: "delete", label: "Delete", danger: true },
                    ],
                    onClick: ({ key }) => (key === "delete" ? confirmDelete(r) : setEditing(r)),
                  }}
                >
                  <Button
                    size="small"
                    type="text"
                    icon={<MoreOutlined />}
                    aria-label={`${r.name} menu`}
                  />
                </Dropdown>
              </div>
              {r.milestones.length > 0 && (
                <div style={{ fontWeight: 400, color: C.muted }}>
                  {r.milestones.map((m) => `${m.code} ${monthDay(m.date)}`).join(" · ")}
                </div>
              )}
            </div>
          ),
        }))}
      />
      {editing && (
        <RenameDialog revision={editing} onDone={done} onCancel={() => setEditing(null)} />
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
      title="Rename Revision"
      okText="Save"
      cancelText="Cancel"
      okButtonProps={{ disabled: !name.trim(), loading: save.isPending }}
      onOk={() => save.mutate()}
      onCancel={onCancel}
    >
      <Form layout="vertical">
        <Form.Item
          label="Revision name"
          htmlFor="rename-rev"
          extra="This change is recorded in history"
        >
          <Input id="rename-rev" value={name} onChange={(e) => setName(e.target.value)} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
