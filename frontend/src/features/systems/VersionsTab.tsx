import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Checkbox, Modal, Select, Spin, Table, Tag, Typography, message } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type {
  VersionApplyItem,
  VersionApplyPreview,
  VersionApplyReason,
  VersionApplyResult,
  VersionDefinition,
  VersionSummary,
} from "../../api/types";
import { C } from "../../app/theme";
import { StatusBadge } from "../../components/StatusBadge";
import { statusText } from "../../components/statusText";
import { changeLabel } from "./labels";

const STATE: Record<string, { text: string; color?: string }> = {
  DRAFT: { text: "작성 중", color: "gold" },
  PUBLISHED: { text: "발행", color: "blue" },
  RETIRED: { text: "종료" },
};

const vname = (v: VersionSummary) => (v.versionNo != null ? `v${v.versionNo}` : "Draft");
const day = (iso: string) => `${iso.slice(5, 7)}-${iso.slice(8, 10)}`;

function where(r: VersionApplyReason) {
  if (r.inputKey == null) return `${r.sectionKey} Item 수`;
  return r.item ? `${r.inputKey}(${r.item})` : r.inputKey;
}

/** The 변화 column (spec.md → 일괄 적용: 기본값으로 채워질 칸, 새 누락, 해소되는 누락). */
function reasonText(i: VersionApplyItem): string {
  const parts = i.reasons.map((r) => {
    if (r.kind === "DEFAULT_FILLED") return `${where(r)} 기본값 ${r.values.join(", ")}`;
    if (r.kind === "MISSING_ADDED")
      return r.inputKey == null ? `${where(r)} 부족` : `${where(r)} 필수 누락 추가`;
    return `${where(r)} 누락 해소`;
  });
  if (!i.selectedByDefault) parts.unshift(`기본 제외 (${statusText(i.currentStatus)})`);
  return parts.join(" · ") || "변화 없음";
}

function Kpi({
  id,
  label,
  value,
  warn,
}: {
  id: string;
  label: string;
  value: number;
  warn?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        padding: "10px 16px",
        background: "#fff",
        border: `1px solid ${C.line}`,
        borderRadius: 8,
        minWidth: 110,
      }}
    >
      <span style={{ fontSize: 12, color: C.textStrong }}>{label}</span>
      <span
        data-testid={id}
        style={{ fontSize: 22, fontWeight: 700, color: warn ? C.incText : C.text }}
      >
        {value}
      </span>
    </div>
  );
}

const card = {
  background: "#fff",
  border: `1px solid ${C.line}`,
  borderRadius: 8,
  padding: "14px 16px",
  display: "flex",
  flexDirection: "column" as const,
  gap: 10,
};

function ChangeSummary({ version, before }: { version: VersionSummary; before?: VersionSummary }) {
  const def = useQuery({
    queryKey: ["admin", "version", version.versionId],
    queryFn: () => apiFetch<VersionDefinition>(`/admin/versions/${version.versionId}`),
  });
  const title = before
    ? `${vname(before)} → ${vname(version)} 변경 요약`
    : `${vname(version)} 변경 요약`;
  return (
    <div style={{ borderTop: `1px solid ${C.lineSoft}`, paddingTop: 8 }}>
      <Typography.Text strong style={{ fontSize: 13 }}>
        {title}
      </Typography.Text>
      {def.isPending ? (
        <Spin size="small" />
      ) : def.data?.changes.length ? (
        <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12, lineHeight: 1.7 }}>
          {def.data.changes.map((c, i) => (
            <li key={i}>{changeLabel(c)}</li>
          ))}
        </ul>
      ) : (
        <div style={{ fontSize: 12, color: C.muted }}>변경 없음</div>
      )}
    </div>
  );
}

