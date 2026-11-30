import { EditOutlined, EyeOutlined } from "@ant-design/icons";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { C } from "../../app/theme";

import type { HubActionKind } from "./hubRows";

const TEXT: Record<HubActionKind, string> = { edit: "Edit", view: "View", add: "+ Add" };
const ICON = { edit: <EditOutlined />, view: <EyeOutlined />, add: null };

const base: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  height: 28,
  padding: "0 10px",
  borderRadius: 6,
  fontSize: 12,
  whiteSpace: "nowrap",
};
const LOOK: Record<HubActionKind, CSSProperties> = {
  edit: { color: C.primary, border: "1px solid transparent", padding: "0 6px" },
  view: { color: C.textSub, border: `1px solid ${C.line}`, background: "#fff" },
  add: { color: C.textSub, border: `1px dashed ${C.offLine}`, background: "#fff" },
};

// One S3 action button, a router link: [✎ 수정], [보기] or [+ 추가] (style.md → 상태 표시).
// `focusKey` names it for the return to the hub (screens.md → S3 돌아왔을 때 복원).
export function HubAction({
  kind,
  to,
  label,
  focusKey,
}: {
  kind: HubActionKind;
  to: string;
  /** The accessible name. */
  label: string;
  focusKey: string;
}) {
  return (
    <Link
      to={to}
      aria-label={label}
      data-hub-focus={focusKey}
      className={`reg-hub-act reg-hub-act-${kind}`}
      style={{ ...base, ...LOOK[kind] }}
    >
      {ICON[kind]}
      {TEXT[kind]}
    </Link>
  );
}
