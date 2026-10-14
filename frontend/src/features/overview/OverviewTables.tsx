import { Table, Tooltip, Typography } from "antd";
import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import type { OverviewCell, OverviewRow, OverviewSystemRow } from "../../api/types";
import { C, STATE } from "../../app/theme";
import { RecommendChip } from "../../components/RecommendChip";
import { StatusBadge } from "../../components/StatusBadge";

export type SortKey = "registered" | "inProgress" | "incomplete" | "dueSoon" | "recommended";
export type Sort = { key: SortKey; order: "asc" | "desc" } | null;

const SCOPE_LABEL: Record<string, string> = { P: "Project 공통", PR: "Revision별" };

const chipTag: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  height: 20,
  padding: "0 6px",
  borderRadius: 4,
  background: C.chipBg,
  color: C.textStrong,
  fontSize: 11,
  fontWeight: 600,
};
const pill: CSSProperties = {
  display: "inline-flex",
  justifyContent: "center",
  minWidth: 28,
  height: 22,
  alignItems: "center",
  padding: "0 8px",
  borderRadius: 11,
  fontSize: 12,
  fontWeight: 500,
  boxSizing: "border-box",
};
const COUNT_LOOK: Record<string, CSSProperties> = {
  inProgress: { background: STATE.progress.bg, color: STATE.progress.fg },
  incomplete: { background: STATE.need.bg, color: STATE.need.fg },
  dueSoon: {
    background: "#fff",
    color: STATE.need.fg,
    border: `1px solid ${STATE.need.fg}`,
    fontWeight: 600,
  },
  recommended: { background: "#fff", color: C.primary, border: `1px dashed ${C.primaryDashed}` },
};

function Count({ n, kind, label }: { n: number; kind: string; label: string }) {
  if (n === 0) return <span style={{ color: "#c5cbd4" }}>0</span>;
  return (
    <span aria-label={`${label} ${n}`} style={{ ...pill, ...COUNT_LOOK[kind] }}>
      {n}
    </span>
  );
}

function Progress({ counts }: { counts: OverviewRow["counts"] }) {
  const total = Math.max(counts.registered + counts.dueSoon, 1);
  const parts = [
    { n: counts.inProgress, color: "#7896c8", label: "입력 완료" },
    { n: counts.incomplete, color: "#e0a27a", label: "입력 필요" },
    { n: counts.dueSoon, color: "#f0cdb5", label: "추가 필요" },
  ];
  const texts = parts.map((p) => `${p.label} ${p.n}`);
  return (
    <Tooltip title={texts.join(" · ")} styles={{ root: { maxWidth: "none" } }}>
      {/* Padding widens the 4px bar's hover target. */}
      <div style={{ padding: "6px 0", width: 85 }}>
        <div
          role="img"
          aria-label={`진행: ${texts.join(", ")}`}
          style={{
            display: "flex",
            height: 4,
            borderRadius: 9,
            overflow: "hidden",
            background: "#edf0f5",
          }}
        >
          {parts.map((p) => (
            <span key={p.label} style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />
          ))}
        </div>
      </div>
    </Tooltip>
  );
}

const addPath = (projectId: number, systemId: number, revisionId: number | null) =>
  `/projects/${projectId}/systems/new?${revisionId != null ? `revision=${revisionId}&` : ""}system=${systemId}`;

/** A registered cell (→ S5) or a recommended one (→ S4), named `name` (Revision, Project). */
function CellChip({
  cell,
  name,
  projectId,
  systemId,
}: {
  cell: OverviewCell;
  name: string | null;
  projectId: number;
  systemId: number;
}) {
  if (cell.registrationId != null) {
    return (
      <Link to={`/registrations/${cell.registrationId}`}>
        {name ? (
          <StatusBadge
            status={cell.status!}
            missingCount={cell.missingCount ?? 0}
            name={name}
            chip
          />
        ) : (
          <StatusBadge status={cell.status!} missingCount={cell.missingCount ?? 0} />
        )}
      </Link>
    );
  }
  return (
    <RecommendChip
      name={name ?? undefined}
      reasons={cell.recommend ?? []}
      daysLeft={cell.daysLeft}
      to={addPath(projectId, systemId, cell.revisionId)}
    />
  );
}

const stop = (node: ReactNode) => (
  <span onClick={(e) => e.stopPropagation()} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
    {node}
  </span>
);

type ProjectTableProps = {
  rows: OverviewRow[];
  /** The System filter: adds its status column. */
  system?: { systemId: number; name: string } | null;
  productType: (code: string) => string;
  sort: Sort;
  onSort: (sort: Sort) => void;
  onOpen: (projectId: number) => void;
};

const COUNT_COLUMNS: { key: SortKey; title: string; kind: string }[] = [
  { key: "registered", title: "추가한 System", kind: "" },
  { key: "inProgress", title: "입력 완료", kind: "inProgress" },
  { key: "incomplete", title: "입력 필요", kind: "incomplete" },
  { key: "dueSoon", title: "추가 필요", kind: "dueSoon" },
  { key: "recommended", title: "추가 추천", kind: "recommended" },
];