function ApplyPreviewCard({
  latest,
  sources,
}: {
  latest: VersionSummary;
  sources: VersionSummary[];
}) {
  const qc = useQueryClient();
  const [fromId, setFromId] = useState(sources[0].versionId);
  const from = sources.find((v) => v.versionId === fromId) ?? sources[0];
  const preview = useQuery({
    queryKey: ["admin", "apply-preview", latest.versionId, from.versionId],
    queryFn: () =>
      apiFetch<VersionApplyPreview>(`/admin/versions/${latest.versionId}/apply-preview`, {
        method: "POST",
        body: { fromVersionIds: [from.versionId] },
      }),
  });
  const items = preview.data?.items ?? [];
  // The user's ticks over the default selection (INCOMPLETE and IN_PROGRESS).
  const [ticks, setTicks] = useState<Map<number, boolean>>(new Map());
  const isPicked = (i: VersionApplyItem) => ticks.get(i.registrationId) ?? i.selectedByDefault;
  const [confirming, setConfirming] = useState(false);
  const chosen = items.filter(isPicked);
  const apply = useMutation({
    mutationFn: () =>
      apiFetch<VersionApplyResult>(`/admin/versions/${latest.versionId}/apply`, {
        method: "POST",
        body: { registrationIds: chosen.map((i) => i.registrationId) },
      }),
    onSuccess: (r) => {
      const retired = r.retired.length ? ` · ${r.retired.map((n) => `v${n}`).join(", ")} 종료` : "";
      message.success(`${r.applied}건을 ${vname(latest)}로 적용했습니다${retired}`);
      setConfirming(false);
      qc.invalidateQueries({ queryKey: ["admin", "versions"] });
      qc.invalidateQueries({ queryKey: ["admin", "apply-preview"] });
      qc.invalidateQueries({ queryKey: ["admin", "system"] });
    },
  });
  const toggle = (id: number, on: boolean) => setTicks((m) => new Map(m).set(id, on));

  return (
    <div style={{ ...card, flexGrow: 1 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Typography.Text
          strong
        >{`${vname(from)} → ${vname(latest)} 일괄 적용 미리보기`}</Typography.Text>
        <Typography.Text type="secondary">{`${vname(from)}를 따르는 등록 ${from.registrationCount}건`}</Typography.Text>
        <span style={{ flexGrow: 1 }} />
        <span style={{ fontSize: 12, color: C.textStrong }}>대상 버전</span>
        <Select
          aria-label="대상 버전"
          size="small"
          value={from.versionId}
          onChange={setFromId}
          options={sources.map((v) => ({ value: v.versionId, label: vname(v) }))}
          style={{ width: 90 }}
        />
      </div>
      {preview.isPending ? (
        <Spin />
      ) : (
        <>
          <div style={{ display: "flex", gap: 10 }}>
            <Kpi id="kpi-selected" label="선택" value={chosen.length} />
            <Kpi
              id="kpi-incomplete"
              label="적용 후 입력 필요"
              value={chosen.filter((i) => i.afterStatus === "INCOMPLETE").length}
              warn
            />
            <Kpi
              id="kpi-defaults"
              label="기본값 자동 채움"
              value={chosen.filter((i) => i.defaultsFilled > 0).length}
            />
          </div>
          <Table<VersionApplyItem>
            size="small"
            pagination={false}
            rowKey="registrationId"
            dataSource={items}
            columns={[
              {
                key: "pick",
                width: 32,
                render: (_, i) => (
                  <Checkbox
                    aria-label="적용 대상"
                    checked={isPicked(i)}
                    onChange={(e) => toggle(i.registrationId, e.target.checked)}
                  />
                ),
              },
              {
                title: "등록",
                key: "reg",
                render: (_, i) => (
                  <b>
                    {i.revisionName
                      ? `${i.projectDisplayName}/${i.revisionName}`
                      : i.projectDisplayName}
                  </b>
                ),
              },
              {
                title: "현재",
                key: "now",
                render: (_, i) => (
                  <StatusBadge status={i.currentStatus} missingCount={i.currentMissing} />
                ),
              },
              {
                title: "적용 후",
                key: "after",
                render: (_, i) => (
                  <StatusBadge status={i.afterStatus} missingCount={i.afterMissing} />
                ),
              },
              {
                title: "변화",
                key: "why",
                render: (_, i) => (
                  <span style={{ fontSize: 12, color: C.muted }}>{reasonText(i)}</span>
                ),
              },
            ]}
          />
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button type="primary" disabled={!chosen.length} onClick={() => setConfirming(true)}>
              {`선택 ${chosen.length}건을 ${vname(latest)}로 적용`}
            </Button>
          </div>
          <div style={{ fontSize: 12, color: C.muted }}>
            적용하면 버전만 바뀌고 값은 보존합니다 · 새 Input은 기본값으로 채웁니다 · 빠진 Input의
            값은 담당자 View에서 IN_VERSION_YN=N
          </div>
        </>
      )}
      <Modal
        open={confirming}
        title={`${chosen.length}건을 ${vname(latest)}로 적용할까요?`}
        okText="적용"
        cancelText="취소"
        okButtonProps={{ loading: apply.isPending }}
        onOk={() => apply.mutate()}
        onCancel={() => setConfirming(false)}
      >
        {`적용 후 입력 필요 ${chosen.filter((i) => i.afterStatus === "INCOMPLETE").length}건`}
      </Modal>
    </div>
  );
}

// S8 → 버전 · 일괄 적용 (spec.md → 버전 관리, 일괄 적용; canvas A8). Publishing lands here.
export function VersionsTab({ systemId }: { systemId: number }) {
  const versions = useQuery({
    queryKey: ["admin", "versions", systemId],
    queryFn: () => apiFetch<VersionSummary[]>(`/admin/systems/${systemId}/versions`),
  });
  const list = versions.data ?? [];
  const published = list.filter((v) => v.state !== "DRAFT");
  const latest = list.find((v) => v.state === "PUBLISHED");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = list.find((v) => v.versionId === selectedId) ?? latest ?? list[0];
  if (!versions.data) return <Spin />;

  const before = (v: VersionSummary) =>
    v.state === "DRAFT" ? latest : published.find((x) => (x.versionNo ?? 0) < (v.versionNo ?? 0));
  const sources = published.filter(
    (v) => v !== latest && v.state === "PUBLISHED" && v.registrationCount > 0,
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {latest && sources.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 14px",
            background: C.draftBg,
            border: `1px solid ${C.incLine}`,
            borderRadius: 8,
          }}
        >
          <StatusBadge status="IN_PROGRESS" />
          <span>{`${vname(latest)} 발행됨 · 옛 버전을 따르는 등록에 적용할지 선택하세요`}</span>
        </div>
      )}
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
        <div style={{ ...card, width: 330, flexShrink: 0 }}>
          <b>버전</b>
          <ul
            style={{
              listStyle: "none",
              margin: 0,
              padding: 0,
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            {list.map((v) => {
              const on = v === selected;
              return (
                <li
                  key={v.versionId}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 6,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    background: on ? C.primarySoft : undefined,
                    boxShadow: on ? `inset 3px 0 0 ${C.primary}` : undefined,
                  }}
                >
                  <Button
                    type="link"
                    size="small"
                    style={{ padding: 0, fontWeight: 700 }}
                    onClick={() => setSelectedId(v.versionId)}
                  >
                    {vname(v)}
                  </Button>
                  <Tag color={STATE[v.state]?.color}>{STATE[v.state]?.text ?? v.state}</Tag>
                  <span style={{ fontSize: 12, color: C.muted }}>
                    {[
                      v.publishedAt ? `${day(v.publishedAt)} ${v.publishedBy}` : null,
                      v.state === "DRAFT" ? null : `등록 ${v.registrationCount}`,
                      v.note,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              );
            })}
          </ul>
          {selected && <ChangeSummary version={selected} before={before(selected)} />}
        </div>
        {latest && sources.length > 0 ? (
          <ApplyPreviewCard key={latest.versionId} latest={latest} sources={sources} />
        ) : (
          <div style={{ ...card, flexGrow: 1, color: C.muted }}>
            적용할 옛 버전의 등록이 없습니다
          </div>
        )}
      </div>
    </div>
  );
}
