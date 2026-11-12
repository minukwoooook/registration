import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Collapse, Modal, Space, Spin, Table, Tag, Typography } from "antd";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { apiFetch } from "../../api/client";
import type {
  SyncHistEntry,
  SyncHistory,
  SyncQuery,
  SystemInfo,
  VersionDefinition,
} from "../../api/types";
import { C, MONO, STATE } from "../../app/theme";
import { type ItemSection } from "./syncModel";
import { StatementList, SyncResults } from "./SyncResults";
import { SyncSettings } from "./SyncSettings";

const time = (at: string | null | undefined) => (at ? at.slice(0, 19).replace("T", " ") : "");
const small = { fontSize: 12 } as const;
const scrollTo = (id: string) =>
  document.getElementById(id)?.scrollIntoView?.({ behavior: "smooth" });

// S8 → Sync (ui/screens.md → S8 Sync, spec → Sync Query). Saved in the tab, apart from the Draft.
export function SyncTab({
  system,
  onDirtyChange,
}: {
  system: SystemInfo;
  /** Whether the Sync settings have unsaved changes (the page marks the tab and guards leaving). */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const key = ["admin", "sync-query", system.id];
  const data = useQuery({
    queryKey: key,
    queryFn: () => apiFetch<SyncQuery>(`/admin/systems/${system.id}/sync-query`),
  });
  // Statements run per Item of the latest definition's Item Sections (the Draft before the first
  // publish), as the server checks them (api.md → sync-query).
  const defUrl =
    system.latestVersionId != null
      ? `/admin/versions/${system.latestVersionId}`
      : system.draftVersionId != null
        ? `/admin/systems/${system.id}/draft`
        : null;
  const defn = useQuery({
    queryKey: ["admin", "sync-definition", defUrl],
    queryFn: () => apiFetch<VersionDefinition>(defUrl!),
    enabled: defUrl != null,
  });
  const sections: ItemSection[] = (defn.data?.sections ?? [])
    .filter((s) => s.subcatType)
    .map((s) => ({
      sectionKey: s.sectionKey,
      name: s.name,
      inputKeys: s.inputs.map((i) => i.inputKey),
    }));
  const changed = () => {
    qc.invalidateQueries({ queryKey: ["admin", "system", system.id] });
    qc.invalidateQueries({ queryKey: ["admin", "systems"] });
    qc.invalidateQueries({ queryKey: ["admin", "sync-history", system.id] });
  };
  const resume = useMutation({
    mutationFn: () => apiFetch(`/admin/systems/${system.id}/sync-resume`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key });
      changed();
    },
  });

  if (!data.data || (defUrl != null && !defn.data)) return <Spin />;
  const q = data.data;
  const stop = q.stop;
  const fails = system.sync.unresolvedFailures;
  const askResume = () =>
    Modal.confirm({
      title: "Sync를 재개할까요?",
      content:
        "저장하지 않은 쿼리는 적용되지 않습니다. 멈춘 동안의 변경은 재개 뒤 5분 안에 반영됩니다.",
      okText: "재개",
      cancelText: "취소",
      onOk: () => resume.mutate(),
    });

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <div className="reg-card-head">
        <Space orientation="vertical" size={2}>
          <Space size={8}>
            <Typography.Text strong className="reg-nowrap" style={{ fontSize: 16 }}>
              Sync Query
            </Typography.Text>
            {stop ? (
              <Tag color="error">Sync 멈춤</Tag>
            ) : (
              <Tag color={q.use ? "processing" : "default"}>{q.use ? "사용 중" : "사용 안 함"}</Tag>
            )}
          </Space>
          <Typography.Text type="secondary" style={small}>
            등록 완료와 값 변경을 System 운영 테이블에 반영합니다.
          </Typography.Text>
        </Space>
        <Space style={{ marginLeft: "auto" }}>
          <Button type="link" size="small" onClick={() => scrollTo("sync-results")}>
            실행 결과
            {fails > 0 && <span style={{ color: STATE.error.fg }}>{` · 실패 ${fails}건`}</span>}
          </Button>
          <Button type="link" size="small" onClick={() => scrollTo("sync-history")}>
            변경 이력
          </Button>
        </Space>
      </div>
      <div
        style={{
          padding: "8px 12px",
          borderRadius: 7,
          background: C.headBg,
          border: `1px solid ${C.line}`,
          fontSize: 12,
          color: C.muted,
        }}
      >
        Sync는 System 단위 설정입니다. 이 탭에서 별도로 저장하며 Input Draft 저장·버전 발행에
        포함되지 않습니다.
      </div>
      {stop && (
        <Alert
          type="error"
          showIcon
          title="Sync가 멈춰 있습니다. 권한·테이블·컬럼 오류는 모든 건에서 같아 실행을 멈췄습니다."
          description={
            <Space orientation="vertical" size={2} style={small}>
              <span>
                {[
                  `멈춘 시각 ${time(stop.stoppedAt)}`,
                  [stop.projectDisplayName, stop.revisionName].filter(Boolean).join(" / "),
                  stop.failSeq != null
                    ? `문장 ${stop.failSeq}${stop.failItemName ? ` · ${stop.failItemName}` : ""}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {stop.error && <span style={{ fontFamily: MONO }}>{stop.error}</span>}
              <span>
                권한을 수정했다면 재개하세요. 쿼리를 고쳐 저장해도 재개됩니다. 멈춘 동안의 변경은
                재개 뒤 5분 안에 반영됩니다.
              </span>
            </Space>
          }
          action={
            <Button size="small" danger onClick={askResume} loading={resume.isPending}>
              재개
            </Button>
          }
        />
      )}
      <SyncSettings
        key={q.updatedAt ?? ""}
        systemId={system.id}
        scope={system.scope}
        data={q}
        sections={sections}
        onDirtyChange={onDirtyChange}
        onSaved={(next) => {
          qc.setQueryData(key, next);
          changed();
        }}
      />
      <SyncResults
        systemId={system.id}
        use={q.use}
        stopped={!!stop}
        failOnly={params.get("result") === "fail"}
      />
      <History systemId={system.id} />
    </Space>
  );
}

// 변경 이력: each save of the settings, newest first (api.md → sync-query/history).
function History({ systemId }: { systemId: number }) {
  const [shown, setShown] = useState<SyncHistEntry | null>(null);
  const hist = useInfiniteQuery({
    queryKey: ["admin", "sync-history", systemId],
    queryFn: ({ pageParam }) =>
      apiFetch<SyncHistory>(
        `/admin/systems/${systemId}/sync-query/history${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`,
      ),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const entries = hist.data?.pages.flatMap((p) => p.entries) ?? [];
  const latest = entries[0]?.histId;
  return (
    <Card styles={{ body: { padding: 0 } }} id="sync-history">
      <Collapse
        ghost
        items={[
          {
            key: "history",
            label: `변경 이력 ${entries.length}${hist.hasNextPage ? "+" : ""}건 · 저장 시점의 문장과 사용 여부`,
            children: (
              <>
                <Table
                  size="small"
                  rowKey="histId"
                  pagination={false}
                  dataSource={entries}
                  columns={[
                    { title: "시각", key: "at", render: (_, e) => time(e.changedAt) },
                    { title: "변경자", key: "by", render: (_, e) => e.changedBy },
                    {
                      title: "사용 여부",
                      key: "use",
                      render: (_, e) => (e.use ? "사용" : "사용 안 함"),
                    },
                    { title: "문장 수", key: "n", render: (_, e) => `${e.statements.length}개` },
                    {
                      title: "",
                      key: "actions",
                      render: (_, e) => (
                        <Space size={6}>
                          {e.histId === latest && <Tag>현재 설정</Tag>}
                          <Button size="small" onClick={() => setShown(e)}>
                            문장 보기
                          </Button>
                        </Space>
                      ),
                    },
                  ]}
                />
                {hist.hasNextPage && (
                  <Button
                    size="small"
                    onClick={() => hist.fetchNextPage()}
                    style={{ marginTop: 8 }}
                  >
                    더 보기
                  </Button>
                )}
              </>
            ),
          },
        ]}
      />
      {shown && (
        <Modal
          open
          title={`${time(shown.changedAt)} · ${shown.changedBy} · ${shown.use ? "사용" : "사용 안 함"}`}
          onCancel={() => setShown(null)}
          footer={null}
          width={760}
        >
          <StatementList statements={shown.statements} />
        </Modal>
      )}
    </Card>
  );
}
