import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Select, Space, Table, Tag, Typography } from "antd";
import { TabIntro } from "./TabIntro";
import { useState, type CSSProperties } from "react";
import { Link } from "react-router";
import { ApiError, apiFetch } from "../../api/client";
import type { Dependents, PredecessorList, SystemInfo, VersionDefinition } from "../../api/types";
import { C } from "../../app/theme";

const REFUSED: Record<string, string> = {
  SELF: "자기 자신은 선행이 될 수 없습니다",
  CYCLE: "순환 관계가 생깁니다",
  LINK_IN_USE: "Input 연결이 남아 있어 뺄 수 없습니다",
  UNKNOWN_SYSTEM: "없는 System입니다",
};

const chip: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  height: 20,
  padding: "0 6px",
  borderRadius: 4,
  background: C.chipBg,
  color: C.textStrong,
  fontSize: 11,
  fontWeight: 600,
};

// S8 → 선후행 · 연결 (canvas "S8 선후행 · 연결 탭"): the predecessor list (saved at once, not
// versioned), the Input links of the Draft or latest version (edited in 입력 정의), and the
// successors that refer to this System's Inputs (spec.md → 선후행 관계).
export function DepsTab({ system }: { system: SystemInfo }) {
  const qc = useQueryClient();
  const predsKey = ["admin", "predecessors", system.id];
  const preds = useQuery({
    queryKey: predsKey,
    queryFn: () => apiFetch<PredecessorList>(`/admin/systems/${system.id}/predecessors`),
  });
  const systems = useQuery({
    queryKey: ["admin", "systems"],
    queryFn: () => apiFetch<SystemInfo[]>("/admin/systems"),
  });
  const versionUrl =
    system.draftVersionId != null
      ? `/admin/systems/${system.id}/draft`
      : system.latestVersionId != null
        ? `/admin/versions/${system.latestVersionId}`
        : null;
  const defn = useQuery({
    queryKey: ["admin", "deps-definition", versionUrl],
    queryFn: () => apiFetch<VersionDefinition>(versionUrl!),
    enabled: versionUrl != null,
  });
  const dependents = useQuery({
    queryKey: ["admin", "dependents", system.id],
    queryFn: () => apiFetch<Dependents>(`/admin/systems/${system.id}/dependents`),
  });
  const [adding, setAdding] = useState<number>();
  const [refused, setRefused] = useState<string[]>([]);
  const save = useMutation({
    meta: { silent: true },
    mutationFn: (systemIds: number[]) =>
      apiFetch(`/admin/systems/${system.id}/predecessors`, {
        method: "PUT",
        body: { systemIds },
      }),
    onSuccess: () => {
      setRefused([]);
      setAdding(undefined);
      qc.invalidateQueries({ queryKey: predsKey });
    },
    onError: (e) =>
      setRefused(
        e instanceof ApiError && e.fields.length
          ? e.fields.map(
              (f) => `${REFUSED[f.reason] ?? f.reason}${f.detail ? ` (${f.detail})` : ""}`,
            )
          : [e.message],
      ),
  });

  const current = preds.data?.predecessors ?? [];
  const ids = current.map((p) => p.systemId);
  const links = (defn.data?.sections ?? []).flatMap((s) =>
    s.inputs.filter((i) => i.reuse).map((i) => ({ ...i, section: s.sectionKey })),
  );
  const refs = dependents.data?.references ?? [];

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <TabIntro
        title="선후행 · 연결"
        desc="다른 System과의 선후행 관계와 Input 값 재사용을 확인합니다."
        note="독립적으로 사용하는 System이면 설정하지 않아도 됩니다. 선행 목록은 즉시 저장되고, Input 연결은 입력 정의의 Draft에서 편집합니다."
      />
      <div className="reg-side-layout" style={{ "--reg-side": "340px" } as CSSProperties}>
        <Space orientation="vertical" size={12} style={{ minWidth: 0 }}>
          <Card size="small" role="region" aria-label="선행 System">
            <Space orientation="vertical" size={10} style={{ width: "100%" }}>
              <div className="reg-card-head">
                <b className="reg-nowrap">선행 System</b>
                <Typography.Text type="secondary">
                  이 System을 등록하기 전에 필요한 System
                </Typography.Text>
                <span style={{ flexGrow: 1 }} />
                <Select
                  aria-label="선행 추가"
                  showSearch
                  optionFilterProp="label"
                  placeholder="System 이름 검색"
                  style={{ width: 200 }}
                  value={adding}
                  onChange={setAdding}
                  options={(systems.data ?? [])
                    .filter((s) => s.id !== system.id && !ids.includes(s.id))
                    .map((s) => ({ value: s.id, label: s.systemName, title: s.systemName }))}
                />
                <Button
                  size="small"
                  disabled={adding == null}
                  loading={save.isPending}
                  onClick={() => adding != null && save.mutate([...ids, adding])}
                >
                  추가
                </Button>
              </div>
              <Space wrap>
                {current.length === 0 && <Typography.Text type="secondary">없음</Typography.Text>}
                {current.map((p) => (
                  <Tag key={p.systemId} style={{ fontSize: 13, padding: "2px 8px" }}>
                    {`${p.systemName} · ${p.scope}`}
                    {system.scope === "P" && p.scope === "PR" && (
                      // spec.md → PR 선행 → P 후행
                      <span style={{ marginLeft: 6, fontSize: 11, color: C.muted }}>
                        등록 안내 전용 · 연결 불가
                      </span>
                    )}
                    <Button
                      type="text"
                      size="small"
                      aria-label={`${p.systemName} 빼기`}
                      style={{ marginLeft: 4, height: 18, padding: "0 4px" }}
                      onClick={() => save.mutate(ids.filter((id) => id !== p.systemId))}
                    >
                      ✕
                    </Button>
                  </Tag>
                ))}
              </Space>
              {refused.map((r) => (
                <Typography.Text key={r} style={{ color: C.incText }}>
                  {r}
                </Typography.Text>
              ))}
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                순환 관계는 저장할 때 막습니다 · 선행 목록은 바로 저장됩니다
              </Typography.Text>
            </Space>
          </Card>
          <Card size="small" role="region" aria-label="Input 연결">
            <Space orientation="vertical" size={10} style={{ width: "100%" }}>
              <div className="reg-card-head">
                <b className="reg-nowrap">Input 연결</b>
                <Typography.Text type="secondary">
                  {`선행 System의 값을 이 System Input에 재사용 · ${
                    system.draftVersionId != null
                      ? "Draft"
                      : `발행 v${system.latestVersionNo ?? "-"}`
                  } 기준`}
                </Typography.Text>
              </div>
              <Table
                size="small"
                pagination={false}
                rowKey="inputKey"
                locale={{ emptyText: "연결된 Input이 없습니다" }}
                dataSource={links}
                columns={[
                  {
                    title: "이 System Input",
                    key: "input",
                    render: (_, i) => (
                      <Space size={6}>
                        <span className="mono">{i.inputKey}</span>
                        <span style={chip}>{i.type}</span>
                      </Space>
                    ),
                  },
                  { title: "방식", key: "mode", render: (_, i) => <Tag>{i.reuse!.mode}</Tag> },
                  {
                    title: "선행 Input",
                    key: "source",
                    render: (_, i) => (
                      <span className="mono">{`${i.reuse!.systemCode}.${i.reuse!.inputKey}`}</span>
                    ),
                  },
                ]}
              />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                LINK = 읽기 전용, 선행 값을 항상 따라감 · PREFILL = 비어 있을 때 복사 후 수정 가능 ·
                연결은 입력 정의 탭의 속성 패널에서 바꾸고 새 버전으로 발행합니다
              </Typography.Text>
              <Link to={`/admin/systems/${system.id}?tab=inputs`}>입력 정의에서 연결하기 →</Link>
            </Space>
          </Card>
        </Space>
        <Card size="small" role="region" aria-label="이 System을 참조하는 후행">
          <Space orientation="vertical" size={10} style={{ width: "100%" }}>
            <b>이 System을 참조하는 후행</b>
            {(dependents.data?.successors ?? []).length === 0 && (
              <Typography.Text type="secondary">없음</Typography.Text>
            )}
            {(dependents.data?.successors ?? []).map((s) => {
              const mine = refs.filter((r) => r.systemId === s.systemId);
              return (
                <div
                  key={s.systemId}
                  style={{ padding: "10px 12px", border: `1px solid ${C.line}`, borderRadius: 6 }}
                >
                  <div>
                    <b>{s.systemName}</b> <span style={chip}>{s.scope}</span>
                  </div>
                  {mine.length === 0 ? (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      참조 Input 없음
                    </Typography.Text>
                  ) : (
                    mine.map((r) => (
                      <div
                        key={`${r.version}-${r.inputKey}`}
                        className="mono"
                        style={{ fontSize: 12, color: C.muted }}
                      >
                        {`${r.sourceInputKey} → ${r.systemName}.${r.inputKey} (${r.mode}, ${r.version})`}
                      </div>
                    ))
                  )}
                </div>
              );
            })}
            {refs.length > 0 && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {`참조되는 Input(${[...new Set(refs.map((r) => r.sourceInputKey))].join(", ")})을 입력 정의에서 지우거나 바꾸면 경고합니다`}
              </Typography.Text>
            )}
            <Link to={`/admin/graph?focus=${system.id}`}>의존 그래프에서 보기 →</Link>
          </Space>
        </Card>
      </div>
    </Space>
  );
}
