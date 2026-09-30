import { C } from "../app/theme";

type Props = {
  project: boolean;
  revision: boolean;
  system: boolean;
  revisionCount?: number;
  systemCount?: number;
};

const STEPS = ["project", "revision", "system"] as const;
const LABEL = { project: "Project", revision: "Revision", system: "System" };

const dot = (done: boolean, current: boolean) => ({
  width: 22,
  height: 22,
  borderRadius: 11,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 12,
  fontWeight: 700,
  boxSizing: "border-box" as const,
  ...(done
    ? { background: C.primary, color: "#fff" }
    : current
      ? { background: "#fff", color: C.primary, border: `2px solid ${C.primary}` }
      : { background: "#fff", color: C.faint, border: `1px solid ${C.offLine}` }),
});

// Project → Revision → System on the PM screens (hub, System 추가, 입력). Shows progress
// only; nothing forces the order (screens.md → 전역 레이아웃). The first open step is current.
export function StepIndicator(props: Props) {
  const current = STEPS.find((k) => !props[k]);
  const count = { project: undefined, revision: props.revisionCount, system: props.systemCount };
  return (
    <ol
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        listStyle: "none",
        margin: 0,
        padding: 0,
      }}
    >
      {STEPS.map((key, i) => (
        <li
          key={key}
          data-done={String(props[key])}
          data-current={String(key === current)}
          style={{ display: "inline-flex", alignItems: "center", gap: 12 }}
        >
          {i > 0 && <span aria-hidden style={{ width: 48, height: 1, background: C.offLine }} />}
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <span style={dot(props[key], key === current)}>{props[key] ? "✓" : i + 1}</span>
            <span
              style={{ fontWeight: 600, color: props[key] || key === current ? C.text : C.faint }}
            >
              {LABEL[key]}
              {count[key] != null ? ` (${count[key]})` : ""}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
