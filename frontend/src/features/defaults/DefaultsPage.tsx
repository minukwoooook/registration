import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Select, Space, Spin, Table, Tabs, Typography } from "antd";
import { useState, type CSSProperties } from "react";
import { useSearchParams } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { DefaultRow, SystemDefaultPtypes, SystemInfo } from "../../api/types";
import { C } from "../../app/theme";
import { ApplyExistingDialog } from "../systems/ApplyExistingDialog";

const SCOPE_LABEL: Record<string, string> = { P: "Project 공통", PR: "Revision별" };
const chip: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  height: 20,
  padding: "0 6px",
  borderRadius: 4,
  background: C.chipBg,
  fontSize: 11,
  fontWeight: 600,
  whiteSpace: "nowrap",
};
const pill = (look: CSSProperties): CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  height: 18,
  padding: "0 8px",
  borderRadius: 9,
  fontSize: 12,
  ...look,
});

// S10 기본 구성 (/admin/defaults?ptype=, canvas A11): one tab per Product Type with its Default
// Systems. P Systems register when a Project is made, PR Systems when a Revision is; a change
// reaches existing Projects only through [미리보기 후 적용…].
export function DefaultsPage() {
  const lookups = useLookups();
  const [params, setParams] = useSearchParams();
  const counts = useQuery({
    queryKey: ["admin", "default-ptypes"],
    queryFn: () => apiFetch<SystemDefaultPtypes[]>("/admin/default-ptypes"),
  });
  if (!lookups.data || !counts.data) return <Spin />;
  const types = lookups.data.productTypes;
  const current = types.some((t) => t.code === params.get("ptype"))
    ? params.get("ptype")!
    : types[0]?.code;
  const count = (code: string) => counts.data.filter((s) => s.productTypes.includes(code)).length;

  return (
    <Tabs
      type="card"
      activeKey={current}
      onChange={(code) => setParams({ ptype: code })}
      destroyOnHidden
      items={types.map((t) => ({
        key: t.code,
        label: `${t.name} · ${count(t.code)}`,
        children: <ProductTypeDefaults code={t.code} name={t.name} />,
      }))}
    />
  );
}

function ProductTypeDefaults({ code, name }: { code: string; name: string }) {
  const qc = useQueryClient();
  const key = ["admin", "ptype-defaults", code];
  const rows = useQuery({
    queryKey: key,
    queryFn: () => apiFetch<DefaultRow[]>(`/admin/product-types/${code}/defaults`),
  });
  const systems = useQuery({
    queryKey: ["admin", "systems"],
    queryFn: () => apiFetch<SystemInfo[]>("/admin/systems"),
  });
  const save = useMutation({
    mutationFn: (systemIds: number[]) =>
      apiFetch<DefaultRow[]>(`/admin/product-types/${code}/defaults`, {
        method: "PUT",
        body: { systemIds },
      }),
    onSuccess: (data) => {
      qc.setQueryData(key, data);
      qc.invalidateQueries({ queryKey: ["admin", "default-ptypes"] });
    },
  });
  const [adding, setAdding] = useState<number | null>(null);
  const [applying, setApplying] = useState(false);

  if (!rows.data || !systems.data) return <Spin />;
  const listed = rows.data.map((r) => r.systemId);
  const candidates = systems.data.filter((s) => !listed.includes(s.id));

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <Card size="small">
        <Space orientation="vertical" size={10} style={{ width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Typography.Text type="secondary">
              {name} Project가 생기면 Project 공통 System은 즉시, Revision별 System은 Revision이
              생길 때마다 자동 등록
            </Typography.Text>
            <span style={{ flexGrow: 1 }} />
            <Select
              aria-label="추가할 System"
              placeholder="System 이름 검색"
              showSearch
              optionFilterProp="label"
              style={{ width: 200 }}
              value={adding ?? undefined}
              onChange={(v: number) => setAdding(v)}
              options={candidates.map((s) => ({
                value: s.id,
                label: s.systemName,
                title: s.systemName,
              }))}
            />
            <Button
              size="small"
              disabled={adding == null}
              onClick={() => {
                save.mutate([...listed, adding!]);
                setAdding(null);
              }}
            >
              추가
            </Button>
          </div>
          <Table<DefaultRow>
            rowKey="systemId"
            size="small"
            pagination={false}
            dataSource={rows.data}
            locale={{ emptyText: "기본 System이 없습니다" }}
            columns={[
              { title: "System", key: "name", render: (_, r) => <b>{r.systemName}</b> },
              {
                title: "등록 단위",
                key: "scope",
                render: (_, r) => <span style={chip}>{SCOPE_LABEL[r.scope]}</span>,
              },
              {
                title: "선행",
                key: "preds",
                render: (_, r) =>
                  r.predecessors.length ? (
                    <Space size={8} wrap>
                      {r.predecessors.map((p) => (
                        <span key={p.systemId}>
                          <span>{p.systemName}</span>{" "}
                          {p.inDefaults ? (
                            <span aria-label="기본 구성에 있음">✓</span>
                          ) : (
                            <span
                              style={pill({
                                border: `1.5px solid ${C.warn}`,
                                color: C.incText,
                                fontWeight: 700,
                              })}
                            >
                              기본 구성에 없음
                            </span>
                          )}
                        </span>
                      ))}
                    </Space>
                  ) : (
                    <Typography.Text type="secondary">없음</Typography.Text>
                  ),
              },
              { title: "담당", key: "owners", render: (_, r) => r.ownerNames.join(", ") || "─" },
              {
                title: "기본값 없는 필수 Input",
                key: "missing",
                render: (_, r) =>
                  r.requiredWithoutDefault ? (
                    <span
                      aria-label={`기본값 없는 필수 Input ${r.requiredWithoutDefault}`}
                      style={pill({
                        background: C.incBg,
                        border: `1px solid ${C.incLine}`,
                        color: C.incText,
                      })}
                    >
                      {r.requiredWithoutDefault}
                    </span>
                  ) : (
                    0
                  ),
              },
              {
                key: "remove",
                width: 70,
                render: (_, r) => (
                  <Button
                    type="link"
                    size="small"
                    onClick={() => save.mutate(listed.filter((id) => id !== r.systemId))}
                  >
                    제외
                  </Button>
                ),
              },
            ]}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            "기본값 없는 필수 Input" = 자동 등록 직후 입력 필요로 남는 항목 수
          </Typography.Text>
        </Space>
      </Card>
      <Card size="small">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div>
            <b>기존 진행 중 Project에 적용</b>
            <div style={{ fontSize: 12, color: C.muted }}>
              목록 변경은 신규 Project부터 반영 · 기존 {name} 진행 중 Project에서 빠진 기본 System을
              등록합니다
            </div>
          </div>
          <span style={{ flexGrow: 1 }} />
          <Button onClick={() => setApplying(true)}>미리보기 후 적용…</Button>
        </div>
      </Card>
      {applying && (
        <ApplyExistingDialog
          productTypes={[{ code, name }]}
          onApplied={() => qc.invalidateQueries({ queryKey: key })}
          onClose={() => setApplying(false)}
        />
      )}
    </Space>
  );
}
