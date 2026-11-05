import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  Collapse,
  Input,
  Modal,
  Space,
  Spin,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { useState } from "react";
import { Link } from "react-router";
import { apiFetch } from "../../api/client";
import type {
  SyncHistEntry,
  SyncRunEntry,
  SyncRuns,
  SyncStateEntry,
  SyncStates,
} from "../../api/types";
import { C, MONO, STATE } from "../../app/theme";

const time = (at: string | null | undefined) => (at ? at.slice(0, 19).replace("T", " ") : "—");
const small = { fontSize: 12 } as const;

type Look = keyof typeof STATE;
/** Sync 상태 배지 (ui/screens.md → S8 Sync 실행 결과); 재시도 대기 is a PENDING after a failed try. */
function stateOf(e: SyncStateEntry): { label: string; look: Look } {
  switch (e.state) {
    case "PENDING":
      return e.tryCount > 0
        ? { label: "재시도 대기", look: "warn" }
        : { label: "대기", look: "end" };
    case "RUNNING":
      return { label: "실행 중", look: "progress" };
    case "DONE":
      return { label: "반영됨", look: "ok" };
    case "SKIPPED":
      return { label: "건너뜀", look: "off" };
    case "FAILED":
      return { label: "실패", look: "error" };
  }
}

export function SyncBadge({ label, look }: { label: string; look: Look }) {
  const s = STATE[look];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 8px",
        borderRadius: 5,
        background: s.bg,
        color: s.fg,
        fontSize: 11,
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ width: 5, height: 5, borderRadius: "50%", background: s.fg }} />
      {label}
    </span>
  );
}

const EVENT: Record<string, string> = { REGISTERED: "등록 완료", CHANGED: "변경" };
const SKIP: Record<string, string> = {
  SYNC_OFF: "Sync 사용 안 함",
  NOT_IN_PROGRESS: "등록 완료 아님",
  REG_DELETED: "삭제된 Registration",
};
const RUN: Record<string, string> = {
  RUNNING: "실행 중",
  OK: "성공",
  FAIL: "실패",
  SKIPPED: "건너뜀",
};
const failedAt = (seq: number | null, item: string | null) =>
  seq == null ? "" : `문장 ${seq}${item ? ` · ${item}` : ""} `;

type Props = {
  systemId: number;
  /** Saved Sync use and stop, which decide whether a failure may be re-run. */
  use: boolean;
  stopped: boolean;
  /** Open on the failures only (S7 "Sync 실패" link: `result=fail`). */
  failOnly: boolean;
};

