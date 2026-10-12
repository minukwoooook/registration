import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Segmented, Select, Space, Spin, Typography } from "antd";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Heatmap, HeatmapRow, HeatState, Job, JobStarted } from "../../api/types";
import { C } from "../../app/theme";
import { HeatSquare } from "../../components/HealthBadge";
import { HEAT_LABEL, shortTime } from "../../components/heatText";
import { SystemGroupFilter } from "../systems/SystemGroupFilter";
import { inGroup } from "../systems/systemGroup";
import { CellDrawer } from "./CellDrawer";
import { HeatTable } from "./HeatTable";

const STATES = Object.keys(HEAT_LABEL) as HeatState[];
const ids = (text: string | null) => (text ? text.split(",").map(Number).filter(Boolean) : []);

// S6 시스템 현황 (/health, canvas H3 · H4). Filters live in the URL.
export function HealthPage() {
  const [params, setParams] = useSearchParams();
  const lookups = useLookups();
  const [open, setOpen] = useState<{ row: HeatmapRow; systemId: number } | null>(null);

  const view = params.get("view") === "revision" ? "revision" : "project";
  const team = params.get("team") === "mine" ? "mine" : "all";
  const status = params.get("status") === "all" ? "all" : "ongoing";
  const state = STATES.find((s) => s === params.get("state")) ?? null;
  const projectIds = ids(params.get("projectIds"));
  const systemIds = ids(params.get("systemIds"));
  const group = params.get("group") ?? "";

  const query = new URLSearchParams({ view, team, status });
  if (state) query.set("state", state);
  if (projectIds.length) query.set("projectIds", projectIds.join(","));
  if (systemIds.length) query.set("systemIds", systemIds.join(","));
  if (group) query.set("systemGroup", group);
  const data = useQuery({
    queryKey: ["heatmap", query.toString()],
    queryFn: () => apiFetch<Heatmap>(`/health/heatmap?${query}`),
    placeholderData: keepPreviousData,
  });

  const update = (changes: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(changes)) {
          if (v == null || v === "") next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: true },
    );

  const ptype = (code: string) =>
    lookups.data?.productTypes.find((p) => p.code === code)?.name ?? code;
  const allSystems = lookups.data?.systems ?? [];
  // Picking a group lets go of the chosen Systems outside it (screens.md → S6).
  const pickGroup = (g: string) => {
    const kept = systemIds.filter((id) =>
      allSystems.some((s) => s.systemId === id && inGroup(s.group, g)),
    );
    update({ group: g, systemIds: kept.join(",") || null });
  };
  const heat = data.data;
  // The drawer follows the latest data (after a re-check) for the cell it was opened on.
  const openRow =
    open &&
    heat?.rows.find(
      (r) => r.projectId === open.row.projectId && r.revisionId === open.row.revisionId,
    );
  const openColumn = open && heat?.columns.find((c) => c.systemId === open.systemId);

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <Typography.Title level={1} style={{ margin: 0, fontSize: 20 }}>
          시스템 현황
        </Typography.Title>
        <Segmented
          value={view}
          onChange={(v) => update({ view: v === "project" ? null : v })}
          options={[
            { value: "project", label: "Project 단위" },
            { value: "revision", label: "Revision 단위" },
          ]}
        />
        <Segmented
          value={status}
          onChange={(v) => update({ status: v === "ongoing" ? null : v })}
          options={[
            { value: "ongoing", label: "진행 중" },
            { value: "all", label: "전체" },
          ]}
        />
        <Segmented
          value={team}
          onChange={(v) => update({ team: v === "all" ? null : v })}
          options={[
            { value: "all", label: "전체 팀" },
            { value: "mine", label: "내 팀" },
          ]}
        />
        <Select
          aria-label="Project 필터"
          mode="multiple"
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Project 전체"
          maxTagCount="responsive"
          style={{ minWidth: 170 }}
          value={projectIds}
          onChange={(v: number[]) => update({ projectIds: v.join(",") || null })}
          options={(heat?.projectOptions ?? []).map((p) => ({
            value: p.projectId,
            label: p.displayName,
          }))}
        />
        <SystemGroupFilter
          groups={lookups.data?.systemGroups ?? []}
          value={group}
          onChange={pickGroup}
        />
        <Select
          aria-label="System 필터"
          mode="multiple"
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="System 전체"
          maxTagCount="responsive"
          style={{ minWidth: 170 }}
          value={systemIds}
          onChange={(v: number[]) => update({ systemIds: v.join(",") || null })}
          options={allSystems
            .filter((s) => inGroup(s.group, group))
            .map((s) => ({ value: s.systemId, label: s.name }))}
        />
        <span style={{ flexGrow: 1 }} />
        {heat?.checkedAt && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            체크 {shortTime(heat.checkedAt)} · 매시간
          </Typography.Text>
        )}
        <CheckAll />
      </div>
      {!heat ? (
        <Spin />
      ) : (
        <>
          <div
            role="group"
            aria-label="상태별 등록 건수"
            style={{ display: "flex", gap: 10, alignItems: "stretch", flexWrap: "wrap" }}
          >
            {STATES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={state === s}
                onClick={() => update({ state: state === s ? null : s })}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 2,
                  padding: "10px 16px",
                  minWidth: 110,
                  textAlign: "left",
                  cursor: "pointer",
                  fontFamily: "inherit",
                  background: state === s ? C.primarySoft : "#fff",
                  border: `1px solid ${state === s ? C.primary : C.line}`,
                  borderRadius: 8,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                  <HeatSquare state={s} />
                  {HEAT_LABEL[s]}
                </span>
                <span style={{ fontSize: 22, fontWeight: 700 }}>{heat.summary[s] ?? 0}</span>
              </button>
            ))}
            <Typography.Text type="secondary" style={{ alignSelf: "center" }}>
              등록 건 기준 · 누르면 해당 상태만 필터
            </Typography.Text>
          </div>
          <Legend />
          <HeatTable
            data={heat}
            view={view}
            productType={ptype}
            onOpen={(row, column) => setOpen({ row, systemId: column.systemId })}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Project 열 고정 · 보이는 Project 중 아무도 안 쓰는 System 열은 숨김 · PR 칸 = Revision
            중 가장 나쁜 상태 · 정상에는 체크 쿼리 없는 지원 중 포함
          </Typography.Text>
        </>
      )}
      {openRow && openColumn && (
        <CellDrawer row={openRow} column={openColumn} onClose={() => setOpen(null)} />
      )}
    </Space>
  );
}

