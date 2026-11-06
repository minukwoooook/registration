import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Input, Space, Table, Typography } from "antd";
import { useState } from "react";
import { apiFetch } from "../api/client";
import { describeRejection } from "../api/queryRejection";
import type {
  HealthBind,
  HealthBinds,
  Me,
  QueryPurpose,
  QueryTestResult,
  Scope,
} from "../api/types";
import { C, MONO } from "../app/theme";
import { fillBinds, usedBinds } from "./bindPreview";
import { HealthBadge } from "./HealthBadge";
import { INPUT_QUERY_PLACEHOLDERS } from "./queryExamples";
import { SampleProjectPicker, type Sample } from "./SampleProjectPicker";
import { indentOnTab } from "./sqlIndent";

// Result columns per purpose (docs/spec.md → 결과 규약).
const COLUMNS: Record<QueryPurpose, string> = {
  OPTION: "VALUE, LABEL",
  SUBCAT_LIST: "VALUE, LABEL(선택)",
  DEFAULT: "VALUE",
  ACTION: "STATUS('OK'/'FAIL'), MESSAGE",
  HEALTH: "STATUS('OK'/'WARN'/'FAIL'), MESSAGE",
};
const BINDS = ":project_code, :revision, :item_name, :user_id, :in_<key>";

/** Where an Input's query sits, which decides its binds (spec.md → ADMIN Query 바인드 변수). */
export type InputBinds = {
  scope: Scope;
  /** The Input is in an Item Section: :item_name is allowed. */
  itemSection: boolean;
  /** Inputs it may bind as :in_<key> (definitionModel.templateCandidates). */
  inputs: { inputKey: string; label: string }[];
};

