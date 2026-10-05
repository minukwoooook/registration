import { Tooltip, Typography } from "antd";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import type { Heatmap, HeatmapCell, HeatmapRow, HeatState } from "../../api/types";
import { C } from "../../app/theme";
import { HeatSquare } from "../../components/HealthBadge";
import { HEAT_LABEL, shortTime } from "../../components/heatText";

type Column = Heatmap["columns"][number];

type Props = {
  data: Heatmap;
  view: "project" | "revision";
  productType: (code: string) => string;
  onOpen: (row: HeatmapRow, column: Column) => void;
};

const border = `1px solid #e6e8eb`;
const th: CSSProperties = {
  width: 64,
  minWidth: 64,
  maxWidth: 64,
  overflowWrap: "anywhere",
  padding: "6px 4px",
  fontSize: 11,
  fontWeight: 600,
  color: C.textStrong,
  background: C.headBg,
  textAlign: "center",
  lineHeight: 1.25,
  verticalAlign: "bottom",
  border,
};
// The P / PR group label above the System names (same words as S1's Scope labels).
const group: CSSProperties = {
  padding: "4px 6px",
  fontSize: 11,
  fontWeight: 600,
  color: C.textSub,
  background: C.headBg,
  textAlign: "left",
  whiteSpace: "nowrap",
  border,
};
const sticky: CSSProperties = { position: "sticky", left: 0, zIndex: 1 };
const sep: CSSProperties = { width: 4, minWidth: 4, padding: 0, background: C.line, border };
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

/** What a cell holds, per Revision (also the drawer's summary). */
export function CellLines({ cell }: { cell: HeatmapCell }) {
  return (
    <>
      {cell.detail.map((d) => {
        const extra = d.noCheck
          ? "체크 없음"
          : [
              d.streak > 0 ? `${d.streak}회 연속` : null,
              d.state === "ERROR" || d.state === "WARNING" ? d.message : null,
            ]
              .filter(Boolean)
              .join(" · ");
        return (
          <div key={d.registrationId} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {d.revisionName && <span>{d.revisionName}</span>}
            <HeatSquare state={d.state as HeatState} />
            <b>{HEAT_LABEL[d.state as HeatState]}</b>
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

// S6 히트맵 table (canvas H3 · H4): rows Project (or Project · Revision), columns System with
// the P Systems first, a small square per cell. The Project column stays put while the System
// columns scroll sideways.
export function HeatTable({ data, view, productType, onOpen }: Props) {
  if (data.rows.length === 0) {
    return <Typography.Text type="secondary">보여줄 Project가 없습니다</Typography.Text>;
  }
  const pCols = data.columns.filter((c) => c.scope === "P");
  const prCols = data.columns.filter((c) => c.scope !== "P");
  const cols: (Column | null)[] = [
    ...pCols,
    ...(pCols.length && prCols.length ? [null] : []),
    ...prCols,
  ];

  return (
    <div style={{ overflowX: "auto", maxWidth: "100%" }}>
      <table style={{ borderCollapse: "collapse", background: "#fff" }}>
        <thead>
          <tr>
            <th
              rowSpan={2}
              style={{
                ...sticky,
                textAlign: "left",
                verticalAlign: "bottom",
                fontSize: 12,
                color: C.textSub,
                padding: "6px 10px",
                background: C.headBg,
                minWidth: 170,
                border,
              }}
            >
              {view === "revision" ? "Project · Revision" : "Project"}
            </th>
            {pCols.length > 0 && (
              <th colSpan={pCols.length} style={group}>
                Project 공통 (P)
              </th>
            )}
            {pCols.length > 0 && prCols.length > 0 && <th rowSpan={2} style={sep} />}
            {prCols.length > 0 && (
              <th colSpan={prCols.length} style={group}>
                Revision별 (PR)
              </th>
            )}
          </tr>
          <tr>
            {cols.map((c) =>
              c ? (
                <th key={c.systemId} style={th}>
                  <Link to={`/systems/${c.systemId}`} style={{ color: "inherit" }}>
                    {c.name}
                  </Link>
                  <small style={{ display: "block", fontWeight: 400, color: "#6b737d" }}>
                    {c.scope}
                  </small>
                </th>
              ) : null,
            )}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, ri) => {
            const first = ri === 0 || data.rows[ri - 1].projectId !== row.projectId;
            return (
              <tr key={`${row.projectId}-${row.revisionId ?? ""}`}>
                <td
                  style={{
                    ...sticky,
                    fontSize: 12,
                    whiteSpace: "nowrap",
                    padding: "0 10px",
                    height: 30,
                    background: "#fff",
                    border,
                    boxShadow: `2px 0 0 #e6e8eb`,
                  }}
                >
                  {first ? (
                    <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                      <Link
                        to={`/projects/${row.projectId}`}
                        style={{ fontWeight: 700, color: C.text }}
                      >
                        {row.displayName}
                      </Link>
                      {row.productType && (
                        <span style={chipTag}>{productType(row.productType)}</span>
                      )}
                      {row.revisionName && <span>{row.revisionName}</span>}
                    </span>
                  ) : (
                    <span style={{ paddingLeft: 50 }}>{row.revisionName}</span>
                  )}
                </td>
                {cols.map((c, i) => {
                  if (!c) return <td key={`sep${i}`} style={sep} />;
                  if (view === "revision" && !first && c.scope === "P") {
                    return <td key={c.systemId} style={{ background: "#fafbfc", border }} />;
                  }
                  const cell = row.cells[String(c.systemId)];
                  return (
                    <td
                      key={c.systemId}
                      style={{ height: 30, padding: 0, textAlign: "center", border }}
                    >
                      {cell ? (
                        <Cell cell={cell} row={row} column={c} onOpen={onOpen} />
                      ) : (
                        <span aria-label={`${c.name}: 미등록`}>
                          <HeatSquare state={null} />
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
      {at && <span style={{ color: C.faint }}>마지막 체크 {shortTime(at)}</span>}
    </div>
  );
  return (
    <Tooltip title={tip} color="#fff" styles={{ container: { color: C.text } }}>
      <button
        type="button"
        aria-label={`${column.name}: ${HEAT_LABEL[cell.state as HeatState]}`}
        onClick={() => onOpen(row, column)}
        style={{
          width: "100%",
          height: 30,
          border: "none",
          background: "transparent",
          cursor: "pointer",
          padding: 0,
        }}
      >
        <HeatSquare state={cell.state as HeatState} />
      </button>
    </Tooltip>
  );
}