// S8 Sync → 실행 결과 카드: one row per Registration (api.md → sync-states).
export function SyncResults({ systemId, use, stopped, failOnly }: Props) {
  const qc = useQueryClient();
  const [fail, setFail] = useState(failOnly);
  const [q, setQ] = useState("");
  const [runsOf, setRunsOf] = useState<SyncStateEntry | null>(null);
  const key = ["admin", "sync-states", systemId];
  const states = useInfiniteQuery({
    queryKey: [...key, fail, q],
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams();
      if (fail) p.set("result", "fail");
      if (q.trim()) p.set("q", q.trim());
      if (pageParam) p.set("cursor", pageParam);
      return apiFetch<SyncStates>(`/admin/systems/${systemId}/sync-states?${p}`);
    },
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const retry = useMutation({
    mutationFn: (regId: number) =>
      apiFetch(`/admin/registrations/${regId}/sync-retry`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: ["admin", "system", systemId] });
      qc.invalidateQueries({ queryKey: ["admin", "systems"] });
    },
  });
  const askRetry = (e: SyncStateEntry) =>
    Modal.confirm({
      title: "Sync를 재실행할까요?",
      content:
        "최신 저장된 Sync 설정과 현재 저장된 입력 값으로 다시 실행합니다. 시도 횟수는 0으로 돌아갑니다. 편집 중인 Sync 설정은 쓰지 않습니다.",
      okText: "재실행",
      cancelText: "취소",
      onOk: () => retry.mutate(e.registrationId),
    });
  const retryOff = stopped
    ? "Sync를 재개한 뒤 재실행할 수 있습니다"
    : !use
      ? "Sync를 사용으로 저장한 뒤 재실행할 수 있습니다"
      : null;

  const pages = states.data?.pages ?? [];
  const counts = pages[0]?.counts ?? { all: 0, fail: 0 };
  const entries = pages.flatMap((p) => p.entries);
  const filtered = fail || q.trim() !== "";
  const note = (e: SyncStateEntry) => {
    const r = e.lastRun;
    if (e.state === "FAILED" && r)
      return (
        <Tooltip title={r.error}>
          <span
            style={{
              display: "block",
              color: STATE.error.fg,
              fontFamily: MONO,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              ...small,
            }}
          >
            {failedAt(r.failSeq, r.failItemName)}
            {r.error}
          </span>
        </Tooltip>
      );
    if (e.state === "PENDING")
      return stopped ? "Sync 멈춤 · 재개를 기다리고 있습니다" : "다음 실행을 기다리고 있습니다";
    if (e.state === "RUNNING") return "문장 목록을 실행하고 있습니다";
    if (e.state === "SKIPPED" && r?.skipReason) return SKIP[r.skipReason] ?? r.skipReason;
    return "";
  };

  return (
    <Card styles={{ body: { padding: 0 } }} id="sync-results">
      <div className="reg-card-head" style={{ padding: "12px 16px" }}>
        <Typography.Text strong>실행 결과 {counts.all}건</Typography.Text>
        <Typography.Text type="secondary" style={small}>
          Project·Revision별 최신 반영 상태 · Sync 실패는 등록 완료 상태에 영향을 주지 않습니다.
        </Typography.Text>
        <Button size="small" style={{ marginLeft: "auto" }} onClick={() => states.refetch()}>
          새로고침
        </Button>
      </div>
      <div
        className="reg-card-head"
        style={{ padding: "0 16px", borderTop: `1px solid ${C.line}` }}
      >
        <Tabs
          activeKey={fail ? "fail" : "all"}
          onChange={(k) => setFail(k === "fail")}
          items={[
            { key: "all", label: `전체 ${counts.all}` },
            { key: "fail", label: `실패만 ${counts.fail}` },
          ]}
          style={{ marginBottom: -1 }}
        />
        <Input
          allowClear
          aria-label="Project 또는 Revision 검색"
          placeholder="Project 또는 Revision 검색"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ marginLeft: "auto", maxWidth: 320, fontSize: 12 }}
        />
      </div>
      {!states.data ? (
        <Spin />
      ) : entries.length === 0 ? (
        <div style={{ padding: 50, textAlign: "center" }}>
          {filtered ? (
            <Space orientation="vertical">
              <Typography.Text type="secondary">조건에 맞는 실행 결과가 없습니다.</Typography.Text>
              <Button
                onClick={() => {
                  setFail(false);
                  setQ("");
                }}
              >
                전체 결과 보기
              </Button>
            </Space>
          ) : (
            <Typography.Text type="secondary">
              아직 실행 결과가 없습니다. Sync를 사용으로 저장한 뒤 등록 완료 또는 값 변경이 생기면
              여기에 표시됩니다.
            </Typography.Text>
          )}
        </div>
      ) : (
        <Table
          size="small"
          rowKey="registrationId"
          pagination={false}
          scroll={{ x: "max-content" }}
          dataSource={entries}
          columns={[
            {
              title: "Project/Revision",
              key: "project",
              render: (_, e) => (
                <Space size={6}>
                  {e.registrationDeleted ? (
                    <span>{`${e.projectDisplayName ?? ""} (삭제됨)`}</span>
                  ) : (
                    <Link to={`/registrations/${e.registrationId}`}>{e.projectDisplayName}</Link>
                  )}
                  {e.revisionName && <Tag variant="filled">{e.revisionName}</Tag>}
                </Space>
              ),
            },
            {
              title: "Sync 상태",
              key: "state",
              render: (_, e) => {
                const badge = <SyncBadge {...stateOf(e)} />;
                return e.state === "PENDING" && e.tryCount > 0 && e.nextRunAt ? (
                  <Tooltip title={`다음 실행 ${time(e.nextRunAt)}`}>{badge}</Tooltip>
                ) : (
                  badge
                );
              },
            },
            {
              title: "이벤트",
              key: "event",
              render: (_, e) => (e.event ? (EVENT[e.event] ?? e.event) : "—"),
            },
            { title: "마지막 시도", key: "at", render: (_, e) => time(e.lastRun?.finishedAt) },
            { title: "시도 횟수", key: "tries", render: (_, e) => e.tryCount },
            { title: "영향 행 수", key: "rows", render: (_, e) => e.lastRun?.rowCount ?? "—" },
            {
              title: "오류/안내",
              key: "note",
              render: (_, e) => <div style={{ maxWidth: 360 }}>{note(e)}</div>,
            },
            {
              title: "동작",
              key: "actions",
              render: (_, e) => (
                <Space size={4}>
                  <Button size="small" onClick={() => setRunsOf(e)}>
                    기록
                  </Button>
                  {e.state === "FAILED" && (
                    <Tooltip title={retryOff}>
                      <Button size="small" disabled={!!retryOff} onClick={() => askRetry(e)}>
                        재실행
                      </Button>
                    </Tooltip>
                  )}
                </Space>
              ),
            },
          ]}
        />
      )}
      <div
        className="reg-card-head"
        style={{ padding: "10px 16px", borderTop: `1px solid ${C.line}` }}
      >
        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          {`${entries.length}건 표시 / 전체 ${fail ? counts.fail : counts.all}건`}
        </Typography.Text>
        {states.hasNextPage && (
          <Button
            size="small"
            onClick={() => states.fetchNextPage()}
            loading={states.isFetchingNextPage}
          >
            더 보기
          </Button>
        )}
        <Typography.Text type="secondary" style={{ fontSize: 11, marginLeft: "auto" }}>
          시도 기록 보관 90일 · 시도 횟수는 현재 요청 기준
        </Typography.Text>
      </div>
      {runsOf && <RunsDialog entry={runsOf} onClose={() => setRunsOf(null)} />}
    </Card>
  );
}

