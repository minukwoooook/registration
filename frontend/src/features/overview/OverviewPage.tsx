import { DownOutlined, FilterOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button, Checkbox, ConfigProvider, Input, Segmented, Select, Spin } from "antd";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Overview, OverviewRow, OverviewSystemRow } from "../../api/types";
import { rememberOverview } from "../../app/overviewReturn";
import { C, STATE, linkButton } from "../../app/theme";
import { PageHeader, StatPanel } from "../../components/Page";
import { SystemGroupFilter } from "../systems/SystemGroupFilter";
import { UNCLASSIFIED, inGroup } from "../systems/systemGroup";
import { overviewStats } from "./overviewStats";
import { ProjectTable, SystemTable } from "./OverviewTables";
import { ProjectPickerDrawer } from "./ProjectPickerDrawer";
import { SystemPreviewDrawer } from "./SystemPreviewDrawer";
import { systemTasks } from "./overviewTasks";

// Filters and search use 12px (ui/style.md → 글꼴과 크기).
const SMALL = { token: { fontSize: 12 } };

// S1 Project System 현황 (/overview; screens.md → S1, ADR-0038). Filters, the two openings and
// scroll live in the URL; the hub's [Project System 현황으로] comes back to the last address.
export function OverviewPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const lookups = useLookups();
  const rootRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);

  const view = params.get("view") === "system" ? "system" : "project";
  const team = params.get("team") === "mine" ? "mine" : "all";
  const status = params.get("status") === "all" ? "all" : "ongoing";
  const system = view === "project" && params.get("system") ? Number(params.get("system")) : null;
  const group = params.get("group") ?? "";
  const q = params.get("q") ?? "";
  const sq = params.get("sq") ?? ""; // System 기준: System name search
  const todo = params.get("todo") === "1";
  const advanced = params.get("adv") === "1";
  const summaryOpen = params.get("summary") === "1";
  const [preview, setPreview] = useState<OverviewRow | null>(null);
  const [picking, setPicking] = useState<OverviewSystemRow | null>(null);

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

  // Before a link leaves S1: keep this address with the scroll for the way back.
  const leave = () => {
    const next = new URLSearchParams(params);
    next.set("scroll", String(Math.round(scrollRoot()?.scrollTop ?? 0)));
    rememberOverview(`/overview?${next}`);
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
  const groupLabel = group === UNCLASSIFIED ? "미분류" : group;
  const groupOf = (systemId: number) =>
    allSystems.find((s) => s.systemId === systemId)?.group ?? "미분류";
  const scopeText = [
    group && `${groupLabel}${group === UNCLASSIFIED ? "" : " 그룹"}`,
    system != null && systemName,
  ]
    .filter(Boolean)
    .join(" · ");

  const projectRows = (data.data?.rows ?? []).filter((r) => !todo || r.tasks.length > 0);
  const systemRows = (data.data?.systemRows ?? []).filter(
    (r) =>
      r.name.toLowerCase().includes(sq.trim().toLowerCase()) &&
      (!todo || systemTasks(r).length > 0),
  );
  const stats = overviewStats(view === "project" ? projectRows : systemRows, view);
  const isSystem = view === "system";
  const ranged = group !== "" || system != null;

  const clearAll = () =>
    update({
      q: null,
      sq: null,
      team: null,
      group: null,
      system: null,
      todo: null,
      // 전체 Project 보기 lets every Project in; 전체 System 보기 goes back to the defaults
      status: isSystem ? null : "all",
    });
  const projectEmpty = (
    <div className="reg-work-empty">
      <h3>조건에 맞는 Project가 없습니다.</h3>
      <p>검색어나 필터를 바꾸거나, 필요한 Project를 추가하세요.</p>
      <div className="reg-work-empty-actions">
        <Button onClick={clearAll}>전체 Project 보기</Button>
        <Link to="/projects/new" style={{ ...linkButton(true), height: 32 }}>
          Project 추가
        </Link>
      </div>
    </div>
  );
  const systemEmpty = (
    <div className="reg-work-empty">
      <h3>
        {data.data?.systemRows.length
          ? "조건에 맞는 System이 없습니다."
          : "조건에 맞는 Project가 없습니다."}
      </h3>
      <p>System 이름, Project 검색 또는 필터를 바꿔보세요.</p>
      <div className="reg-work-empty-actions">
        <Button onClick={clearAll}>전체 System 보기</Button>
      </div>
    </div>
  );

  const shownCount = isSystem ? systemRows.length : projectRows.length;
  const result = isSystem
    ? [
        `System ${shownCount}개`,
        `${status === "ongoing" ? "진행 중" : "전체"} Project 범위`,
        team === "mine" && "내 팀",
        group && groupLabel,
      ]
    : [
        `${status === "ongoing" ? "진행 중" : "전체"} Project ${shownCount}개`,
        group && groupLabel,
        system != null && systemName,
      ];

  return (
    <div ref={rootRef}>
      <PageHeader
        title="Project System 현황"
        description={
          isSystem
            ? "System을 찾고, Project·Revision별로 정보를 입력하거나 필요한 Project에 추가하세요."
            : "Project를 찾고, 필요한 System을 추가하거나 정보를 입력하세요."
        }
        actions={
          <Link
            to="/projects/new"
            style={{ ...linkButton(true), height: 36, padding: "0 16px", fontSize: 14, gap: 7 }}
          >
            <PlusOutlined aria-hidden /> Project 추가
          </Link>
        }
      />
      <section aria-label={isSystem ? "System 목록" : "Project 목록"} className="reg-panel">
        <div className="reg-panel-top">
          <div role="tablist" className="reg-tabs" aria-label="현황 보기 기준">
            {(["project", "system"] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={key === view}
                onClick={() => update({ view: key === "project" ? null : key })}
              >
                {key === "project" ? "Project 기준" : "System 기준"}
              </button>
            ))}
          </div>
        </div>
        <ConfigProvider theme={SMALL}>
          {isSystem && (
            <div className="reg-work-system-search">
              <Input
                className="reg-search"
                aria-label="System 검색"
                placeholder="System 이름으로 검색"
                prefix={<SearchOutlined style={{ color: C.muted }} />}
                allowClear
                value={sq}
                onChange={(e) => update({ sq: e.target.value })}
              />
              <span className="reg-work-label">
                System Group
                <SystemGroupFilter
                  groups={lookups.data?.systemGroups ?? []}
                  value={group}
                  onChange={pickGroup}
                />
              </span>
            </div>
          )}
          <div className="reg-work-search">
            <Input
              className="reg-search"
              aria-label="Project 검색"
              placeholder={
                isSystem
                  ? "Project 이름·Code로 범위 좁히기 (선택)"
                  : "Project 이름, NickName 또는 Code로 검색"
              }
              prefix={<SearchOutlined style={{ color: C.muted }} />}
              allowClear
              value={q}
              onChange={(e) => update({ q: e.target.value })}
            />
            <p className="reg-work-search-tip" style={{ margin: 0 }}>
              {isSystem
                ? "아래 Project 검색·상태·팀 조건이 System 목록과 집계에 적용됩니다."
                : "찾는 Project가 없다면 오른쪽 위에서 추가하세요."}
            </p>
          </div>
          <div className="reg-work-filters">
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
            <Checkbox
              checked={todo}
              onChange={(e) => update({ todo: e.target.checked ? "1" : null })}
            >
              {isSystem ? "할 일 있는 System만" : "할 일 있는 Project만"}
            </Checkbox>
            <span className="reg-work-spacer" />
            {!isSystem && (
              <Button
                type="text"
                size="small"
                icon={<FilterOutlined aria-hidden />}
                aria-expanded={advanced}
                aria-controls="s1-advanced"
                onClick={() => update({ adv: advanced ? null : "1" })}
                style={{ color: C.primary }}
              >
                {ranged ? "상세 필터 적용 중" : "상세 필터"}
              </Button>
            )}
          </div>
          {!isSystem && advanced && (
            <div className="reg-work-advanced" id="s1-advanced">
              <span className="reg-work-label">
                System Group
                <SystemGroupFilter
                  groups={lookups.data?.systemGroups ?? []}
                  value={group}
                  onChange={pickGroup}
                />
              </span>
              <span className="reg-work-label">
                System
                {/* Like the group filter: "System 전체" is an option, not a clear button (P9ze). */}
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
              </span>
              <span className="reg-work-scope">
                선택한 범위의 System과 관련된 남은 일을 표시합니다.
              </span>
            </div>
          )}
        </ConfigProvider>
        <div className="reg-work-heading">
          <div>
            <h2 style={{ display: "inline" }}>{isSystem ? "System 목록" : "Project 목록"}</h2>
            <span className="reg-work-count" role="status">
              {shownCount}개
            </span>
          </div>
          <button
            type="button"
            className="reg-work-summary-toggle"
            aria-expanded={summaryOpen}
            aria-controls="s1-summary"
            onClick={() => update({ summary: summaryOpen ? null : "1" })}
          >
            현황 요약 <DownOutlined aria-hidden />
          </button>
        </div>
        {summaryOpen && (
          <div className="reg-work-summary" id="s1-summary">
            <p className="reg-work-summary-caption">현재 검색·필터 결과 기준입니다.</p>
            <StatPanel
              label="현황 요약"
              items={[
                { key: "first", label: stats.first.label, value: stats.first.value },
                { key: "inProgress", label: "등록 완료", value: stats.inProgress },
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
          </div>
        )}
        {!data.data ? (
          <div style={{ padding: 40, textAlign: "center" }}>
            <Spin />
          </div>
        ) : isSystem ? (
          <SystemTable
            rows={systemRows}
            groupOf={groupOf}
            onLeave={leave}
            onPick={setPicking}
            empty={systemEmpty}
          />
        ) : (
          <ProjectTable
            rows={projectRows}
            productType={ptype}
            onLeave={leave}
            onPreview={setPreview}
            empty={projectEmpty}
          />
        )}
        <div className="reg-panel-bottom">
          <span>{result.filter(Boolean).join(" · ")}</span>
          <span>
            {isSystem
              ? "Project 이름 → 허브 · Revision·상태 버튼 → 정보 입력"
              : "Project 이름 → 허브 · System 보기 → 빠른 확인과 정보 입력"}
          </span>
        </div>
      </section>
      {preview && (
        <SystemPreviewDrawer
          project={{
            projectId: preview.projectId,
            name: preview.plmName ?? preview.displayName,
            displayName: preview.displayName,
          }}
          group={group}
          systemId={system}
          scopeText={scopeText}
          onClose={() => setPreview(null)}
          onLeave={leave}
        />
      )}
      {picking && (
        <ProjectPickerDrawer
          system={picking}
          team={team}
          status={status}
          q={q}
          productType={ptype}
          onClose={() => setPicking(null)}
          onLeave={leave}
        />
      )}
    </div>
  );
}
