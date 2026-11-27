import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Input, Result, Space, Spin, Typography, type InputRef } from "antd";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { SearchOutlined, TableOutlined } from "@ant-design/icons";
import { ParentLink } from "../../components/ParentLink";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Hub, HubMatrixRow } from "../../api/types";
import { overviewUrl } from "../../app/overviewReturn";
import { C, STATE, linkButton } from "../../app/theme";
import { StatusBadge } from "../../components/StatusBadge";
import { HubAction } from "./HubAction";
import { HubSystemTable } from "./HubSystemTable";
import { actionKind, remainingWork } from "./hubRows";
import { ProjectInfoCard } from "./ProjectInfoCard";
import { RemainingWork } from "./RemainingWork";
import { RevisionAddDialog } from "./RevisionAddDialog";
import { RevisionHeaders } from "./RevisionHeaders";

const VERB = { edit: "수정", view: "보기", add: "추가" } as const;

// A registered cell's status (screens.md → S3): the badge, with 필수 N개 when input is needed.
// The badge is not a link; the action beside it is (ADR-0039).
function statusOf(status: string, missingCount?: number | null) {
  return (
    <span
      style={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: "4px 8px" }}
    >
      {/* the count goes in 필수 N개, but a DONE badge needs it for 미완료 종료 */}
      <StatusBadge status={status} missingCount={status === "DONE" ? (missingCount ?? 0) : 0} />
      {status === "INCOMPLETE" && (missingCount ?? 0) > 0 && (
        <span style={{ fontSize: 12, color: STATE.need.fg, whiteSpace: "nowrap" }}>
          필수 {missingCount}개
        </span>
      )}
    </span>
  );
}

// A cell's action: [수정] / [보기] to its input screen, or [+ 추가] to S4 with it chosen.
function actionOf(
  row: { systemId: number; name: string },
  revision: { id: number; name: string } | null,
  cell: { registrationId?: number | null; status?: string | null },
  addTo: string,
) {
  const kind = actionKind(cell.registrationId, cell.status);
  return (
    <HubAction
      kind={kind}
      to={cell.registrationId != null ? `/registrations/${cell.registrationId}` : addTo}
      label={`${row.name} ${revision?.name ?? "Project 공통"} ${VERB[kind]}`}
      focusKey={`table:${row.systemId}:${revision?.id ?? "P"}`}
    />
  );
}

const countChip = (n: number) => (
  <span
    style={{
      padding: "2px 7px",
      borderRadius: 4,
      background: C.chipBg,
      color: C.textSub,
      fontSize: 12,
      fontWeight: 400,
    }}
  >
    {n}개
  </span>
);

// The way back to the hub (screens.md → S3 돌아왔을 때 복원): the last action pressed, with the
// page and matrix scroll, kept per tab and Project, used once.
type Return = { focus: string; page: number; matrix: { left: number; top: number } };
const returnKey = (pid: number) => `reg:hub:${pid}`;
function takeReturn(pid: number): Return | null {
  try {
    const saved = sessionStorage.getItem(returnKey(pid));
    sessionStorage.removeItem(returnKey(pid));
    return saved ? (JSON.parse(saved) as Return) : null;
  } catch {
    return null;
  }
}

const note = (text: string) => (
  <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 10 }}>
    {text}
  </Typography.Text>
);

