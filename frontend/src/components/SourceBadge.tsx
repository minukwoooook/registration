import { C } from "../app/theme";

type Props = { kind: "default" } | { kind: "link"; from: string };

// Value source badge (screens.md → 공통 표시 규칙): 기본값 purple, Link blue.
export function SourceBadge(props: Props) {
  const link = props.kind === "link";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: 20,
        padding: "0 6px",
        borderRadius: 4,
        fontSize: 11,
        fontWeight: 600,
        background: link ? C.primarySoft : C.defaultBg,
        color: link ? C.primary : C.defaultText,
      }}
    >
      {link ? `Linked from ${props.from} · read-only` : "Default"}
    </span>
  );
}
