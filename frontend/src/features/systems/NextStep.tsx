// "첫 폼 발행 · 다음 할 일": under the Draft bar of a System with no published version
// (screens.md → 입력 정의 편집기 → 다음 할 일 안내, style.md: a blue box).
import { Button } from "antd";
import { C } from "../../app/theme";

type Props = {
  /** The first Input that needs settings (reviewModel → draftProblems). */
  problem?: { name: string; text: string };
  inputCount: number;
  mode: "edit" | "preview";
  onResume: () => void;
  onAdd: () => void;
  onPreview: () => void;
  onReview: () => void;
};

export function NextStep(p: Props) {
  const [text, button, go] = p.problem
    ? [`${p.problem.name} · ${p.problem.text}`, "설정 이어하기", p.onResume]
    : p.inputCount === 0
      ? ["사용자에게 받을 정보를 Input으로 추가하세요.", "Input 추가", p.onAdd]
      : p.mode === "edit"
        ? ["선택지 설정이 끝났어요. 입력 화면에서 직접 입력해 보세요.", "미리보기", p.onPreview]
        : ["입력할 폼을 확인했으면 발행 전 검토를 진행하세요.", "발행 전 검토", p.onReview];
  return (
    <div
      role="status"
      aria-label="다음 할 일"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        flexWrap: "wrap",
        padding: "10px 14px",
        borderRadius: 7,
        background: C.primarySoft,
        fontSize: 12,
      }}
    >
      <div style={{ flexGrow: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600 }}>첫 폼 발행 · 다음 할 일</div>
        <div>{text}</div>
      </div>
      <Button onClick={go}>{button}</Button>
    </div>
  );
}
