import { InfoCircleOutlined } from "@ant-design/icons";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Segmented, Select, Spin, Typography } from "antd";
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
  ERROR: "Check failed",
  WARNING: "Check needs review",
  INCOMPLETE: "Required fields empty",
  OK: "Check passed or no check",
  DONE: "Support period ended",
  DEACTIVATED: "Deactivated manually",
};
// Label colours of the summary (ui/style.md → 상태 표시, `STATE`).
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
        aria-label="Project filter"
        mode="multiple"
        allowClear
        showSearch
        optionFilterProp="label"
        placeholder="All Projects"
        maxTagCount="responsive"
        style={{ minWidth: 200 }}
        value={projectIds}
        onChange={(v: number[]) => update({ projectIds: v.join(",") || null })}
        options={(heat?.projectOptions ?? []).map((p) => ({
          value: p.projectId,
          label: p.displayName,
        }))}
      />
      <Segmented
        aria-label="Project status"
        name="status"
        value={status}
        onChange={(v) => update({ status: v === "ongoing" ? null : v })}
        options={[
          { value: "ongoing", label: "Ongoing Projects" },
          { value: "all", label: "All" },
        ]}
      />
      <Segmented
        aria-label="Team"
        name="team"
        value={team}
        onChange={(v) => update({ team: v === "all" ? null : v })}
        options={[
          { value: "all", label: "All teams" },
          { value: "mine", label: "My team" },
        ]}
      />
      {/* The System axis wraps as one piece with its divider, as on S1 (P9zf). */}
      <span className="reg-filter-axis">
        <span className="reg-filter-divider" aria-hidden />
        <span className="reg-filter-label">Systems</span>
        <SystemGroupFilter
          groups={lookups.data?.systemGroups ?? []}
          value={group}
          onChange={pickGroup}
        />
        <span aria-hidden>›</span>
        <Select
          aria-label="System filter"
          mode="multiple"
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="All Systems"
          maxTagCount="responsive"
          style={{ minWidth: 170 }}
          value={systemIds}
          onChange={(v: number[]) => update({ systemIds: v.join(",") || null })}
          options={allSystems
            .filter((s) => inGroup(s.group, group))
            .map((s) => ({ value: s.systemId, label: s.name }))}
        />
      </span>
    </>
  );

  return (
    <div>
      <PageHeader
        title="System Health"
        description="Compare System status across Projects and spot what needs attention."
        actions={
          <CheckAll
            checked={heat?.checkedAt ? `Checked ${shortTime(heat.checkedAt)} · hourly` : null}
          />
        }
      />
      {!heat ? (
        <Spin />
      ) : (
        <>
          <StatPanel
            label="Count by status"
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
              value: <>{heat.summary[s] ?? 0}</>,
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
                  {errors > 0 ? "View errors →" : "View warnings →"}
                </button>
              }
            >
              <b>{errors}</b> {errors === 1 ? "error" : "errors"} and <b>{warnings}</b>{" "}
              {warnings === 1 ? "warning" : "warnings"}.
            </Notice>
          )}
          <Panel
            label="System status by Project"
            tabs={[
              { key: "project", label: "By Project" },
              { key: "revision", label: "By Revision" },
            ]}
            tab={view}
            onTab={(v) => update({ view: v === "project" ? null : v })}
            meta="Added Systems only · Click a summary tile to filter by that status"
            filters={filters}
            footer={
              <>
                <span>{`${projects} ${projects === 1 ? "Project" : "Projects"} · ${heat.columns.length} ${heat.columns.length === 1 ? "System" : "Systems"}`}</span>
                <span>
                  Project column pinned · Systems no visible Project uses are hidden · A
                  per-Revision cell shows its worst Revision · Healthy includes Registered with no
                  check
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
      <ul aria-label="Legend" className="reg-legend">
        {STATES.map((s) => item(s, s, HEAT_LABEL[s]))}
        {item("NONE", null, "Not added")}
      </ul>
      <Typography.Text type="secondary" style={{ fontSize: 11, padding: "0 23px 17px" }}>
        Cell priority: Error &gt; Warning &gt; Needs input &gt; Healthy &gt; Support ended &gt;
        Deactivated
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
  const failed = status === "FAILED" ? (job.data?.error ?? "Unknown error") : null;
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
        Check now
      </Button>
      {running && job.data ? (
        <small role="status">
          Checking {job.data.done}/{job.data.total}
        </small>
      ) : (
        checked && <small>{checked}</small>
      )}
      {failed && (
        <Typography.Text type="danger" style={{ fontSize: 11 }}>
          Full check failed: {failed}
        </Typography.Text>
      )}
    </>
  );
}
