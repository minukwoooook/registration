import type { ReactNode } from "react";
import { C } from "../../app/theme";

// One input zone (ui/style.md → 입력 구역): Common, an Input Group and an Item별 Input Group all
// look alike, a thin box with a head line of name · extra on the right.
export function ZoneBox({
  name,
  description,
  extra,
  leading,
  headRef,
  selected = false,
  onSelect,
  children,
}: {
  name: string;
  description?: string;
  /** Right end of the head: the remaining count (S5) or edit buttons (S8). */
  extra?: ReactNode;
  leading?: ReactNode;
  headRef?: (node: HTMLDivElement | null) => void;
  selected?: boolean;
  onSelect?: () => void;
  children?: ReactNode;
}) {
  const Head = onSelect ? "button" : "div";
  return (
    <div
      role="group"
      aria-label={name}
      style={{ border: `1px solid ${C.line}`, borderRadius: 7, padding: "8px 10px" }}
    >
      <div
        ref={headRef}
        data-zone-head
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          margin: "-4px -6px 6px",
          padding: "2px 6px",
          borderRadius: 4,
          background: selected ? C.primarySoft : undefined,
          border: `1px solid ${selected ? C.primary : "transparent"}`,
        }}
      >
        {leading}
        <Head
          type={onSelect ? "button" : undefined}
          aria-label={onSelect ? name : undefined}
          aria-pressed={onSelect ? selected : undefined}
          onClick={onSelect}
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "2px 8px",
            flex: 1,
            minWidth: 0,
            padding: 0,
            border: 0,
            background: "transparent",
            textAlign: "left",
            font: "inherit",
            cursor: onSelect ? "pointer" : undefined,
          }}
        >
          <span
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: C.text,
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
            title={name}
          >
            {name}
          </span>
          <span style={{ fontSize: onSelect ? 11 : 12, color: C.muted, whiteSpace: "nowrap" }}>
            {description}
          </span>
        </Head>
        {extra && (
          <span style={{ flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
            {extra}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}