// 시도 기록: every attempt of one Registration, newest first (api.md → sync-runs).
function RunsDialog({ entry, onClose }: { entry: SyncStateEntry; onClose: () => void }) {
  const runs = useInfiniteQuery({
    queryKey: ["admin", "sync-runs", entry.registrationId],
    queryFn: ({ pageParam }) =>
      apiFetch<SyncRuns>(
        `/admin/registrations/${entry.registrationId}/sync-runs${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`,
      ),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const list = runs.data?.pages.flatMap((p) => p.entries) ?? [];
  const name = [entry.projectDisplayName, entry.revisionName].filter(Boolean).join(" / ");
  return (
    <Modal open title={`시도 기록 · ${name}`} onCancel={onClose} footer={null} width={760}>
      <Space orientation="vertical" size={10} style={{ width: "100%" }}>
        <Space wrap size={14} style={small}>
          <SyncBadge {...stateOf(entry)} />
          <span>현재 요청의 시도 횟수 {entry.tryCount}</span>
          <span>최근 영향 행 수 {entry.lastRun?.rowCount ?? "—"}</span>
        </Space>
        {entry.state === "FAILED" && entry.tryCount >= 3 && (
          <Typography.Text type="danger" style={small}>
            3회 실패해 자동 재시도가 멈췄습니다. 입력 값이나 쿼리를 고친 뒤 재실행하세요.
          </Typography.Text>
        )}
        {!runs.data ? <Spin /> : list.map((r) => <RunRow key={r.runId} run={r} />)}
        {runs.hasNextPage && (
          <Button size="small" onClick={() => runs.fetchNextPage()}>
            더 보기
          </Button>
        )}
      </Space>
    </Modal>
  );
}

function RunRow({ run }: { run: SyncRunEntry }) {
  return (
    <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>
      <Space wrap size={12} style={small}>
        <span>{time(run.startedAt)}</span>
        <Typography.Text strong style={small}>
          {RUN[run.status] ?? run.status}
          {run.skipReason ? ` · ${SKIP[run.skipReason] ?? run.skipReason}` : ""}
        </Typography.Text>
        <span>시도 {run.tryNo}</span>
        <span>영향 행 수 {run.rowCount ?? "—"}</span>
        {run.event && <span>{EVENT[run.event] ?? run.event}</span>}
      </Space>
      {run.error && (
        <div style={{ color: STATE.error.fg, fontFamily: MONO, ...small, marginTop: 4 }}>
          {failedAt(run.failSeq, run.failItemName) && (
            <span>{failedAt(run.failSeq, run.failItemName)}· </span>
          )}
          {run.error}
        </div>
      )}
      {run.defHistId != null && <DefinitionUsed histId={run.defHistId} />}
    </div>
  );
}

/** "이 시도에 사용한 문장 보기": the Sync definition as saved at that attempt, read-only. */
export function DefinitionUsed({ histId }: { histId: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Collapse
      ghost
      size="small"
      onChange={(keys) => setOpen(keys.length > 0)}
      items={[
        {
          key: "def",
          label: `이 시도에 사용한 문장 보기 · 정의 #${histId}`,
          children: open && <HistStatements histId={histId} />,
        },
      ]}
    />
  );
}

function HistStatements({ histId }: { histId: number }) {
  const hist = useQuery({
    queryKey: ["admin", "sync-def-hist", histId],
    queryFn: () => apiFetch<SyncHistEntry>(`/admin/sync-def-hist/${histId}`),
  });
  if (!hist.data) return <Spin />;
  return <StatementList statements={hist.data.statements} />;
}

/** Saved statements shown read-only (시도 기록, 변경 이력). */
export function StatementList({ statements }: { statements: SyncHistEntry["statements"] }) {
  return (
    <Space orientation="vertical" size={8} style={{ width: "100%" }}>
      {statements.length === 0 && <Typography.Text type="secondary">문장 없음</Typography.Text>}
      {statements.map((s) => (
        <div key={s.seq}>
          <Typography.Text strong style={small}>
            {`문장 ${s.seq} · ${s.sectionKey ? `Item마다: ${s.sectionKey}` : "Registration당 1번"}`}
          </Typography.Text>
          <pre
            style={{
              margin: "4px 0 0",
              padding: "8px 10px",
              background: C.bg,
              border: `1px solid ${C.line}`,
              borderRadius: 6,
              fontFamily: MONO,
              fontSize: 12,
              whiteSpace: "pre-wrap",
            }}
          >
            {s.sqlText}
          </pre>
        </div>
      ))}
    </Space>
  );
}
