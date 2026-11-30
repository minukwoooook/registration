import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";

// The top-left link to a screen's fixed parent (screens.md → 공통): an icon and where it goes
// ("Project Systems"), no back arrow, so it does not read as "back". Arrows stay on real backs.
// Its accessible name is "Go to <text>"; the Korean ADMIN screen passes its own (ADR-0040).
export function ParentLink({
  to,
  text,
  icon,
  label,
  style,
}: {
  to: string;
  text: string;
  /** An outline icon of the destination; it is hidden from screen readers. */
  icon: ReactNode;
  /** Accessible name and tooltip; defaults to "Go to <text>". */
  label?: string;
  style?: CSSProperties;
}) {
  const name = label ?? `Go to ${text}`;
  return (
    <Link
      to={to}
      aria-label={name}
      title={name}
      style={{ display: "inline-flex", alignItems: "center", gap: 6, ...style }}
    >
      <span aria-hidden style={{ display: "inline-flex" }}>
        {icon}
      </span>
      {text}
    </Link>
  );
}
