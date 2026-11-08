import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Input, Space, Table, Typography } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type { Scope, SyncBind, SyncBinds, SyncTestOut } from "../../api/types";
import { C, MONO } from "../../app/theme";
import { usedBinds } from "../../components/bindPreview";
import { type Sample, SampleProjectPicker } from "../../components/SampleProjectPicker";
import { type ItemSection, type Statement, statementErrors } from "./syncModel";

const small = { fontSize: 12 } as const;
const cellKey = (section: string, item: string, name: string) => `${section}|${item}|${name}`;

type Props = {
  systemId: number;
  scope: Scope;
  /** The statements being edited, all run by the test. */
  statements: Statement[];
  /** Index of the picked statement: the bind table follows it. */
  selected: number | null;
  sections: ItemSection[];
  /** Sync is set to unused: no test. */
  disabled: boolean;
  onPick: (index: number) => void;
};

// S8 Sync → 샘플로 테스트: every statement runs on a sample Registration and is rolled back
// (api.md → sync-query/test). Test values are never saved.
export function SyncTestPanel({
  systemId,
  scope,
  statements,
  selected,
  sections,
  disabled,
  onPick,
}: Props) {
  const [sample, setSample] = useState<Sample>({ projectId: null, revisionId: null });
  // Values typed for the test: `name` for a common bind, `section|item|name` for an Item's.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const { projectId, revisionId } = sample;
  const binds = useQuery({
    queryKey: ["admin", "sync-binds", systemId, projectId, revisionId],
    queryFn: () => {
      const q = new URLSearchParams();
      if (projectId != null) q.set("projectId", String(projectId));
      if (revisionId != null) q.set("revisionId", String(revisionId));
      const query = q.toString() ? `?${q}` : "";
      return apiFetch<SyncBinds>(`/admin/systems/${systemId}/sync-query/binds${query}`);
    },
  });
  const stmt = selected != null ? statements[selected] : undefined;
  const section = sections.find((s) => s.sectionKey === stmt?.sectionKey);
  const sampled = projectId != null && (scope === "P" || revisionId != null) && !!binds.data;
  const items = sampled && section ? (binds.data!.items[section.sectionKey] ?? []) : [];
  // The Item Section of a bind; common Inputs carry the common Section's key.
  const itemSectionOf = (b: SyncBind) => sections.find((s) => s.sectionKey === b.sectionKey);
  // The binds the picked statement's unit allows (spec → Sync Query 바인드).
  const rows = (binds.data?.binds ?? []).filter((b) =>
    b.name === "item_name" ? !!section : !itemSectionOf(b) || itemSectionOf(b) === section,
  );
  const used = usedBinds(stmt?.sqlText ?? "");
  const perItem = (b: SyncBind) => items.length > 0 && b.sectionKey === section?.sectionKey;

  // An Item's own values go in itemBinds; any other typed value in binds.
  const body = () => {
    const common: Record<string, string | null> = {};
    for (const b of binds.data?.binds ?? [])
      if (b.editable) common[b.name] = b.name in edits ? edits[b.name] || null : b.value;
    const itemBinds: Record<string, Record<string, Record<string, string | null>>> = {};
    for (const [k, v] of Object.entries(edits)) {
      const [sec, item, name] = k.split("|");
      if (!name) continue;
      ((itemBinds[sec] ??= {})[item] ??= {})[name] = v || null;
    }
    return {
      statements,
      sampleProjectId: projectId,
      ...(revisionId != null && { sampleRevisionId: revisionId }),
      binds: common,
      itemBinds,
    };
  };
  const signature = JSON.stringify([statements, sample, edits]);
  // The variables are the signature the test ran with.
  const test = useMutation<SyncTestOut, Error, string>({
    meta: { silent: true },
    mutationFn: () =>
      apiFetch<SyncTestOut>(`/admin/systems/${systemId}/sync-query/test`, {
        method: "POST",
        body: body(),
      }),
  });
  // A result belongs to the statements, sample and values it ran with.
  const current = test.variables === signature;
  const refused = current ? statementErrors(test.error) : { bySeq: {}, other: [] };
  const refusedLines = [
    ...Object.entries(refused.bySeq).flatMap(([seq, lines]) =>
      lines.map((l) => `문장 ${seq}: ${l}`),
    ),
    ...refused.other,
  ];

  const columns = [
    {
      title: "바인드",
      key: "name",
      width: "28%",
      render: (_: unknown, b: SyncBind) => <span style={{ fontFamily: MONO }}>:{b.name}</span>,
    },
    { title: "뜻", dataIndex: "label", key: "label", width: "20%" },
    {
      title: "Section",
      key: "section",
      width: "20%",
      render: (_: unknown, b: SyncBind) => itemSectionOf(b)?.name ?? "",
    },
    {
      title: "값",
      key: "value",
      width: "32%",
      render: (_: unknown, b: SyncBind) => {
        if (!used.has(b.name)) return "쿼리에서 안 씀";
        if (b.name === "item_name" && items.length > 0)
          return `Item마다 실행 · ${items.map((i) => i.itemName).join(", ")}`;
        if (perItem(b))
          return (
            <Space orientation="vertical" size={4} style={{ width: "100%" }}>
              {items.map((i) => {
                const k = cellKey(section!.sectionKey, i.itemName, b.name);
                return (
                  <div key={i.itemName}>
                    <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                      {i.itemName}
                    </Typography.Text>
                    <Input
                      size="small"
                      aria-label={`:${b.name} 값 (${i.itemName})`}
                      placeholder="NULL"
                      value={edits[k] ?? i.values[b.name] ?? ""}
                      onChange={(e) => setEdits({ ...edits, [k]: e.target.value })}
                    />
                  </div>
                );
              })}
            </Space>
          );
        if (b.editable)
          return (
            <Input
              size="small"
              aria-label={`:${b.name} 값`}
              placeholder="NULL"
              value={edits[b.name] ?? b.value ?? ""}
              onChange={(e) => setEdits({ ...edits, [b.name]: e.target.value })}
            />
          );
        return (
          <span style={{ color: b.value == null ? C.faint : undefined }}>{b.value ?? "NULL"}</span>
        );
      },
    },
  ];

  return (
    <Space orientation="vertical" size={10} style={{ width: "100%" }}>
      <Typography.Text strong>샘플로 테스트</Typography.Text>
      <Typography.Text type="secondary" style={small}>
        저장 전 문장 전체를 함께 확인하세요.
      </Typography.Text>
      <SampleProjectPicker
        value={sample}
        onChange={(s) => {
          setSample(s);
          setEdits({});
        }}
        registeredOnly
        withRevision={scope === "PR"}
        disabled={disabled}
      />
      {section && sampled && (
        <Typography.Text style={small}>
          {items.length > 0
            ? `${section.name} ${items.length}개 · ${items.map((i) => i.itemName).join(", ")}의 저장된 값으로 테스트`
            : `이 샘플에는 ${section.name} Item이 없습니다. Item 이름과 값을 직접 입력하세요.`}
        </Typography.Text>
      )}
      {stmt && (
        <Space orientation="vertical" size={4} style={{ width: "100%" }}>
          <div className="reg-card-head" style={{ justifyContent: "space-between" }}>
            <Typography.Text strong style={small}>
              사용 가능한 바인드 · 문장 {selected! + 1}
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              선택한 문장 기준 · 값 변경은 테스트에만 사용
            </Typography.Text>
          </div>
          <Table
            tableLayout="fixed"
            size="small"
            rowKey="name"
            pagination={false}
            columns={columns}
            dataSource={rows}
            onRow={(b) => (used.has(b.name) ? {} : { style: { color: C.faint } })}
          />
        </Space>
      )}
      <Button
        onClick={() => test.mutate(signature)}
        loading={test.isPending}
        disabled={disabled || !sampled || statements.length === 0}
        style={{ alignSelf: "flex-start" }}
      >
        전체 문장 테스트 실행
      </Button>
      <Typography.Text type="secondary" style={small}>
        {disabled
          ? "사용으로 바꾸면 테스트할 수 있습니다"
          : "실행 후 롤백합니다. 시퀀스와 자율 트랜잭션은 되돌려지지 않습니다."}
      </Typography.Text>
      {refusedLines.length > 0 && (
        <Alert
          type="error"
          showIcon
          title="문장을 쓸 수 없습니다"
          description={
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {refusedLines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          }
        />
      )}
      {current && test.data && <Outcome result={test.data} onPick={onPick} />}
    </Space>
  );
}

const where = (seq: number, item: string | null) => `문장 ${seq}${item ? ` · ${item}` : ""}`;

function Outcome({ result, onPick }: { result: SyncTestOut; onPick: (index: number) => void }) {
  const counts = (
    <ul style={{ margin: 0, paddingLeft: 20, ...small }}>
      {result.results.map((r) => (
        <li key={where(r.seq, r.itemName)}>{`${where(r.seq, r.itemName)} · ${r.rowCount}행`}</li>
      ))}
    </ul>
  );
  if (result.ok || !result.error)
    return <Alert type="success" showIcon title="테스트 성공 · 전체 롤백" description={counts} />;
  const e = result.error;
  return (
    <Alert
      type="error"
      showIcon
      title={`${where(e.seq, e.itemName)} 실패`}
      description={
        <Space orientation="vertical" size={4}>
          <span style={{ fontFamily: MONO, ...small }}>{e.message}</span>
          <span style={small}>전체 문장 롤백 · 운영 데이터에 반영되지 않았습니다.</span>
          <Button size="small" onClick={() => onPick(e.seq - 1)}>
            실패한 문장 확인
          </Button>
        </Space>
      }
    />
  );
}
