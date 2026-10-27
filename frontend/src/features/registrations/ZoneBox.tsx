import { ArrowDownOutlined, ArrowUpOutlined } from "@ant-design/icons";
import { Button } from "antd";
import type { ReactNode } from "react";
import { C } from "../../app/theme";

/** ↑↓ of an Input Group head in the S8 preview: among the Input Groups shown. */
export function GroupMove({
  name,
  zones,
  onMove,
}: {
  name: string;
  zones: { kind: string; name: string }[];
  onMove: (name: string, dir: -1 | 1) => void;
}) {
  const groups = zones.filter((z) => z.kind === "group").map((z) => z.name);
  const at = groups.indexOf(name);
  return (
    <span style={{ display: "inline-flex" }}>
      <Button
        type="text"
        size="small"
        icon={<ArrowUpOutlined />}
        aria-label={`${name} 위로`}
        disabled={at === 0}
        onClick={() => onMove(name, -1)}
      />
      <Button
        type="text"
        size="small"
        icon={<ArrowDownOutlined />}
        aria-label={`${name} 아래로`}
        disabled={at === groups.length - 1}
        onClick={() => onMove(name, 1)}
      />
    </span>
  );
}

// One input zone (ui/style.md → 입력 구역): Common, an Input Group and an Item별 Input Group all
// look alike, a thin box with a head line of name · extra on the right. The only description is
// the preview's "Item 예시" on an Item zone.
export function ZoneBox({
  name,
  description,
  extra,
  selected = false,
  onSelect,
  children,
}: {
  name: string;
  description?: string;
  /** Right end of the head: the remaining count (S5) or edit buttons (S8). */
  extra?: ReactNode;
  selected?: boolean;
  onSelect?: () => void;
  children?: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={name}
      style={{ border: `1px solid ${C.line}`, borderRadius: 7, padding: "8px 10px" }}
    >
      <div
        data-zone-head
        onClick={onSelect}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          margin: "-4px -6px 6px",
          padding: "2px 6px",
          borderRadius: 4,
          cursor: onSelect ? "pointer" : undefined,
          background: selected ? "#e6f4ff" : undefined,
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
        <span style={{ fontSize: 12, color: C.muted, flex: 1, whiteSpace: "nowrap" }}>
          {description}
        </span>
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