function Legend() {
  return (
    <div style={{ display: "flex", gap: 16, alignItems: "center", fontSize: 12, flexWrap: "wrap" }}>
      {STATES.map((s) => (
        <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <HeatSquare state={s} />
          {s === "DONE" ? "Done (지원 기간 종료)" : HEAT_LABEL[s]}
        </span>
      ))}
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <HeatSquare state={null} />
        미등록
      </span>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        · 칸 우선순위: 오류 &gt; 경고 &gt; 입력 필요 &gt; 정상 &gt; Done &gt; 비활성
      </Typography.Text>
    </div>
  );
}

// [지금 체크]: starts (or joins) the full check and follows its progress (GET /jobs/{id}).
function CheckAll() {
  const qc = useQueryClient();
  const [jobId, setJobId] = useState<number | null>(null);
  const start = useMutation({
    mutationFn: () => apiFetch<JobStarted>("/health/run-all", { method: "POST" }),
    onSuccess: (r) => {
      qc.removeQueries({ queryKey: ["job", r.jobId] }); // a joined job is followed afresh
      setJobId(r.jobId);
    },
  });
  const job = useQuery({
    queryKey: ["job", jobId],
    enabled: jobId != null,
    queryFn: () => apiFetch<Job>(`/jobs/${jobId}`),
    refetchInterval: (q) => (q.state.data && q.state.data.status !== "RUNNING" ? false : 1000),
  });
  const status = job.data?.status;
  const running = jobId != null && status !== "DONE" && status !== "FAILED";
  const failed = status === "FAILED" ? (job.data?.error ?? "알 수 없는 오류") : null;
  const finished = jobId != null && !running;
  useEffect(() => {
    if (finished) qc.invalidateQueries({ queryKey: ["heatmap"] });
  }, [finished, jobId, qc]);
  return (
    <Space>
      {running && job.data && (
        <Typography.Text style={{ fontSize: 12 }}>
          체크 중 {job.data.done}/{job.data.total}
        </Typography.Text>
      )}
      {failed && (
        <Typography.Text type="danger" style={{ fontSize: 12 }}>
          전체 체크 실패: {failed}
        </Typography.Text>
      )}
      <Button size="small" onClick={() => start.mutate()} loading={start.isPending || running}>
        지금 체크
      </Button>
    </Space>
  );
}
