import { CheckCircleFilled } from "@ant-design/icons";
import { Typography } from "antd";

type Props = { project: boolean; revision: boolean; system: boolean };

const STEPS = [
  ["project", "①Project"],
  ["revision", "②Revision"],
  ["system", "③System"],
] as const;

// ①Project → ②Revision → ③System on the PM screens (hub, System 추가, 입력).
// Shows progress only; nothing forces the order (screens.md → 전역 레이아웃).
export function StepIndicator(props: Props) {
  return (
    <ol style={{ display: "flex", gap: 8, listStyle: "none", margin: 0, padding: 0 }}>
      {STEPS.map(([key, label], i) => (
        <li key={key} data-done={String(props[key])}>
          {i > 0 && (
            <span aria-hidden style={{ color: "#999", marginRight: 8 }}>
              →
            </span>
          )}
          <Typography.Text type={props[key] ? undefined : "secondary"} strong={props[key]}>
            {props[key] && <CheckCircleFilled style={{ color: "#52c41a", marginRight: 4 }} />}
            {label}
          </Typography.Text>
        </li>
      ))}
    </ol>
  );
}
