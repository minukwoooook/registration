import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";

// The top-left link to a screen's fixed parent (screens.md → 공통): an icon and where it goes
// ("System 목록으로"), no back arrow, so it does not read as "back". Arrows stay on real backs.
export function ParentLink({
  to,
  text,
  icon,
  style,
}: {
  to: string;
  text: string;
  /** An outline icon of the destination; it is hidden from screen readers. */
  icon: ReactNode;
  style?: CSSProperties;
}) {
  const label = `${text} 이동`;
  return (
    <Link
      to={to}
      aria-label={label}
      title={label}
      style={{ display: "inline-flex", alignItems: "center", gap: 6, ...style }}
    >
      <span aria-hidden style={{ display: "inline-flex" }}>
        {icon}
      </span>
      {text}
    </Link>
  );
}
