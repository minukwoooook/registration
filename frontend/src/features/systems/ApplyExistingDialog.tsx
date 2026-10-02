import { useMutation, useQueries } from "@tanstack/react-query";
import { Modal, Spin, Table, Typography, message } from "antd";
import { apiFetch } from "../../api/client";
import type { ApplyItem, ApplyPreview } from "../../api/types";

type Props = {
  productTypes: { code: string; name: string }[];
  /** Only these Systems (S8: the System being edited); all defaults when left out (S10). */
  systemIds?: number[];
  onApplied: () => void;
  onClose: () => void;
};

// [기존 진행 중 Project에 적용…] (spec.md → ORIGIN, Default System 목록이 바뀌어도 자동 반영하지
// 않는다): a preview of the Registrations that would be made, then one click makes them all.
export function ApplyExistingDialog({ productTypes, systemIds, onApplied, onClose }: Props) {
  const body = systemIds ? { systemIds } : {};
  const previews = useQueries({
    queries: productTypes.map((pt) => ({
      queryKey: ["apply-existing", pt.code, systemIds ?? null],
      queryFn: () =>
        apiFetch<ApplyPreview>(`/admin/product-types/${pt.code}/apply-existing/preview`, {
          method: "POST",
          body,
        }),
    })),
  });
  const loading = previews.some((p) => p.isPending);
  const groups = productTypes.map((pt, i) => ({ ...pt, items: previews[i].data?.items ?? [] }));
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const apply = useMutation({
    mutationFn: async () => {
      for (const g of groups.filter((x) => x.items.length)) {
        await apiFetch(`/admin/product-types/${g.code}/apply-existing`, { method: "POST", body });
      }
    },
    onSuccess: () => {
      message.success(`${total}건을 등록했습니다`);
      onApplied();
      onClose();
    },
  });

  return (
    <Modal
      open
      title="기존 진행 중 Project에 적용"
      width={640}
      okText={`${total}건 등록`}
      cancelText="닫기"
      okButtonProps={{ disabled: loading || total === 0, loading: apply.isPending }}
      onOk={() => apply.mutate()}
      onCancel={onClose}
    >
      {loading ? (
        <Spin />
      ) : total === 0 ? (
        <Typography.Text type="secondary">새로 등록할 건이 없습니다</Typography.Text>
      ) : (
        groups
          .filter((g) => g.items.length)
          .map((g) => (
            <div key={g.code} style={{ marginBottom: 12 }}>
              <Typography.Text strong>
                {g.name} · {g.items.length}건
              </Typography.Text>
              <Table<ApplyItem>
                size="small"
                pagination={false}
                rowKey={(i) => `${i.projectId}-${i.revisionId}-${i.systemId}`}
                dataSource={g.items}
                columns={[
                  { title: "Project", dataIndex: "projectDisplayName" },
                  { title: "Revision", key: "rev", render: (_, i) => i.revisionName ?? "─" },
                  { title: "System", dataIndex: "systemName" },
                ]}
              />
            </div>
          ))
      )}
    </Modal>
  );
}
