import { useQuery } from "@tanstack/react-query";
import { Select, Space } from "antd";
import { useId, useState } from "react";
import { apiFetch } from "../api/client";
import type { Hub, ProjectSummary } from "../api/types";

// Offered as samples in every Project in the preview, like in Revision 추가.
const FIXED = ["EVT0", "EVT1"];
// The server's rule for a Revision name: upper case, no spaces.
const normalize = (name: string) => name.toUpperCase().replace(/\s/g, "");

export type Sample = {
  projectId: number | null;
  revisionId: number | null;
  /** What :project_code and :revision get from the sample (set when picked here). */
  projectCode?: string | null;
  revisionName?: string | null;
};

// A sample Project/Revision for running ADMIN Queries in S8 ([테스트 실행], 미리보기):
// they give :project_code and :revision a value. The first Projects show before any term is
// typed. `registeredOnly` searches only Projects with a
// Registration of any System (S8 상태 체크); `withRevision={false}` for a P System.
// `anyRevision` (미리보기) also offers EVT0, EVT1 and a typed name the Project does not have yet:
// those come with a name only (revisionId null), the server binds it as :revision.
export function SampleProjectPicker({
  value,
  onChange,
  registeredOnly = false,
  withRevision = true,
  anyRevision = false,
  disabled = false,
}: {
  value: Sample;
  onChange: (sample: Sample) => void;
  registeredOnly?: boolean;
  withRevision?: boolean;
  anyRevision?: boolean;
  disabled?: boolean;
}) {
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState("");
  const id = useId(); // explicit ids: rc-select's own collide with dialog titles under test
  const projects = useQuery({
    queryKey: ["projects", "search", q, registeredOnly],
    queryFn: () =>
      apiFetch<ProjectSummary[]>(
        `/projects?q=${encodeURIComponent(q)}${registeredOnly ? "&registered=true" : ""}`,
      ),
  });
  const hub = useQuery({
    queryKey: ["hub", value.projectId],
    queryFn: () => apiFetch<Hub>(`/projects/${value.projectId}/hub`),
    enabled: withRevision && value.projectId != null,
  });
  const added = hub.data?.revisions ?? [];
  // With anyRevision the options are names: the Project's Revisions, EVT0, EVT1 and the typed one.
  const names = [
    ...new Set([...added.map((r) => r.name), ...FIXED, ...(typed ? [normalize(typed)] : [])]),
  ];
  return (
    <Space wrap>
      <Select
        id={`${id}-project`}
        aria-label="샘플 Project"
        placeholder="샘플 Project (선택)"
        showSearch
        allowClear
        disabled={disabled}
        filterOption={false}
        style={{ minWidth: 220 }}
        onSearch={setQ}
        value={value.projectId ?? undefined}
        onChange={(id?: number) =>
          onChange({
            projectId: id ?? null,
            revisionId: null,
            projectCode: projects.data?.find((p) => p.id === id)?.code ?? null,
            revisionName: null,
          })
        }
        options={(projects.data ?? []).map((p) => ({
          value: p.id,
          label: `${p.code} · ${p.displayName}`,
          title: `${p.code} · ${p.displayName}`,
        }))}
      />
      {withRevision && anyRevision && (
        <Select
          id={`${id}-revision`}
          aria-label="샘플 Revision"
          placeholder="샘플 Revision (선택·입력)"
          showSearch
          allowClear
          disabled={disabled || value.projectId == null}
          style={{ minWidth: 140 }}
          onSearch={setTyped}
          filterOption={(input, option) => String(option?.value).includes(normalize(input))}
          value={value.revisionName ?? undefined}
          onChange={(name?: string) => {
            setTyped("");
            onChange({
              ...value,
              revisionId: added.find((r) => r.name === name)?.id ?? null,
              revisionName: name ?? null,
            });
          }}
          options={names.map((n) => ({ value: n, label: n, title: n }))}
        />
      )}
      {withRevision && !anyRevision && (
        <Select
          id={`${id}-revision`}
          aria-label="샘플 Revision"
          placeholder="샘플 Revision (선택)"
          allowClear
          disabled={disabled || value.projectId == null}
          style={{ minWidth: 140 }}
          value={value.revisionId ?? undefined}
          onChange={(id?: number) =>
            onChange({
              ...value,
              revisionId: id ?? null,
              revisionName: hub.data?.revisions.find((r) => r.id === id)?.name ?? null,
            })
          }
          options={(hub.data?.revisions ?? []).map((r) => ({
            value: r.id,
            label: r.name,
            title: r.name,
          }))}
        />
      )}
    </Space>
  );
}
