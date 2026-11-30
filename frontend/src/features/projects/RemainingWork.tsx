import { useState } from "react";
import { Link } from "react-router";
import { C, STATE } from "../../app/theme";
import { HubAction } from "./HubAction";
import type { NeedAdd, NeedInput } from "./hubRows";

/** Lines shown before [모두 보기] (spec.md → 남은 일 패널). */
const FOLD_AT = 3;

const stat = (label: string, n: number, hot: boolean) => (
  <span key={label} style={{ display: "inline-flex", alignItems: "baseline", gap: 10 }}>
    <span style={{ fontSize: 12, color: hot ? STATE.need.fg : C.muted }}>{label}</span>
    <b style={{ fontSize: 24, fontWeight: 600, color: hot ? STATE.need.fg : C.muted }}>{n}</b>
  </span>
);

const tag = {
  padding: "0 6px",
  borderRadius: 4,
  background: C.chipBg,
  fontSize: 11,
  fontWeight: 600,
} as const;

type Line =
  | { kind: "input"; item: NeedInput }
  | { kind: "add"; item: NeedAdd; due: "overdue" | "soon" | "predecessor" };

const dueOf = (a: NeedAdd): "overdue" | "soon" | "predecessor" =>
  a.daysLeft == null ? "predecessor" : a.daysLeft < 0 ? "overdue" : "soon";
const keyOf = (l: Line) => `work:${l.kind}:${l.item.systemId}:${l.item.revisionId ?? "P"}`;

// S3 남은 일 패널 (screens.md): what is left on this Project, listed as a status. It does not
// say what to do first and never declares the work finished: other PMs register their own Systems.
// One list, 입력 필요 lines first; past three lines the rest folds, and the fold button names the
// overdue lines it hides so they are not missed (ADR-0039).
export function RemainingWork({
  needInput,
  needAdd,
  addPath,
}: {
  needInput: NeedInput[];
  needAdd: NeedAdd[];
  addPath: string;
}) {
  const [open, setOpen] = useState(false);
  const all: Line[] = [
    ...needInput.map((item) => ({ kind: "input" as const, item })),
    ...needAdd.map((item) => ({ kind: "add" as const, item, due: dueOf(item) })),
  ];
  const shown = open ? all : all.slice(0, FOLD_AT);
  const hiddenOverdue = all
    .slice(FOLD_AT)
    .filter((l) => l.kind === "add" && l.due === "overdue").length;

  return (
    <section
      aria-label="To-do"
      style={{
        background: "#fff",
        border: `1px solid ${C.line}`,
        borderRadius: 10,
        padding: "18px 22px 14px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 10,
        }}
      >
        <h2 id="hub-work-title" tabIndex={-1} style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
          To-do
        </h2>
        <div role="group" aria-label="To-do counts" style={{ display: "flex", gap: 24 }}>
          {stat("Needs input", needInput.length, needInput.length > 0)}
          {needAdd.length > 0 && stat("Needs adding", needAdd.length, true)}
        </div>
      </div>
      {all.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: C.muted }}>Nothing to enter or add right now</p>
      ) : (
        <>
          <ul
            id="hub-work-items"
            style={{
              listStyle: "none",
              margin: 0,
              padding: 0,
              borderBottom: `1px solid ${C.lineSoft}`,
            }}
          >
            {shown.map((l) => {
              const { name, target } = l.item;
              return (
                <li key={keyOf(l)} className="reg-work-row">
                  <b style={{ fontSize: 13 }}>{name}</b>
                  {target && <span style={tag}>{target}</span>}
                  {l.kind === "input" ? (
                    <span style={{ fontSize: 12, color: STATE.need.fg }}>{l.item.reason}</span>
                  ) : (
                    <span
                      data-due={l.due}
                      style={{
                        fontSize: 12,
                        fontWeight: l.due === "predecessor" ? 400 : 600,
                        color: l.due === "overdue" ? STATE.error.fg : STATE.need.fg,
                      }}
                    >
                      {l.item.reason}
                    </span>
                  )}
                  <span style={{ flexGrow: 1 }} />
                  {l.kind === "input" ? (
                    <HubAction
                      kind="edit"
                      to={`/registrations/${l.item.registrationId}`}
                      label={target ? `Edit ${name} ${target}` : `Edit ${name}`}
                      focusKey={keyOf(l)}
                    />
                  ) : (
                    <Link
                      to={`${addPath}?${l.item.revisionId != null ? `revision=${l.item.revisionId}&` : ""}system=${l.item.systemId}`}
                      aria-label={target ? `Add ${name} ${target}` : `Add ${name}`}
                      data-hub-focus={keyOf(l)}
                      className="reg-need-btn"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        height: 28,
                        padding: "0 10px",
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                        background: "#fff",
                        color: STATE.need.fg,
                        border: `1px solid ${STATE.need.fg}`,
                      }}
                    >
                      Add
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              marginTop: 8,
              fontSize: 12,
              color: C.muted,
            }}
          >
            <span>
              Showing {shown.length} of {all.length}
            </span>
            {all.length > FOLD_AT && (
              <button
                type="button"
                aria-controls="hub-work-items"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                style={{
                  border: 0,
                  background: "none",
                  padding: "3px 6px",
                  color: C.textSub,
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                {open
                  ? "Show less"
                  : `Show all (${all.length}${hiddenOverdue ? ` · ${hiddenOverdue} overdue` : ""})`}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
