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
  LINK: "선행에서 연결되어 불러오지 않는 칸",
  PREFILL: "선행 값이 있어 불러오지 않는 칸",
  NOT_IN_VERSION: "이 버전에 없는 Input",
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
      title: "기존 값을 덮어쓸까요?",
      content: `입력되어 있는 ${overwrites.length}칸을 불러온 값으로 바꿉니다.`,
      okText: "덮어쓰기",
      cancelText: "취소",
      onOk: () => onApply(p!),
    });
  };

  return (
    <>
      <Modal
        open
        width={720}
        title="다른 Project에서 불러오기"
        okText="적용"
        cancelText="취소"
        okButtonProps={{ disabled: !p || (p.changes.length === 0 && p.itemsAdded.length === 0) }}
        onCancel={onCancel}
        onOk={apply}
      >
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Typography.Text type="secondary">
            같은 System을 추가한 다른 Project에서 값을 가져옵니다. 적용하면 화면에 채워지고,
            [저장]해야 반영됩니다.
          </Typography.Text>
          {!sources.data ? (
            <Spin />
          ) : sources.data.length === 0 ? (
            <Empty description="이 System이 다른 Project에 추가되어 있지 않아 불러올 값이 없습니다." />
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
                  title: "상태",
                  key: "status",
                  render: (_, s) => <StatusBadge status={s.status as never} />,
                },
                { title: "버전", key: "v", render: (_, s) => `v${s.versionNo}` },
                {
                  title: "",
                  key: "go",
                  render: (_, s) => (
                    <Button
                      size="small"
                      aria-label={`${where(s)} 미리보기`}
                      onClick={() => {
                        setPicked(s);
                        preview.mutate(s.registrationId);
                      }}
                    >
                      미리보기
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
                {`가져올 칸 ${p.changes.length} · 덮어쓰는 칸 ${overwrites.length} · 추가할 Item ${p.itemsAdded.length}`}
              </Typography.Text>
              {overwrites.map((c) => (
                <Typography.Text key={`${c.inputKey}-${c.item ?? ""}`}>
                  {`${cell(c.inputKey, c.item)}: ${c.current.join(", ")} → ${c.values.join(", ")}`}
                </Typography.Text>
              ))}
              {p.unmatchedItems.length > 0 && (
                <Typography.Text type="warning">
                  {`목록에 없어 가져오지 않는 Item ${p.unmatchedItems.length}개: ${p.unmatchedItems.map((i) => i.name).join(", ")}`}
                </Typography.Text>
              )}
              {Object.entries(SKIPPED).map(([reason, text]) => {
                const cells = p.skipped.filter((s) => s.reason === reason);
                return (
                  cells.length > 0 && (
                    <Typography.Text key={reason} type="secondary">
                      {`${text} ${cells.length}개: ${cells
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
