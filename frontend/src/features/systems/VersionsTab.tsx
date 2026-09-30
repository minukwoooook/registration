import { useQuery } from "@tanstack/react-query";
import { Table, Tag } from "antd";
import { apiFetch } from "../../api/client";
import type { VersionSummary } from "../../api/types";

const STATE: Record<string, { text: string; color?: string }> = {
  DRAFT: { text: "작성 중", color: "gold" },
  PUBLISHED: { text: "발행", color: "blue" },
  RETIRED: { text: "종료" },
};

const when = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;

// S8 → 버전 · 일괄 적용. P2 lists versions; bulk apply with preview arrives in P9.
export function VersionsTab({ systemId }: { systemId: number }) {
  const versions = useQuery({
    queryKey: ["admin", "versions", systemId],
    queryFn: () => apiFetch<VersionSummary[]>(`/admin/systems/${systemId}/versions`),
  });
  return (
    <Table
      rowKey="versionId"
      loading={versions.isPending}
      dataSource={versions.data}
      pagination={false}
      columns={[
        {
          title: "버전",
          render: (_, v) => (v.versionNo != null ? `v${v.versionNo}` : "Draft"),
        },
        {
          title: "상태",
          render: (_, v) => (
            <Tag color={STATE[v.state]?.color}>{STATE[v.state]?.text ?? v.state}</Tag>
          ),
        },
        { title: "메모", dataIndex: "note" },
        {
          title: "발행",
          render: (_, v) => (v.publishedAt ? `${v.publishedBy} · ${when(v.publishedAt)}` : ""),
        },
      ]}
    />
  );
}
