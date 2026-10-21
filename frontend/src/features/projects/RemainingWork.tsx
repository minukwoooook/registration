import { DownOutlined, RightOutlined } from "@ant-design/icons";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { C, STATE, needButton } from "../../app/theme";
import type { NeedAdd, NeedInput } from "./hubRows";

// A section with more rows than this starts folded; the counts stay in the summary line.
const FOLD_OVER = 8;

const stat = (label: string, n: number, hot: boolean) => (
  <span key={label} style={{ display: "inline-flex", alignItems: "baseline", gap: 10 }}>
    <span style={{ fontSize: 12, color: hot ? STATE.need.fg : C.muted }}>{label}</span>
    <b style={{ fontSize: 29, fontWeight: 600, color: hot ? STATE.need.fg : C.text }}>{n}</b>
  </span>
);

function Section({
  title,
  hint,
  count,
  children,
}: {
  title: string;
  hint: string;
  count: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(count <= FOLD_OVER);
  return (
    <div style={{ marginTop: 14 }}>
      <button
        type="button"
        className="reg-fold"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        style={{ fontSize: 13, color: C.text, marginBottom: 6 }}
      >
        <span aria-hidden style={{ fontSize: 10, color: C.muted }}>
          {open ? <DownOutlined /> : <RightOutlined />}
        </span>
        <span>
          <b>
            {title} {count}
          </b>
          {" · "}
          {hint}
        </span>
      </button>
      {open && children}
    </div>
  );
}

const tag = {
  padding: "0 6px",
  borderRadius: 4,
  background: C.chipBg,
  fontSize: 11,
  fontWeight: 600,
} as const;

// S3 남은 일 패널 (screens.md): what is left on this Project, listed as a status. It does not
// say what to do first and never declares the work finished: other PMs register their own Systems.
export function RemainingWork({
  needInput,
  needAdd,
  addPath,
}: {
  needInput: NeedInput[];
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
        {stat("입력 필요", needInput.length, needInput.length > 0)}
        {needAdd.length > 0 && stat("추가 필요", needAdd.length, true)}
      </div>
      {needInput.length > 0 ? (
        <Section
          title="입력 필요"
          count={needInput.length}
          hint="필수 항목이 비어 있습니다. 눌러서 입력하세요"
        >
          {needInput.map((i) => {
            const where = i.revisionName ? ` ${i.revisionName}` : "";
            return (
              <div key={i.registrationId} className="reg-work-row">
                <b style={{ fontSize: 13 }}>{i.name}</b>
                {i.revisionName && <span style={tag}>{i.revisionName}</span>}
                <span style={{ fontSize: 12, color: C.muted }}>필수 {i.missingCount}개 남음</span>
                <span style={{ flexGrow: 1 }} />
                <Link
                  to={`/registrations/${i.registrationId}`}
                  aria-label={`${i.name}${where} 입력하기`}
                  className="reg-need-btn"
                  style={needButton}
                >
                  입력하기 ›
                </Link>
              </div>
            );
          })}
        </Section>
      ) : (
        <div style={{ marginTop: 10, fontSize: 13, color: C.muted }}>
          입력이 필요한 System이 없습니다
        </div>
      )}
      {needAdd.length > 0 && (
        <Section
          title="추가 필요"
          count={needAdd.length}
          hint="등록 기한이 다가왔거나, 선행 시스템이 없습니다"
        >
          {needAdd.map((a) => {
            const overdue = a.daysLeft != null && a.daysLeft < 0;
            const due = a.daysLeft == null ? "predecessor" : overdue ? "overdue" : "soon";
            const revision = a.revisionId != null ? `revision=${a.revisionId}&` : "";
            return (
              <div key={`${a.systemId}-${a.revisionId ?? "P"}`} className="reg-work-row">
                <b style={{ fontSize: 13 }}>{a.name}</b>
                <span style={tag}>{a.target}</span>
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
                  aria-label={`${a.name} ${a.target} 추가하기`}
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
              </div>
            );
          })}
        </Section>
      )}
    </section>
  );
}
