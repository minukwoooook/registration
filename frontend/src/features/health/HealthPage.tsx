import { InfoCircleOutlined, ReloadOutlined } from "@ant-design/icons";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Select, Spin, Typography } from "antd";
import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Heatmap, HeatmapRow, HeatState, Job, JobStarted } from "../../api/types";
import { HeatSquare } from "../../components/HealthBadge";
import { HEAT_LABEL, shortTime } from "../../components/heatText";
import { Notice, PageHeader, Panel, StatPanel } from "../../components/Page";
import { SystemGroupFilter } from "../systems/SystemGroupFilter";
import { inGroup } from "../systems/systemGroup";
import { CellDrawer } from "./CellDrawer";
import { HeatTable } from "./HeatTable";

const STATES = Object.keys(HEAT_LABEL) as HeatState[];
const ids = (text: string | null) => (text ? text.split(",").map(Number).filter(Boolean) : []);

// What each summary cell counts (screens.md → S6, spec → 시스템 현황).
const FOOT: Record<HeatState, string> = {
  ERROR: "체크 결과 실패",
  WARNING: "체크 기준 확인 필요",
  INCOMPLETE: "필수 입력이 빈 등록",
  OK: "체크 정상 또는 체크 없음",
  DONE: "지원 기간 종료",
  DEACTIVATED: "수동 비활성",
};
// Label colours of the summary (ui-guide §4.3 요약·범례 글자).
const TONE: Partial<Record<HeatState, string>> = {
  ERROR: "#b75b60",
  WARNING: "#b28a45",
  INCOMPLETE: "#a85524",
  OK: "#56836d",
};

// S6 시스템 현황 (/health). Filters live in the URL.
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
  // [초기화]: everything but the view back to its default.
  const reset = () =>
    update({
      team: null,
      status: null,
      state: null,
      projectIds: null,
      systemIds: null,
      group: null,
    });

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
  const errors = heat?.summary.ERROR ?? 0;
  const warnings = heat?.summary.WARNING ?? 0;
  const projects = new Set(heat?.rows.map((r) => r.projectId)).size;

  const filters = (
    <>
      <Select
        aria-label="Project 필터"
        mode="multiple"
        allowClear
        showSearch
        optionFilterProp="label"
        placeholder="Project 전체"
        maxTagCount="responsive"
        style={{ minWidth: 200 }}
        value={projectIds}
        onChange={(v: number[]) => update({ projectIds: v.join(",") || null })}
        options={(heat?.projectOptions ?? []).map((p) => ({
          value: p.projectId,
          label: p.displayName,
        }))}
      />
      <Select
        aria-label="팀"
        style={{ width: 110 }}
        value={team}
        onChange={(v) => update({ team: v === "all" ? null : v })}
        options={[
          { value: "all", label: "전체 팀" },
          { value: "mine", label: "내 팀" },
        ]}
      />
      <Select
        aria-label="Project 상태"
        style={{ width: 110 }}
        value={status}
        onChange={(v) => update({ status: v === "ongoing" ? null : v })}
        options={[
          { value: "ongoing", label: "진행 중" },
          { value: "all", label: "전체" },
        ]}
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
      <button type="button" className="reg-reset" onClick={reset}>
        <ReloadOutlined /> 초기화
      </button>
    </>
  );

  return (
    <div>
      <PageHeader
        title="시스템 현황"
        description="Project별 System 상태를 비교하고, 확인이 필요한 항목을 빠르게 찾아보세요."
        actions={
          <CheckAll
            checked={heat?.checkedAt ? `체크 ${shortTime(heat.checkedAt)} · 매시간` : null}
          />
        }
      />
      {!heat ? (
        <Spin />
      ) : (
        <>
          <StatPanel
            label="상태별 등록 건수"
            selected={state}
            onSelect={(s) => update({ state: state === s ? null : s })}
            items={STATES.map((s) => ({
              key: s,
              label: (
                <>
                  <HeatSquare state={s} />
                  {HEAT_LABEL[s]}
                </>
              ),
              tone: TONE[s],
              value: (
                <>
                  {heat.summary[s] ?? 0}
                  <small>건</small>
                </>
              ),
              foot: FOOT[s],
            }))}
          />
          {errors + warnings > 0 && (
            <Notice
              tone="error"
              icon={<InfoCircleOutlined />}
              action={
                <button
                  type="button"
                  onClick={() => update({ state: errors > 0 ? "ERROR" : "WARNING" })}
                >
                  {errors > 0 ? "오류 보기 →" : "경고 보기 →"}
                </button>
              }
            >
              오류 <b>{errors}</b>건과 경고 <b>{warnings}</b>건이 있습니다.
            </Notice>
          )}
          <Panel
            label="Project별 System 상태"
            tabs={[
              { key: "project", label: "Project 단위" },
              { key: "revision", label: "Revision 단위" },
            ]}
            tab={view}
            onTab={(v) => update({ view: v === "project" ? null : v })}
            meta="등록 건 기준 · 요약 칸을 누르면 그 상태만 필터"
            filters={filters}
            footer={
              <>
                <span>{`Project ${projects}개 · System ${heat.columns.length}개`}</span>
                <span>
                  Project 열 고정 · 보이는 Project 중 아무도 안 쓰는 System 열은 숨김 · PR 칸 =
                  Revision 중 가장 나쁜 상태 · 정상에는 체크 쿼리 없는 입력 완료 포함
                </span>
              </>
            }
          >
            <Legend />
            <HeatTable
              data={heat}
              view={view}
              productType={ptype}
              onOpen={(row, column) => setOpen({ row, systemId: column.systemId })}
            />
          </Panel>
        </>
      )}
      {openRow && openColumn && (
        <CellDrawer row={openRow} column={openColumn} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}

function Legend() {
  const item = (key: string, state: HeatState | null, text: ReactNode) => (
    <li key={key} style={{ color: state ? (TONE[state] ?? undefined) : undefined }}>
      <HeatSquare state={state} />
      {text}
    </li>
  );
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline" }}>
      <ul aria-label="범례" className="reg-legend">
        {STATES.map((s) => item(s, s, HEAT_LABEL[s]))}
        {item("NONE", null, "추가 전")}
      </ul>
      <Typography.Text type="secondary" style={{ fontSize: 11, padding: "0 23px 17px" }}>
        칸 우선순위: 오류 &gt; 경고 &gt; 입력 필요 &gt; 정상 &gt; 지원 종료 &gt; 비활성
      </Typography.Text>
    </div>
  );
}

// [지금 체크]: starts (or joins) the full check and follows its progress (GET /jobs/{id}).
function CheckAll({ checked }: { checked: string | null }) {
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
    <>
      <Button
        type="primary"
        size="large"
        style={{ fontSize: 14 }}
        onClick={() => start.mutate()}
        loading={start.isPending || running}
      >
        지금 체크
      </Button>
      {running && job.data ? (
        <small role="status">
          체크 중 {job.data.done}/{job.data.total}
        </small>
      ) : (
        checked && <small>{checked}</small>
      )}
      {failed && (
        <Typography.Text type="danger" style={{ fontSize: 11 }}>
          전체 체크 실패: {failed}
        </Typography.Text>
      )}
    </>
  );
}