// An Input query's binds: the sample's codes and the ADMIN running the test; :item_name and
// :in_* start empty and take test values.
function inputBindRows(b: InputBinds, sample: Sample, userId: string | null): HealthBind[] {
  const row = (name: string, label: string, value: string | null, editable: boolean) => ({
    name,
    label,
    value,
    editable,
  });
  return [
    row("project_code", "Project 코드", sample.projectCode ?? null, false),
    ...(b.scope === "PR" ? [row("revision", "Revision", sample.revisionName ?? null, false)] : []),
    row("user_id", "실행한 사용자", userId, false),
    ...(b.itemSection ? [row("item_name", "Item 이름", null, true)] : []),
    ...b.inputs.map((i) => row(`in_${i.inputKey}`, i.label, null, true)),
  ];
}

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
  /** Option, default or Action query of an Input: shows its bind table like a Health Check
   * (ui/screens.md → S8 입력 정의). */
  inputBinds?: InputBinds;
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
  inputBinds: input,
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
  // :user_id is the ADMIN running the test; the layout has usually loaded it already.
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => apiFetch<Me>("/me"),
    staleTime: Infinity,
    meta: { silent: true },
    enabled: !!input,
  });
  const rows = input
    ? inputBindRows(input, sample, me.data?.userId ?? null)
    : (binds.data?.binds ?? []);
  const withRevision = input
    ? input.scope === "PR"
    : !health || rows.some((b) => b.name === "revision");
  const bound = (b: HealthBind) =>
    b.editable && b.name in edits ? edits[b.name] || null : b.value;
  const values = Object.fromEntries(rows.map((b) => [b.name, bound(b)]));
  const used = usedBinds(value);
  // An Input query needs a sample only for the sample binds it uses; a Health Check always.
  const needRevision = input ? withRevision && used.has("revision") : withRevision;
  const needProject = input ? used.has("project_code") || needRevision : true;
  const sampled = input
    ? (!needProject || projectId != null) && (!needRevision || revisionId != null)
    : projectId != null && (!withRevision || revisionId != null) && !!binds.data;
  const notAllowed = input ? [...used].filter((n) => !rows.some((b) => b.name === n)) : [];
  const left = input ? INPUT_QUERY_PLACEHOLDERS.filter((p) => value.toUpperCase().includes(p)) : [];
  const tabled = health || !!input;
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
          ...(tabled && {
            binds: Object.fromEntries(
              rows.filter((b) => b.editable).map((b) => [b.name, bound(b)]),
            ),
          }),
        },
      }),
    meta: { silent: true },
  });
  // A result belongs to the SQL and values it ran with: a change drops it, and an answer still
  // on its way for the old ones is not shown.
  const changed =
    <T,>(apply: (v: T) => void) =>
    (v: T) => {
      test.reset();
      apply(v);
    };
  const rejected = test.isError ? (describeRejection(test.error) ?? [test.error.message]) : null;
  const shown = rejected ?? errors;

  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Input.TextArea
        aria-label="SQL"
        value={value}
        readOnly={readOnly}
        onChange={(e) => changed(onChange)(e.target.value)}
        onKeyDown={indentOnTab(changed(onChange))}
        autoSize={{ minRows: 4, maxRows: 16 }}
        style={{ fontFamily: "monospace" }}
      />
      <Typography.Text type="secondary">
        반환 컬럼: {COLUMNS[purpose]}
        {!tabled && ` · 바인드 변수: ${BINDS}`}
      </Typography.Text>
      {left.length > 0 && (
        <Typography.Text type="warning" style={{ fontSize: 12 }}>
          예제에서 바꿀 곳: {left.join(", ")} ([버전 발행] 전에 바꾸세요)
        </Typography.Text>
      )}
      {tabled && (
        <BindTable
          rows={rows}
          used={used}
          edits={edits}
          onEdit={(name, v) => changed(setEdits)({ ...edits, [name]: v })}
          note={
            input
              ? `샘플을 고르면 값이 채워집니다. ${input.itemSection ? ":item_name·" : ""}:in_* 값은 테스트용으로 넣을 수 있습니다(저장하지 않음)`
              : sampled && binds.data?.registrationId == null
                ? "이 Project에 등록 없음 · :in_* 값은 테스트용으로 직접 넣을 수 있습니다(저장하지 않음)"
                : "샘플을 고르면 값이 채워집니다. :in_* 값은 테스트용으로 고칠 수 있습니다(저장하지 않음)"
          }
        />
      )}
      <Space wrap>
        <SampleProjectPicker
          value={sample}
          onChange={(s) => {
            test.reset();
            setSample(s);
            // Health Check values come from the sample's Registration; Input test values do not.
            if (health) setEdits({});
          }}
          registeredOnly={health}
          withRevision={withRevision}
          disabled={!!testOff}
        />
        <Button
          onClick={() => test.mutate()}
          loading={test.isPending}
          disabled={!!testOff || !value.trim() || (tabled && !sampled) || notAllowed.length > 0}
        >
          테스트 실행
        </Button>
        {testOff ? (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {testOff}
          </Typography.Text>
        ) : notAllowed.length > 0 ? (
          <Typography.Text type="warning" style={{ fontSize: 12 }}>
            이 Input에서 쓸 수 없는 바인드: {notAllowed.map((n) => `:${n}`).join(", ")}
          </Typography.Text>
        ) : (
          (input ? !sampled : health && projectId == null) && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {needRevision ? "샘플 Project와 Revision을 고르세요" : "샘플 Project를 고르세요"}
            </Typography.Text>
          )
        )}
      </Space>
      {(input || (health && sampled)) && value.trim() && (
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

// The binds a Health Check or Input query may use with the sample's values; :in_* take test
// values. Binds the query does not use are dimmed: only those it needs have to be in it.
function BindTable({
  rows,
  used,
  edits,
  onEdit,
  note,
}: {
  rows: HealthBind[];
  used: Set<string>;
  edits: Record<string, string>;
  onEdit: (name: string, value: string) => void;
  note: string;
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
        {note}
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
