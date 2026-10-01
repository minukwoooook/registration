import { useQuery } from "@tanstack/react-query";
import { Select, Space } from "antd";
import { useId, useState } from "react";
import { apiFetch } from "../api/client";
import type { Hub, ProjectSummary } from "../api/types";

export type Sample = { projectId: number | null; revisionId: number | null };

// A sample Project/Revision for running ADMIN Queries in S8 ([테스트 실행], PM 화면 미리보기):
// they give :project_code and :revision a value.
export function SampleProjectPicker({
  value,
  onChange,
}: {
  value: Sample;
  onChange: (sample: Sample) => void;
}) {
  const [q, setQ] = useState("");
  const id = useId(); // explicit ids: rc-select's own collide with dialog titles under test
  const projects = useQuery({
    queryKey: ["projects", "search", q],
    queryFn: () => apiFetch<ProjectSummary[]>(`/projects?q=${encodeURIComponent(q)}`),
    enabled: q.trim().length > 0,
  });
  const hub = useQuery({
    queryKey: ["hub", value.projectId],
    queryFn: () => apiFetch<Hub>(`/projects/${value.projectId}/hub`),
    enabled: value.projectId != null,
  });
  return (
    <Space wrap>
      <Select
        id={`${id}-project`}
        aria-label="샘플 Project"
        placeholder="샘플 Project (선택)"
        showSearch
        allowClear
        filterOption={false}
        style={{ minWidth: 220 }}
        onSearch={setQ}
        value={value.projectId ?? undefined}
        onChange={(id?: number) => onChange({ projectId: id ?? null, revisionId: null })}
        options={(projects.data ?? []).map((p) => ({
          value: p.id,
          label: `${p.code} · ${p.displayName}`,
          title: `${p.code} · ${p.displayName}`,
        }))}
      />
      <Select
        id={`${id}-revision`}
        aria-label="샘플 Revision"
        placeholder="샘플 Revision (선택)"
        allowClear
        disabled={value.projectId == null}
        style={{ minWidth: 140 }}
        value={value.revisionId ?? undefined}
        onChange={(id?: number) => onChange({ ...value, revisionId: id ?? null })}
        options={(hub.data?.revisions ?? []).map((r) => ({
          value: r.id,
          label: r.name,
          title: r.name,
        }))}
      />
    </Space>
  );
}
