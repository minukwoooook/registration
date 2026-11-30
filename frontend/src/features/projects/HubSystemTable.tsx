import type { CSSProperties, ReactNode } from "react";
import { C } from "../../app/theme";
import { groupSpans, sortByGroup, type SystemRow } from "./hubRows";

type Row = SystemRow & { defaultSystem?: boolean };

type Props<R extends Row> = {
  rows: R[];
  /** The columns after System Group and System, each cell drawn by `renderCell`. */
  columns: { key: string; title: ReactNode; width?: number }[];
  renderCell: (row: R, key: string) => ReactNode;
  empty: ReactNode;
  /** Scroll inside the panel with the header row and the Group and System columns fixed (the
   * Revision matrix, screens.md → S3). `label` names the scroll region. */
  scroll?: { id: string; label: string; describedBy: string };
};

const GROUP_W = 120;
const SYSTEM_W = 260;
/** A Revision column's least width while the matrix scrolls sideways. */
const COLUMN_W = 176;

const th: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: C.textSub,
  textAlign: "left",
  padding: "10px 12px",
  background: C.headBg,
  borderBottom: `1px solid ${C.line}`,
  verticalAlign: "top",
};
const td: CSSProperties = {
  padding: "9px 12px",
  borderBottom: `1px solid ${C.lineSoft}`,
  verticalAlign: "middle",
};
const tag: CSSProperties = {
  marginLeft: 6,
  padding: "0 6px",
  borderRadius: 4,
  background: C.chipBg,
  fontSize: 11,
  fontWeight: 600,
};

// The S3 hub table (spec.md → Project 허브): System Group → System, then the given columns.
// Rows are in Group order (미분류 last), a Group's rows share one Group cell.
export function HubSystemTable<R extends Row>({
  rows,
  columns,
  renderCell,
  empty,
  scroll,
}: Props<R>) {
  const sorted = sortByGroup(rows);
  const spans = groupSpans(sorted);
  // While scrolling, the header row sticks to the top and the first two columns to the left.
  const fixed = (left: number, z: number): CSSProperties =>
    scroll ? { position: "sticky", left, zIndex: z, background: "#fff" } : {};
  const head = (left?: number): CSSProperties =>
    scroll
      ? {
          position: "sticky",
          top: 0,
          zIndex: left == null ? 3 : 5,
          ...(left == null ? { minWidth: COLUMN_W } : { left }),
          boxShadow:
            left === GROUP_W ? `2px 0 0 ${C.line}, 0 1px 0 ${C.line}` : `0 1px 0 ${C.line}`,
        }
      : {};
  const table = (
    <table
      style={{
        borderCollapse: "separate",
        borderSpacing: 0,
        width: "100%",
        background: "#fff",
        ...(scroll
          ? { minWidth: GROUP_W + SYSTEM_W + COLUMN_W * columns.length }
          : {
              // fixed widths hold; the System column takes what is left
              tableLayout: "fixed",
              border: `1px solid ${C.line}`,
              borderRadius: 8,
              overflow: "hidden",
            }),
      }}
    >
      <thead>
        <tr>
          <th scope="col" style={{ ...th, width: GROUP_W, ...head(0) }}>
            System Group
          </th>
          <th scope="col" style={{ ...th, width: scroll ? SYSTEM_W : undefined, ...head(GROUP_W) }}>
            System
          </th>
          {columns.map((c) => (
            <th scope="col" key={c.key} style={{ ...th, width: c.width, ...head() }}>
              {c.title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((row, i) => (
          <tr key={row.systemId}>
            {spans[i] > 0 && (
              <td
                rowSpan={spans[i]}
                style={{
                  ...td,
                  verticalAlign: "top",
                  fontSize: 13,
                  color: row.group ? C.textSub : C.faint,
                  borderRight: `1px solid ${C.lineSoft}`,
                  ...fixed(0, 1),
                }}
              >
                {row.group ?? "Ungrouped"}
              </td>
            )}
            <td
              style={{
                ...td,
                ...fixed(GROUP_W, 2),
                ...(scroll && { boxShadow: `2px 0 0 ${C.line}` }),
              }}
            >
              <b>{row.name}</b>
              {row.defaultSystem && <span style={tag}>Default</span>}
              {row.description && (
                <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>{row.description}</div>
              )}
            </td>
            {columns.map((c) => (
              <td key={c.key} style={td}>
                {renderCell(row, c.key)}
              </td>
            ))}
          </tr>
        ))}
        {sorted.length === 0 && (
          <tr>
            <td colSpan={columns.length + 2} style={{ ...td, color: C.muted }}>
              {empty}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
  if (!scroll) return table;
  return (
    <div
      id={scroll.id}
      role="region"
      aria-label={scroll.label}
      aria-describedby={scroll.describedBy}
      tabIndex={0}
      style={{
        overflow: "auto",
        maxHeight: "min(560px, 65vh)",
        border: `1px solid ${C.line}`,
        borderRadius: 8,
      }}
    >
      {table}
    </div>
  );
}