// S1 Project 기준 보기 (canvas F1, F1b): one row per Project, count columns sortable. A row opens
// the hub; with a System filter its status column is added (PR: a chip per Revision).
export function ProjectTable({
  rows,
  system,
  productType,
  sort,
  onSort,
  onOpen,
}: ProjectTableProps) {
  const sorted = sort
    ? [...rows].sort(
        (a, b) => (a.counts[sort.key] - b.counts[sort.key]) * (sort.order === "asc" ? 1 : -1),
      )
    : rows;
  return (
    <Table<OverviewRow>
      rowKey="projectId"
      pagination={false}
      dataSource={sorted}
      locale={{ emptyText: "조건에 맞는 Project가 없습니다" }}
      onRow={(r) => ({ onClick: () => onOpen(r.projectId), style: { cursor: "pointer" } })}
      onChange={(_, __, sorter) => {
        const s = Array.isArray(sorter) ? sorter[0] : sorter;
        onSort(
          s?.order
            ? { key: s.columnKey as SortKey, order: s.order === "ascend" ? "asc" : "desc" }
            : null,
        );
      }}
      columns={[
        {
          title: "Project",
          key: "project",
          render: (_, r) => (
            <div>
              <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                <span className="reg-name">{r.displayName}</span>
                {r.productType && <span style={chipTag}>{productType(r.productType)}</span>}
              </span>
              <div className="reg-code">{r.code}</div>
            </div>
          ),
        },
        {
          title: "Revision · 최근 MTO",
          key: "revisions",
          render: (_, r) => `${r.revisionCount} · ${r.latestMto ? r.latestMto.slice(2) : "─"}`,
        },
        ...COUNT_COLUMNS.map((c) => ({
          title: c.title,
          key: c.key,
          sorter: true,
          sortDirections: ["descend" as const, "ascend" as const],
          sortOrder:
            sort?.key === c.key
              ? sort.order === "asc"
                ? ("ascend" as const)
                : ("descend" as const)
              : null,
          render: (_: unknown, r: OverviewRow) =>
            c.kind ? <Count n={r.counts[c.key]} kind={c.kind} label={c.title} /> : r.counts[c.key],
        })),
        { title: "진행", key: "progress", render: (_, r) => <Progress counts={r.counts} /> },
        ...(system
          ? [
              {
                title: `${system.name} 상태`,
                key: "system",
                onHeaderCell: () => ({ style: { background: "#eef3fb" } }),
                render: (_: unknown, r: OverviewRow) =>
                  stop(
                    (r.systemColumn?.cells ?? []).map((cell) => (
                      <CellChip
                        key={cell.revisionId ?? 0}
                        cell={cell}
                        name={cell.revisionName}
                        projectId={r.projectId}
                        systemId={system.systemId}
                      />
                    )),
                  ),
              },
            ]
          : []),
      ]}
    />
  );
}

function summary(c: OverviewSystemRow["counts"]): string {
  return [
    ["입력 완료", c.inProgress],
    ["입력 필요", c.incomplete],
    ["지원 종료", c.done],
    ["비활성", c.deactivated],
    ["추가 필요", c.dueSoon],
    ["추가 추천", c.recommended],
  ]
    .filter(([, n]) => n)
    .map(([label, n]) => `${label} ${n}`)
    .join(" · ");
}

// S1 System 기준 보기 (canvas F2): one row per System, its Projects as status chips; recommended
// ones are dashed.
export function SystemTable({ rows }: { rows: OverviewSystemRow[] }) {
  return (
    <Table<OverviewSystemRow>
      rowKey="systemId"
      pagination={false}
      dataSource={rows}
      locale={{ emptyText: "표시할 System이 없습니다" }}
      columns={[
        {
          title: "System",
          key: "name",
          width: 200,
          render: (_, s) => (
            <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
              <Link to={`/systems/${s.systemId}`}>
                <b>{s.name}</b>
              </Link>
              <span style={chipTag}>{SCOPE_LABEL[s.scope]}</span>
            </span>
          ),
        },
        {
          title: "담당",
          key: "owners",
          width: 110,
          render: (_, s) => s.ownerNames.join(", ") || "─",
        },
        {
          title: "요약",
          key: "summary",
          width: 190,
          render: (_, s) => (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {summary(s.counts)}
            </Typography.Text>
          ),
        },
        {
          title: "Project",
          key: "chips",
          render: (_, s) =>
            stop(
              s.chips.map((c) => (
                <CellChip
                  key={`${c.projectId}-${c.revisionId}`}
                  cell={c}
                  name={c.revisionName ? `${c.displayName}/${c.revisionName}` : c.displayName}
                  projectId={c.projectId}
                  systemId={s.systemId}
                />
              )),
            ),
        },
      ]}
    />
  );
}
