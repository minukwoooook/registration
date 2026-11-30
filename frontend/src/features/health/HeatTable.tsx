import { Tooltip } from "antd";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import type { Heatmap, HeatmapCell, HeatmapRow, HeatState } from "../../api/types";
import { C } from "../../app/theme";
import { HeatBadge } from "../../components/HealthBadge";
import { HEAT_LABEL, shortTime } from "../../components/heatText";

type Column = Heatmap["columns"][number];

type Props = {
  data: Heatmap;
  view: "project" | "revision";
  productType: (code: string) => string;
  onOpen: (row: HeatmapRow, column: Column) => void;
};

// ui/style.md → 히트맵
const line = "1px solid #edf0f4";
const th: CSSProperties = {
  padding: "12px 10px",
  fontSize: 11,
  fontWeight: 500,
  color: "#8b93a1",
  background: C.headBg,
  textAlign: "center",
  whiteSpace: "nowrap",
  borderBottom: "1px solid #e8ebf0",
};
// The P / PR group label above the System names (same words as S1's Scope labels).
const group: CSSProperties = {
  ...th,
  padding: 10,
  fontSize: 10,
  letterSpacing: 0.2,
  background: "#f7f9fc",
  borderTop: "1px solid #eff1f5",
};
const sticky: CSSProperties = {
  position: "sticky",
  left: 0,
  zIndex: 1,
  textAlign: "left",
  paddingLeft: 24,
  minWidth: 240,
  boxShadow: "1px 0 0 #edf0f4",
};
const td: CSSProperties = { padding: "12px 10px", textAlign: "center", borderBottom: line };
const chipTag: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  padding: "2px 6px",
  borderRadius: 4,
  background: C.chipBg,
  color: "#8c96a7",
  fontSize: 10,
};
const revisionTag: CSSProperties = { ...chipTag, padding: "3px 6px" };

/** What a cell holds, per Revision (also the drawer's summary). */
export function CellLines({ cell }: { cell: HeatmapCell }) {
  return (
    <>
      {cell.detail.map((d) => {
        const extra = d.noCheck
          ? "No check"
          : [
              d.streak > 0 ? `${d.streak} in a row` : null,
              d.state === "ERROR" || d.state === "WARNING" ? d.message : null,
            ]
              .filter(Boolean)
              .join(" · ");
        return (
          <div key={d.registrationId} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {d.revisionName && <span>{d.revisionName}</span>}
            <HeatBadge state={d.state as HeatState} />
            {extra && <span>{extra}</span>}
          </div>
        );
      })}
    </>
  );
}

function lastChecked(cell: HeatmapCell): string | null {
  const times = cell.detail.map((d) => d.checkedAt).filter((t): t is string => !!t);
  return times.length ? times.sort().at(-1)! : null;
}

// S6 히트맵 table: rows Project (or Project · Revision), columns System with the P Systems first,
// a dot-and-name badge per cell. The Project column stays put while the System columns scroll
// sideways inside the panel.
export function HeatTable({ data, view, productType, onOpen }: Props) {
  if (data.rows.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: 50, color: "#929baa", fontSize: 12 }}>
        No Projects to show
      </div>
    );
  }
  const pCols = data.columns.filter((c) => c.scope === "P");
  const prCols = data.columns.filter((c) => c.scope !== "P");
  const cols = [...pCols, ...prCols];

  return (
    <div style={{ overflowX: "auto", maxWidth: "100%" }}>
      <table
        style={{ borderCollapse: "collapse", width: "100%", minWidth: 880, background: "#fff" }}
      >
        <thead>
          <tr>
            <th rowSpan={2} style={{ ...group, ...sticky, background: C.headBg, width: "32%" }}>
              {view === "revision" ? "Project · Revision" : "Project"}
            </th>
            {pCols.length > 0 && (
              <th colSpan={pCols.length} style={group}>
                Per Project (P)
              </th>
            )}
            {prCols.length > 0 && (
              <th
                colSpan={prCols.length}
                style={{ ...group, borderLeft: pCols.length ? line : undefined }}
              >
                Per Revision (PR)
              </th>
            )}
          </tr>
          <tr>
            {cols.map((c, i) => (
              <th
                key={c.systemId}
                style={{ ...th, borderLeft: i === pCols.length && i > 0 ? line : undefined }}
              >
                <Link to={`/systems/${c.systemId}`} style={{ color: C.textStrong }}>
                  {c.name}
                </Link>
                <small
                  style={{
                    display: "block",
                    fontSize: 10,
                    fontWeight: 400,
                    color: "#a0a8b4",
                    marginTop: 4,
                  }}
                >
                  {c.scope}
                </small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, ri) => {
            const first = ri === 0 || data.rows[ri - 1].projectId !== row.projectId;
            return (
              <tr key={`${row.projectId}-${row.revisionId ?? ""}`}>
                <td style={{ ...td, ...sticky, background: "#fff" }}>
                  {first ? (
                    <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                      <Link to={`/projects/${row.projectId}`} className="reg-name">
                        {row.displayName}
                      </Link>
                      {row.productType && (
                        <span style={chipTag}>{productType(row.productType)}</span>
                      )}
                      {row.revisionName && <span style={revisionTag}>{row.revisionName}</span>}
                    </span>
                  ) : (
                    <span style={{ ...revisionTag, marginLeft: 20 }}>{row.revisionName}</span>
                  )}
                </td>
                {cols.map((c, i) => {
                  const edge = i === pCols.length && i > 0 ? line : undefined;
                  if (view === "revision" && !first && c.scope === "P") {
                    return (
                      <td key={c.systemId} style={{ ...td, borderLeft: edge }}>
                        <span style={{ color: "#b5bdc9", fontSize: 10 }}>Per Project</span>
                      </td>
                    );
                  }
                  const cell = row.cells[String(c.systemId)];
                  return (
                    <td key={c.systemId} style={{ ...td, borderLeft: edge }}>
                      {cell ? (
                        <Cell cell={cell} row={row} column={c} onOpen={onOpen} />
                      ) : (
                        <span aria-label={`${c.name}: Not added`}>
                          <HeatBadge state={null} style={{ minWidth: 65 }} />
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type CellProps = {
  cell: HeatmapCell;
  row: HeatmapRow;
  column: Column;
  onOpen: Props["onOpen"];
};

function Cell({ cell, row, column, onOpen }: CellProps) {
  const at = lastChecked(cell);
  const tip = (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
      <b>
        {column.name} · {row.displayName}
      </b>
      <CellLines cell={cell} />
      {at && <span style={{ color: C.faint }}>Last checked {shortTime(at)}</span>}
    </div>
  );
  return (
    <Tooltip title={tip} color="#fff" styles={{ container: { color: C.text } }}>
      <button
        type="button"
        className="reg-heat-cell"
        aria-label={`${column.name}: ${HEAT_LABEL[cell.state as HeatState]}`}
        onClick={() => onOpen(row, column)}
      >
        <HeatBadge state={cell.state as HeatState} style={{ minWidth: 65 }} />
      </button>
    </Tooltip>
  );
}
