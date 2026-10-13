import type { CSSProperties, ReactNode } from "react";
import { C } from "../../app/theme";
import { groupSpans, sortByGroup, type SystemRow } from "./hubRows";

type Row = SystemRow & { predecessors?: string[]; defaultSystem?: boolean };

type Props<R extends Row> = {
  rows: R[];
  /** The columns after System Group and System, each cell drawn by `renderCell`. */
  columns: { key: string; title: ReactNode }[];
  renderCell: (row: R, key: string) => ReactNode;
  empty: ReactNode;
};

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
export function HubSystemTable<R extends Row>({ rows, columns, renderCell, empty }: Props<R>) {
  const sorted = sortByGroup(rows);
  const spans = groupSpans(sorted);
  return (
    <table
      style={{
        borderCollapse: "separate",
        borderSpacing: 0,
        width: "100%",
        background: "#fff",
        border: `1px solid ${C.line}`,
        borderRadius: 8,
        overflow: "hidden",
      }}
    >
      <thead>
        <tr>
          <th scope="col" style={{ ...th, width: 120 }}>
            System Group
          </th>
          <th scope="col" style={{ ...th, width: 260 }}>
            System
          </th>
          {columns.map((c) => (
            <th scope="col" key={c.key} style={th}>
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
                  fontWeight: 600,
                  color: row.group ? C.textStrong : C.faint,
                  borderRight: `1px solid ${C.lineSoft}`,
                }}
              >
                {row.group ?? "미분류"}
              </td>
            )}
            <td style={td}>
              <b>{row.name}</b>
              {row.defaultSystem && <span style={tag}>기본</span>}
              {!!row.predecessors?.length && (
                <span style={{ marginLeft: 6, color: C.muted }}>
                  선행 {row.predecessors.join(", ")}
                </span>
              )}
              {row.description && (
                <div
                  title={row.description}
                  style={{
                    maxWidth: 260,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontSize: 12,
                    color: C.muted,
                  }}
                >
                  {row.description}
                </div>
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
}
