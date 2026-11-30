import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Empty, Modal, Space, Spin, Table, Typography } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type { CopyPreview, CopySource } from "../../api/types";
import { StatusBadge } from "../../components/StatusBadge";

type Props = {
  regId: number;
  /** Input Key -> label, to name the cells. */
  labels: Map<string, string>;
  onCancel: () => void;
  /** Fill the form with the preview; the PM saves it (source COPY). */
  onApply: (preview: CopyPreview) => void;
};

const where = (s: CopySource) =>
  s.revisionName ? `${s.projectDisplayName} / ${s.revisionName}` : s.projectDisplayName;

// Cells the preview leaves out, by reason (api.md → copy-preview `skipped`).
const SKIPPED: Record<string, string> = {
  LINK: "Linked from a predecessor, so not copied",
  PREFILL: "Has a predecessor value, so not copied",
  NOT_IN_VERSION: "Input not in this version",
};

// S5 [다른 Project에서 불러오기]: pick a source → preview → confirm overwrites → fill the form
// (spec.md → 값 불러오기).
export function CopyDialog({ regId, labels, onCancel, onApply }: Props) {
  const sources = useQuery({
    queryKey: ["copy-sources", regId],
    queryFn: () => apiFetch<CopySource[]>(`/registrations/${regId}/copy-sources`),
  });
  const [picked, setPicked] = useState<CopySource>();
  const preview = useMutation({
    mutationFn: (sourceId: number) =>
      apiFetch<CopyPreview>(`/registrations/${regId}/copy-preview`, {
        method: "POST",
        body: { sourceId },
      }),
  });
  const p = preview.data;
  const overwrites = (p?.changes ?? []).filter(
    (c) => c.current.length > 0 && c.current.join() !== c.values.join(),
  );
  const cell = (key: string, item?: string | null) =>
    item ? `${labels.get(key) ?? key} · ${item}` : (labels.get(key) ?? key);
  const apply = () => {
    if (overwrites.length === 0) return onApply(p!);
    Modal.confirm({
      title: "Overwrite existing values?",
      content: `${overwrites.length} filled fields will be replaced with the copied values.`,
      okText: "Overwrite",
      cancelText: "Cancel",
      onOk: () => onApply(p!),
    });
  };

  return (
    <>
      <Modal
        open
        width={720}
        title="Copy from another Project"
        okText="Apply"
        cancelText="Cancel"
        okButtonProps={{ disabled: !p || (p.changes.length === 0 && p.itemsAdded.length === 0) }}
        onCancel={onCancel}
        onOk={apply}
      >
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Typography.Text type="secondary">
            Copies values from another Project that has this System. Applying fills the form; click
            [Save] to keep them.
          </Typography.Text>
          {!sources.data ? (
            <Spin />
          ) : sources.data.length === 0 ? (
            <Empty description="No other Project has this System, so there's nothing to copy." />
          ) : (
            <Table
              size="small"
              pagination={false}
              rowKey="registrationId"
              dataSource={sources.data}
              rowClassName={(s) => (s === picked ? "ant-table-row-selected" : "")}
              columns={[
                { title: "Project / Revision", key: "where", render: (_, s) => where(s) },
                {
                  title: "Status",
                  key: "status",
                  render: (_, s) => <StatusBadge status={s.status as never} />,
                },
                { title: "Version", key: "v", render: (_, s) => `v${s.versionNo}` },
                {
                  title: "",
                  key: "go",
                  render: (_, s) => (
                    <Button
                      size="small"
                      aria-label={`Preview ${where(s)}`}
                      onClick={() => {
                        setPicked(s);
                        preview.mutate(s.registrationId);
                      }}
                    >
                      Preview
                    </Button>
                  ),
                },
              ]}
            />
          )}
          {preview.isPending && <Spin />}
          {preview.isError && <Alert type="error" showIcon message={preview.error.message} />}
          {p && (
            <Space orientation="vertical" size={6} style={{ width: "100%" }}>
              <Typography.Text strong>
                {`${p.changes.length} to copy · ${overwrites.length} to overwrite · ${p.itemsAdded.length} Items to add`}
              </Typography.Text>
              {overwrites.map((c) => (
                <Typography.Text key={`${c.inputKey}-${c.item ?? ""}`}>
                  {`${cell(c.inputKey, c.item)}: ${c.current.join(", ")} → ${c.values.join(", ")}`}
                </Typography.Text>
              ))}
              {p.unmatchedItems.length > 0 && (
                <Typography.Text type="warning">
                  {`${p.unmatchedItems.length} Items not copied (not in the list): ${p.unmatchedItems.map((i) => i.name).join(", ")}`}
                </Typography.Text>
              )}
              {Object.entries(SKIPPED).map(([reason, text]) => {
                const cells = p.skipped.filter((s) => s.reason === reason);
                return (
                  cells.length > 0 && (
                    <Typography.Text key={reason} type="secondary">
                      {`${text} (${cells.length}): ${cells
                        .map((s) =>
                          reason === "NOT_IN_VERSION" ? s.inputKey : cell(s.inputKey, s.item),
                        )
                        .join(", ")}`}
                    </Typography.Text>
                  )
                );
              })}
            </Space>
          )}
        </Space>
      </Modal>
    </>
  );
}
