import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Input, Segmented, Select, Space, Spin, Typography } from "antd";
import { useEffect, useRef } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Overview } from "../../api/types";
import { rememberOverview } from "../../app/overviewReturn";
import { linkButton } from "../../app/theme";
import { SystemGroupFilter } from "../systems/SystemGroupFilter";
import { UNCLASSIFIED, inGroup } from "../systems/systemGroup";
import { AlertBar } from "./AlertBar";
import { ProjectTable, SystemTable, type Sort, type SortKey } from "./OverviewTables";

const SORT_KEYS: SortKey[] = ["registered", "inProgress", "incomplete", "dueSoon", "recommended"];

// S1 등록 현황 (/overview, canvas F1 · F1b · F2). Filters, sort and scroll live in the URL; the
// hub's [← 등록 현황] comes back to the last address (app/overviewReturn).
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
      timer = setTimeout(() => update({ scroll: String(Math.round(root.scrollTop)) }), 200);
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

  return (
    <div ref={rootRef}>
      <Space orientation="vertical" size={12} style={{ width: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <Typography.Title level={1} style={{ margin: 0, fontSize: 20 }}>
            등록 현황
          </Typography.Title>
          <Segmented
            value={view}
            onChange={(v) => update({ view: v === "project" ? null : v })}
            options={[
              { value: "project", label: "Project 기준" },
              { value: "system", label: "System 기준" },
            ]}
          />
          <Segmented
            value={team}
            onChange={(v) => update({ team: v === "all" ? null : v })}
            options={[
              { value: "all", label: "전체" },
              { value: "mine", label: "내 팀" },
            ]}
          />
          <SystemGroupFilter
            groups={lookups.data?.systemGroups ?? []}
            value={group}
            onChange={pickGroup}
          />
          {view === "project" && (
            <Select
              aria-label="System 필터"
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="System 전체"
              style={{ width: 170 }}
              value={system ?? undefined}
              onChange={(v?: number) => update({ system: v ? String(v) : null })}
              options={systems.map((s) => ({ value: s.systemId, label: s.name }))}
            />
          )}
          <Select
            aria-label="Project 상태"
            style={{ width: 110 }}
            value={status}
            onChange={(v) => update({ status: v === "ongoing" ? null : v })}
            options={[
              { value: "ongoing", label: "진행 중" },
              { value: "all", label: "상태 전체" },
            ]}
          />
          <Input
            aria-label="Project · 별칭 검색"
            placeholder="Project · 별칭 검색"
            allowClear
            style={{ width: 200 }}
            value={q}
            onChange={(e) => update({ q: e.target.value })}
          />
          <span style={{ flexGrow: 1 }} />
          <Link to="/projects/new" style={{ ...linkButton(true), height: 32, padding: "0 14px" }}>
            + Project
          </Link>
        </div>
        {!data.data ? (
          <Spin />
        ) : (
          <>
            <AlertBar alerts={data.data.alerts} team={team} />
            {group && (
              <Typography.Text strong>
                {group === UNCLASSIFIED ? "미분류" : `${group} 그룹`} System 기준
              </Typography.Text>
            )}
            {view === "project" && system != null && (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Typography.Text type="secondary">
                  {systemName}가 등록·추천된 Project {data.data.rows.length}건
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
          </>
        )}
      </Space>
    </div>
  );
}
