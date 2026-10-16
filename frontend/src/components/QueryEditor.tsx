import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Input, Space, Table, Typography } from "antd";
import { useState } from "react";
import { apiFetch } from "../api/client";
import { describeRejection } from "../api/queryRejection";
import type { HealthBind, HealthBinds, QueryPurpose, QueryTestResult } from "../api/types";
import { C, MONO } from "../app/theme";
import { fillBinds, usedBinds } from "./bindPreview";
import { HealthBadge } from "./HealthBadge";
import { SampleProjectPicker, type Sample } from "./SampleProjectPicker";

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
  /** Health Check: the System whose query this is. The test runs on a required sample Project
   * with a bind table (spec → 시스템 현황 (Health Check) 페이지). */
  healthSystemId?: number;
  /** Why the test cannot run now (e.g. the check is turned off); blocks the sample and test. */
  testOff?: string;
};

// SQL input + [테스트 실행] for every ADMIN Query (options, lists, defaults, Actions, Health
// Check). The server validates and runs it; this only shows the outcome.
export function QueryEditor({
  purpose,
  value,
  onChange,
  errors,
  readOnly,
  healthSystemId,
  testOff,
}: Props) {
  const health = healthSystemId != null;
  // Sample Project/Revision give :project_code and :revision a value in the test run.
  const [sample, setSample] = useState<Sample>({ projectId: null, revisionId: null });
  // Health Check: :in_* values the ADMIN typed for the test run (not saved).
  const [edits, setEdits] = useState<Record<string, string>>({});
  const { projectId, revisionId } = sample;
  const binds = useQuery({
    queryKey: ["admin", "health-binds", healthSystemId, projectId, revisionId],
    queryFn: () => {
      const q = new URLSearchParams();
      if (projectId != null) q.set("projectId", String(projectId));
      if (revisionId != null) q.set("revisionId", String(revisionId));
      const query = q.toString() ? `?${q}` : "";
      return apiFetch<HealthBinds>(`/admin/systems/${healthSystemId}/health-query/binds${query}`);
    },
    enabled: health,
  });
  const rows = binds.data?.binds ?? [];
  const withRevision = rows.some((b) => b.name === "revision");
  const bound = (b: HealthBind) =>
    b.editable && b.name in edits ? edits[b.name] || null : b.value;
  const values = Object.fromEntries(rows.map((b) => [b.name, bound(b)]));
  const sampled = projectId != null && (!withRevision || revisionId != null) && !!binds.data;
  const test = useMutation({
    mutationFn: () =>
      apiFetch<QueryTestResult>("/admin/queries/test", {
        method: "POST",
        body: {
          purpose,
          sqlText: value,
          ...(health && { systemId: healthSystemId }),
          ...(projectId != null && { sampleProjectId: projectId }),
          ...(revisionId != null && { sampleRevisionId: revisionId }),
          ...(health && {
            binds: Object.fromEntries(
              rows.filter((b) => b.editable).map((b) => [b.name, bound(b)]),
            ),
          }),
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
        반환 컬럼: {COLUMNS[purpose]}
        {!health && ` · 바인드 변수: ${BINDS}`}
      </Typography.Text>
      {health && (
        <BindTable
          rows={rows}
          used={usedBinds(value)}
          edits={edits}
          onEdit={(name, v) => setEdits({ ...edits, [name]: v })}
          noRegistration={sampled && binds.data?.registrationId == null}
        />
      )}
      <Space wrap>
        <SampleProjectPicker
          value={sample}
          onChange={(s) => {
            setSample(s);
            setEdits({});
          }}
          registeredOnly={health}
          withRevision={!health || withRevision}
          disabled={!!testOff}
        />
        <Button
          onClick={() => test.mutate()}
          loading={test.isPending}
          disabled={!!testOff || !value.trim() || (health && !sampled)}
        >
          테스트 실행
        </Button>
        {testOff ? (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {testOff}
          </Typography.Text>
        ) : (
          health &&
          projectId == null && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {withRevision ? "샘플 Project와 Revision을 고르세요" : "샘플 Project를 고르세요"}
            </Typography.Text>
          )
        )}
      </Space>
      {health && sampled && value.trim() && (
        <Space orientation="vertical" size={4} style={{ width: "100%" }}>
          <Typography.Text strong style={{ fontSize: 12 }}>
            실행될 쿼리 (보기용 · 실제로는 바인드로 실행)
          </Typography.Text>
          <pre
            data-testid="sql-preview"
            style={{
              margin: 0,
              padding: "8px 10px",
              background: C.bg,
              border: `1px solid ${C.line}`,
              borderRadius: 6,
              fontFamily: MONO,
              fontSize: 12,
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
            }}
          >
            {fillBinds(value, values)}
          </pre>
        </Space>
      )}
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

// The binds a Health Check may use with the sample's values; :in_* take test values. Binds the
// query does not use are dimmed: only those it needs have to be in it.
function BindTable({
  rows,
  used,
  edits,
  onEdit,
  noRegistration,
}: {
  rows: HealthBind[];
  used: Set<string>;
  edits: Record<string, string>;
  onEdit: (name: string, value: string) => void;
  noRegistration: boolean;
}) {
  const columns = [
    {
      title: "바인드",
      dataIndex: "name",
      key: "name",
      render: (name: string) => <span style={{ fontFamily: MONO }}>:{name}</span>,
    },
    { title: "뜻", dataIndex: "label", key: "label" },
    {
      title: "값",
      key: "value",
      render: (_: unknown, b: HealthBind) =>
        !used.has(b.name) ? (
          "쿼리에서 안 씀"
        ) : b.editable ? (
          <Input
            size="small"
            aria-label={`:${b.name} 값`}
            placeholder="NULL"
            value={edits[b.name] ?? b.value ?? ""}
            onChange={(e) => onEdit(b.name, e.target.value)}
          />
        ) : (
          <span style={{ color: b.value == null ? C.faint : undefined }}>{b.value ?? "NULL"}</span>
        ),
    },
  ];
  return (
    <Space orientation="vertical" size={4} style={{ width: "100%" }}>
      <Typography.Text strong style={{ fontSize: 12 }}>
        쿼리에 사용 가능한 바인드 변수
      </Typography.Text>
      <Table
        size="small"
        rowKey="name"
        pagination={false}
        columns={columns}
        dataSource={rows}
        onRow={(b) => (used.has(b.name) ? {} : { style: { color: C.faint } })}
      />
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {noRegistration
          ? "이 Project에 등록 없음 · :in_* 값은 테스트용으로 직접 넣을 수 있습니다(저장하지 않음)"
          : "샘플을 고르면 값이 채워집니다. :in_* 값은 테스트용으로 고칠 수 있습니다(저장하지 않음)"}
      </Typography.Text>
    </Space>
  );
}

function TestResult({ result }: { result: QueryTestResult }) {
  const columns = result.columns.map((c, i) => ({ title: c, dataIndex: i, key: c }));
  const rows = result.rows.map((r, i) => ({ key: i, ...r }));
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      {result.health && (
        <Space>
          <Typography.Text strong>판정</Typography.Text>
          <span data-testid="verdict">
            <HealthBadge status={result.health.status} />
          </span>
          <Typography.Text>{result.health.message}</Typography.Text>
        </Space>
      )}
      <Typography.Text>{result.rows.length}행</Typography.Text>
      {result.truncated && <Alert type="warning" message="결과가 많아 1000행까지만 보여줍니다" />}
      <Table size="small" columns={columns} dataSource={rows} pagination={{ pageSize: 10 }} />
    </Space>
  );
}