// S3 Project 허브, 상세 모드 (/projects/:pid): the 남은 일 panel, [System 찾기] over both tables,
// then the registered Project 공통 and Revision별 Systems in tables of the same shape (System
// Group → System → status and action). There is no recommendation card (spec.md → Project 허브).
export function ProjectHubPage() {
  const pid = Number(useParams().pid);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const lookups = useLookups();
  const [q, setQ] = useState("");
  const [addingRevision, setAddingRevision] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<InputRef>(null);
  const restoredFor = useRef<number | null>(null);
  const key = ["hub", pid];
  const hub = useQuery({
    queryKey: key,
    queryFn: () => apiFetch<Hub>(`/projects/${pid}/hub`),
    meta: { silent: true },
  });
  const reload = () => qc.invalidateQueries({ queryKey: key });
  const ready = !!hub.data && !!lookups.data;

  const scrollRoot = () =>
    (rootRef.current?.closest("[data-scroll-root]") as HTMLElement | null) ??
    document.scrollingElement;
  const matrixEl = () => document.getElementById("hub-matrix");

  // Pressing an action keeps it and the scroll for the way back.
  const remember = (e: React.MouseEvent) => {
    const focus = (e.target as HTMLElement).closest<HTMLElement>("[data-hub-focus]")?.dataset
      .hubFocus;
    if (!focus) return;
    const m = matrixEl();
    const saved: Return = {
      focus,
      page: scrollRoot()?.scrollTop ?? 0,
      matrix: { left: m?.scrollLeft ?? 0, top: m?.scrollTop ?? 0 },
    };
    try {
      sessionStorage.setItem(returnKey(pid), JSON.stringify(saved));
    } catch {
      // storage blocked: the hub opens at the top
    }
  };

  // Once the tables are there: focus the remembered action (or the same cell's table action, as
  // an added cell now shows [수정]; else the 남은 일 title) and bring the scroll back.
  useEffect(() => {
    if (!ready || restoredFor.current === pid) return;
    restoredFor.current = pid;
    const saved = takeReturn(pid);
    if (!saved) return;
    requestAnimationFrame(() => {
      const root = rootRef.current;
      const find = (k: string) => root?.querySelector<HTMLElement>(`[data-hub-focus="${k}"]`);
      const target =
        find(saved.focus) ??
        find(saved.focus.replace(/^work:(input|add):/, "table:")) ??
        document.getElementById("hub-work-title");
      target?.focus({ preventScroll: true });
      const m = matrixEl();
      if (m) {
        m.scrollLeft = saved.matrix.left;
        m.scrollTop = saved.matrix.top;
      }
      const page = scrollRoot();
      if (page) page.scrollTop = saved.page;
    });
  }, [ready, pid]);

  if (hub.isError) return <Result status="404" title={hub.error.message} />;
  if (!hub.data || !lookups.data) return <Spin />;
  const { project, revisions, commonSystems, revisionMatrix } = hub.data;
  const addPath = `/projects/${project.id}/systems/new`;
  const registeredCommon = commonSystems.filter((s) => s.registrationId != null);
  const query = q.trim().toLowerCase();
  const found = (r: { name: string }) => r.name.toLowerCase().includes(query);
  const shownCommon = registeredCommon.filter(found);
  const shownMatrix = revisionMatrix.filter(found);
  // what a delete removes, counted on the unfiltered matrix, any status
  const perRevision = Object.fromEntries(
    revisions.map((r) => [
      r.id,
      revisionMatrix.filter((row) => row.cells[String(r.id)]?.registrationId != null).length,
    ]),
  );
  const registrationCount =
    registeredCommon.length + Object.values(perRevision).reduce((a, b) => a + b, 0);
  const { needInput, needAdd } = remainingWork(hub.data);

  return (
    <div ref={rootRef} onClickCapture={remember}>
      <Space orientation="vertical" size={14} style={{ width: "100%" }}>
        <ParentLink to={overviewUrl()} text="Project System 현황으로" icon={<TableOutlined />} />
        <ProjectInfoCard
          card={project}
          lookups={lookups.data}
          registrationCount={registrationCount}
          onChanged={reload}
          onDeleted={() => navigate("/overview")}
        />
        {/* In registration order: Revision별 Systems need a Revision first (screens.md → S3). */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <Button type="primary" style={linkButton(true)} onClick={() => setAddingRevision(true)}>
            + Revision 추가
          </Button>
          {/* One way in: S4 lists every System, Project 공통 and Revision별 alike. */}
          <Link to={addPath} style={linkButton(true)}>
            + System 추가
          </Link>
        </div>
        <RemainingWork needInput={needInput} needAdd={needAdd} addPath={addPath} />
        {addingRevision && (
          <RevisionAddDialog
            projectId={project.id}
            projectCode={project.code}
            fromErp={project.source === "ERP"}
            added={revisions.map((r) => r.name)}
            onDone={() => {
              setAddingRevision(false);
              reload();
            }}
            onCancel={() => setAddingRevision(false)}
          />
        )}
        {/* One search over both tables (spec.md → Project 허브). */}
        <div
          role="search"
          aria-label="추가된 System 검색"
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px 14px",
            marginTop: 10,
          }}
        >
          <label htmlFor="hub-system-search" style={{ fontWeight: 600 }}>
            System 찾기
          </label>
          <Input
            id="hub-system-search"
            ref={searchRef}
            prefix={<SearchOutlined style={{ color: C.muted }} />}
            placeholder="공통·Revision별 System 이름으로 검색"
            style={{ width: 340, maxWidth: "100%" }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <Button
              type="text"
              size="small"
              onClick={() => {
                setQ("");
                searchRef.current?.focus();
              }}
            >
              검색어 지우기
            </Button>
          )}
          <span role="status" style={{ marginLeft: "auto", fontSize: 12, color: C.textSub }}>
            공통 {shownCommon.length}개 · Revision별 {shownMatrix.length}개
          </span>
        </div>
        <Card size="small" title="Project 공통 System" extra={countChip(shownCommon.length)}>
          {note("Revision과 관계없이 Project에 한 번 추가하는 System")}
          <HubSystemTable
            rows={shownCommon}
            columns={[
              { key: "status", title: "상태", width: 180 },
              { key: "action", title: "작업", width: 140 },
            ]}
            empty={
              query && registeredCommon.length > 0
                ? "공통 System에서 검색 결과가 없습니다"
                : "추가된 공통 System이 없습니다"
            }
            renderCell={(s, col) =>
              col === "status" ? statusOf(s.status!, s.missingCount) : actionOf(s, null, s, addPath)
            }
          />
        </Card>
        <Card size="small" title="Revision별 System" extra={countChip(shownMatrix.length)}>
          {note(
            "EVT0, EVT1처럼 개발 차수마다 추가하는 System. Revision이 없으면 먼저 [+ Revision 추가]로 만드세요",
          )}
          <RevisionHeaders
            revisions={revisions}
            onChanged={reload}
            rows={shownMatrix}
            registrationCounts={perRevision}
            scroll={{
              id: "hub-matrix",
              label: "Revision별 System 표 스크롤",
              describedBy: "hub-matrix-help",
            }}
            empty={
              query && revisions.length > 0 && revisionMatrix.length > 0
                ? "Revision별 System에서 검색 결과가 없습니다"
                : undefined
            }
            renderCell={(row: HubMatrixRow, r) => {
              const cell = row.cells[String(r.id)] ?? { registrationId: null };
              return (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: 5,
                  }}
                >
                  {cell.registrationId != null &&
                    cell.status &&
                    statusOf(cell.status, cell.missingCount)}
                  {actionOf(row, r, cell, `${addPath}?revision=${r.id}&system=${row.systemId}`)}
                </div>
              );
            }}
          />
          <Typography.Text
            id="hub-matrix-help"
            type="secondary"
            style={{ display: "block", fontSize: 12, marginTop: 12 }}
          >
            수정할 Revision의 [수정]을 선택하세요. 표 안에서 스크롤해도 System 이름과 Revision
            머리글이 유지됩니다.
          </Typography.Text>
        </Card>
      </Space>
    </div>
  );
}
