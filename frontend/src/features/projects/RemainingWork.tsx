import { Link } from "react-router";
import { C, STATE, needButton } from "../../app/theme";
import type { NeedAdd } from "./hubRows";

const stat = (label: string, n: number, hot: boolean) => (
  <span key={label} style={{ display: "inline-flex", alignItems: "baseline", gap: 10 }}>
    <span style={{ fontSize: 12, color: hot ? STATE.need.fg : C.muted }}>{label}</span>
    <b style={{ fontSize: 29, fontWeight: 600, color: hot ? STATE.need.fg : C.text }}>{n}</b>
  </span>
);

// one frame for both sections: a fixed-width label, then a grey explanation (P9zb)
const head = (label: string, text: string) => (
  <div style={{ display: "flex", gap: 12, fontSize: 13 }}>
    <b style={{ flex: "0 0 72px", fontWeight: 600, color: C.text }}>{label}</b>
    <span style={{ color: C.muted }}>{text}</span>
  </div>
);

const tag = {
  padding: "0 6px",
  borderRadius: 4,
  background: C.chipBg,
  fontSize: 11,
  fontWeight: 600,
} as const;

// S3 남은 일 패널 (screens.md): what is left on this Project, listed as a status. It does not
// say what to do first and never declares the work finished: other PMs register their own Systems.
// 입력 필요 is one line pointing at the tables' buttons; 추가 필요 is always open (P9x). The counts
// live only in the top row; the sections below share one label frame, 추가 필요 lines under a rule.
export function RemainingWork({
  needInputCount,
  needAdd,
  addPath,
}: {
  needInputCount: number;
  needAdd: NeedAdd[];
  addPath: string;
}) {
  return (
    <section
      aria-label="남은 일"
      style={{
        background: "#fff",
        border: `1px solid ${C.line}`,
        borderRadius: 10,
        padding: "18px 22px 14px",
      }}
    >
      <div role="group" aria-label="남은 일 집계" style={{ display: "flex", gap: 40 }}>
        {stat("입력 필요", needInputCount, needInputCount > 0)}
        {needAdd.length > 0 && stat("추가 필요", needAdd.length, true)}
      </div>
      <div role="group" aria-label="입력 필요" style={{ marginTop: 14 }}>
        {head(
          "입력 필요",
          needInputCount > 0
            ? "아래 표의 [입력하기] 버튼에서 입력하세요"
            : "입력이 필요한 System이 없습니다",
        )}
      </div>
      {needAdd.length > 0 && (
        <div
          role="group"
          aria-label="추가 필요"
          style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.line}` }}
        >
          {head("추가 필요", "등록 기한이 다가왔거나, 선행 시스템이 없습니다")}
          <ul
            style={{
              listStyle: "none",
              margin: "8px 0 0 4px",
              padding: "0 0 0 14px",
              borderLeft: `2px solid ${C.line}`,
            }}
          >
            {needAdd.map((a) => {
              const overdue = a.daysLeft != null && a.daysLeft < 0;
              const due = a.daysLeft == null ? "predecessor" : overdue ? "overdue" : "soon";
              const revision = a.revisionId != null ? `revision=${a.revisionId}&` : "";
              return (
                <li key={`${a.systemId}-${a.revisionId ?? "P"}`} className="reg-work-row">
                  <b style={{ fontSize: 13 }}>{a.name}</b>
                  {a.target && <span style={tag}>{a.target}</span>}
                  <span
                    data-due={due}
                    style={{
                      fontSize: 12,
                      fontWeight: due === "predecessor" ? 400 : 600,
                      color: overdue ? STATE.error.fg : STATE.need.fg,
                    }}
                  >
                    {a.reason}
                  </span>
                  <span style={{ flexGrow: 1 }} />
                  <Link
                    to={`${addPath}?${revision}system=${a.systemId}`}
                    aria-label={a.target ? `${a.name} ${a.target} 추가하기` : `${a.name} 추가하기`}
                    className="reg-need-btn"
                    style={{
                      ...needButton,
                      background: "#fff",
                      color: STATE.need.fg,
                      border: `1px solid ${STATE.need.fg}`,
                    }}
                  >
                    추가하기 ›
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
