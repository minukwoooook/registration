import { SearchOutlined } from "@ant-design/icons";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Input, Segmented, Select, Spin, Typography } from "antd";
import { useEffect, useRef } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Overview } from "../../api/types";
import { rememberOverview } from "../../app/overviewReturn";
import { STATE, linkButton } from "../../app/theme";
import { PageHeader, Panel, StatPanel } from "../../components/Page";
import { SystemGroupFilter } from "../systems/SystemGroupFilter";
import { UNCLASSIFIED, inGroup } from "../systems/systemGroup";
import { AlertBar } from "./AlertBar";
import { overviewStats } from "./overviewStats";
import { ProjectTable, SystemTable, type Sort, type SortKey } from "./OverviewTables";

const SORT_KEYS: SortKey[] = ["registered", "inProgress", "incomplete", "addNeeded"];

// S1 Project System 현황 (/overview, canvas F1 · F1b · F2). Filters, sort and scroll live in the
// URL; the hub's [← Project System 현황] comes back to the last address (app/overviewReturn).
export function OverviewPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const lookups = useLookups();
  const rootRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);

  const view = params.get("view") === "system" ? "system" : "project";
  const team = params.get("team") === "mine" ? "mine" : "all";
  const status = params.get("status") === "all" ? "all" : "ongoing";
  const system = view === "project" && params.get("system") ? Number(params.get("system")) : null;
  const group = params.get("group") ?? "";
  const q = params.get("q") ?? "";
  const sortKey = params.get("sort") as SortKey | null;
  const sort: Sort =
    sortKey && SORT_KEYS.includes(sortKey)
      ? { key: sortKey, order: params.get("order") === "asc" ? "asc" : "desc" }
      : null;

  const query = new URLSearchParams({ view, team, status });
  if (system) query.set("system", String(system));
  if (group) query.set("systemGroup", group);
  if (q.trim()) query.set("q", q.trim());
  const data = useQuery({
    queryKey: ["overview", query.toString()],
    queryFn: () => apiFetch<Overview>(`/overview?${query}`),
    placeholderData: keepPreviousData,
  });

  const scrollRoot = () =>
    (rootRef.current?.closest("[data-scroll-root]") as HTMLElement | null) ??
    document.scrollingElement;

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

  useEffect(() => rememberOverview(location.pathname + location.search), [location]);

  // The scroll listener outlives renders; react-router's updater sees the params of the render
  // its setter came from, so the listener must call the latest one or it drops newer filters.
  const latestUpdate = useRef(update);
  useEffect(() => {
    latestUpdate.current = update;
  });

  // Scroll: restore once the rows are there, then keep the position in the URL.
  const loaded = data.isSuccess;
  useEffect(() => {
    const root = scrollRoot();
    if (!loaded || !root) return;
    if (!restored.current) {
      restored.current = true;
      root.scrollTop = Number(params.get("scroll") ?? 0);
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(
        () => latestUpdate.current({ scroll: String(Math.round(root.scrollTop)) }),
        200,
      );
    };
    root.addEventListener("scroll", onScroll);
    return () => {
      clearTimeout(timer);
      root.removeEventListener("scroll", onScroll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const open = (projectId: number) => {
    const next = new URLSearchParams(params);
    next.set("scroll", String(Math.round(scrollRoot()?.scrollTop ?? 0)));
    rememberOverview(`/overview?${next}`);
    navigate(`/projects/${projectId}`);
  };

  const allSystems = lookups.data?.systems ?? [];
  const systems = allSystems.filter((s) => inGroup(s.group, group));
  const systemName = allSystems.find((s) => s.systemId === system)?.name ?? "";
  // A System outside the new group is let go (screens.md → S1).
  const pickGroup = (g: string) => {
    const kept = allSystems.some((s) => s.systemId === system && inGroup(s.group, g));
    update({ group: g, ...(system != null && !kept ? { system: null } : {}) });
  };
  const ptype = (code: string) =>
    lookups.data?.productTypes.find((p) => p.code === code)?.name ?? code;

  const filters = (
    <>
      <Input
        className="reg-search"
        aria-label="Project · 별칭 검색"
        placeholder="Project · 별칭 검색"
        prefix={<SearchOutlined style={{ color: "#8b94a4" }} />}
        allowClear
        value={q}
        onChange={(e) => update({ q: e.target.value })}
      />
      <Segmented
        aria-label="Project 상태"
        name="status"
        value={status}
        onChange={(v) => update({ status: v === "ongoing" ? null : v })}
        options={[
          { value: "ongoing", label: "진행 중 Project" },
          { value: "all", label: "전체" },
        ]}
      />
      <Segmented
        aria-label="팀"
        name="team"
        value={team}
        onChange={(v) => update({ team: v === "all" ? null : v })}
        options={[
          { value: "all", label: "전체 팀" },
          { value: "mine", label: "내 팀" },
        ]}
      />
      {/* The System axis wraps as one piece, so its divider and label never stay behind. */}
      <span className="reg-filter-axis">
        <span className="reg-filter-divider" aria-hidden />
        <span className="reg-filter-label">System 범위</span>
        <SystemGroupFilter
          groups={lookups.data?.systemGroups ?? []}
          value={group}
          onChange={pickGroup}
        />
        {view === "project" && <span aria-hidden>›</span>}
        {view === "project" && (
          // Like the group filter: "System 전체" is an option, not a clear button (P9ze).
          <Select
            aria-label="System 필터"
            showSearch
            optionFilterProp="label"
            style={{ width: 170 }}
            value={system ?? ""}
            onChange={(v: number | "") => update({ system: v ? String(v) : null })}
            options={[
              { value: "", label: "System 전체" },
              ...systems.map((s) => ({ value: s.systemId, label: s.name })),
            ]}
          />
        )}
      </span>
    </>
  );
  // The alert bar's scope: the filters it follows that are set (the search is not one, ADR-0030).
  const scope = [
    ...(team === "mine" ? ["내 팀"] : []),
    ...(group ? [group === UNCLASSIFIED ? "미분류" : `${group} 그룹`] : []),
    ...(system != null && systemName ? [systemName] : []),
  ];

  const stats = data.data && overviewStats(data.data, view);
  return (
    <div ref={rootRef}>
      <PageHeader
        title="Project System 현황"
        description="Project를 눌러 System을 추가하고 정보를 입력하세요. 입력 필요 건수는 아래 표에서 확인할 수 있습니다."
        actions={
          <Link
            to="/projects/new"
            style={{ ...linkButton(true), height: 36, padding: "0 16px", fontSize: 14 }}
          >
            + Project
          </Link>
        }
      />
      {!data.data || !stats ? (
        <Spin />
      ) : (
        <>
          <StatPanel
            label="현황 요약"
            items={[
              {
                key: "first",
                label: stats.first.label,
                value: stats.first.value,
              },
              {
                key: "inProgress",
                label: "등록 완료",
                value: stats.inProgress,
              },
              {
                key: "incomplete",
                label: "입력 필요",
                value: stats.incomplete,
                tone: stats.incomplete > 0 ? STATE.need.fg : undefined,
                toneValue: true,
              },
              {
                key: "addNeeded",
                label: "추가 필요",
                value: stats.addNeeded,
                tone: stats.addNeeded > 0 ? STATE.need.fg : undefined,
                toneValue: true,
              },
            ]}
          />
          <AlertBar alerts={data.data.alerts} scope={scope} />
          <Panel
            label={view === "project" ? "Project 목록" : "System 목록"}
            tabs={[
              { key: "project", label: "Project 기준" },
              { key: "system", label: "System 기준" },
            ]}
            tab={view}
            onTab={(v) => update({ view: v === "project" ? null : v })}
            filters={filters}
            footer={
              view === "project"
                ? `Project ${data.data.rows.length}개`
                : `System ${data.data.systemRows.length}개`
            }
          >
            {view === "project" && system != null && (
              <div
                style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 23px 14px" }}
              >
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {systemName}가 추가되었거나 추가 필요인 Project {data.data.rows.length}건
                </Typography.Text>
                <span style={{ flexGrow: 1 }} />
                <Link to={`/systems/${system}`} style={linkButton()}>
                  {systemName} 값 비교 →
                </Link>
              </div>
            )}
            {view === "project" ? (
              <ProjectTable
                rows={data.data.rows}
                system={system ? { systemId: system, name: systemName } : null}
                productType={ptype}
                sort={sort}
                onSort={(s) => update({ sort: s?.key ?? null, order: s?.order ?? null })}
                onOpen={open}
              />
            ) : (
              <SystemTable rows={data.data.systemRows} />
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
