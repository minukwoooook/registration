import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Input, Select, Space, Table, Typography } from "antd";
import { useState } from "react";
import { apiFetch } from "../api/client";
import { describeRejection } from "../api/queryRejection";
import type { Hub, ProjectSummary, QueryPurpose, QueryTestResult } from "../api/types";

// Result columns per purpose (docs/spec.md → 결과 규약).
const COLUMNS: Record<QueryPurpose, string> = {
  OPTION: "VALUE, LABEL",
  SUBCAT_LIST: "VALUE, LABEL(선택)",
  DEFAULT: "VALUE",
  ACTION: "STATUS('OK'/'FAIL'), MESSAGE",
  HEALTH: "STATUS('OK'/'WARN'/'FAIL'), MESSAGE",
};
const BINDS = ":project_code, :revision, :item_name, :user_id, :in_<key>";

type Props = {
  purpose: QueryPurpose;
  value: string;
  onChange: (sql: string) => void;
  /** Lines to show under the editor, e.g. why saving was rejected. */
  errors?: string[] | null;
  /** Show and test the SQL without editing it (e.g. a published version). */
  readOnly?: boolean;
};

// SQL input + [테스트 실행] for every ADMIN Query (options, lists, defaults, Actions, Health
// Check). The server validates and runs it; this only shows the outcome.
export function QueryEditor({ purpose, value, onChange, errors, readOnly }: Props) {
  // Sample Project/Revision give :project_code and :revision a value in the test run.
  const [q, setQ] = useState("");
  const [projectId, setProjectId] = useState<number | null>(null);
  const [revisionId, setRevisionId] = useState<number | null>(null);
  const projects = useQuery({
    queryKey: ["projects", "search", q],
    queryFn: () => apiFetch<ProjectSummary[]>(`/projects?q=${encodeURIComponent(q)}`),
    enabled: q.trim().length > 0,
  });
  const hub = useQuery({
    queryKey: ["hub", projectId],
    queryFn: () => apiFetch<Hub>(`/projects/${projectId}/hub`),
    enabled: projectId != null,
  });
  const test = useMutation({
    mutationFn: () =>
      apiFetch<QueryTestResult>("/admin/queries/test", {
        method: "POST",
        body: {
          purpose,
          sqlText: value,
          ...(projectId != null && { sampleProjectId: projectId }),
          ...(revisionId != null && { sampleRevisionId: revisionId }),
        },
      }),
    meta: { silent: true },
  });
  const rejected = test.isError ? (describeRejection(test.error) ?? [test.error.message]) : null;
  const shown = rejected ?? errors;

  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Input.TextArea
        aria-label="SQL"
        value={value}
        readOnly={readOnly}
        onChange={(e) => onChange(e.target.value)}
        autoSize={{ minRows: 4, maxRows: 16 }}
        style={{ fontFamily: "monospace" }}
      />
      <Typography.Text type="secondary">
        반환 컬럼: {COLUMNS[purpose]} · 바인드 변수: {BINDS}
      </Typography.Text>
      <Space wrap>
        <Select
          aria-label="샘플 Project"
          placeholder="샘플 Project (선택)"
          showSearch
          allowClear
          filterOption={false}
          style={{ minWidth: 220 }}
          onSearch={setQ}
          value={projectId ?? undefined}
          onChange={(id?: number) => {
            setProjectId(id ?? null);
            setRevisionId(null);
          }}
          options={(projects.data ?? []).map((p) => ({
            value: p.id,
            label: `${p.code} · ${p.displayName}`,
            title: `${p.code} · ${p.displayName}`,
          }))}
        />
        <Select
          aria-label="샘플 Revision"
          placeholder="샘플 Revision (선택)"
          allowClear
          disabled={projectId == null}
          style={{ minWidth: 140 }}
          value={revisionId ?? undefined}
          onChange={(id?: number) => setRevisionId(id ?? null)}
          options={(hub.data?.revisions ?? []).map((r) => ({
            value: r.id,
            label: r.name,
            title: r.name,
          }))}
        />
        <Button onClick={() => test.mutate()} loading={test.isPending} disabled={!value.trim()}>
          테스트 실행
        </Button>
      </Space>
      {shown && shown.length > 0 && (
        <Alert
          type="error"
          showIcon
          message="쿼리를 쓸 수 없습니다"
          description={
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {shown.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          }
        />
      )}
      {test.isSuccess && <TestResult result={test.data} />}
    </Space>
  );
}

function TestResult({ result }: { result: QueryTestResult }) {
  const columns = result.columns.map((c, i) => ({ title: c, dataIndex: i, key: c }));
  const rows = result.rows.map((r, i) => ({ key: i, ...r }));
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Typography.Text>{result.rows.length}행</Typography.Text>
      {result.truncated && <Alert type="warning" message="결과가 많아 1000행까지만 보여줍니다" />}
      <Table size="small" columns={columns} dataSource={rows} pagination={{ pageSize: 10 }} />
    </Space>
  );
}
