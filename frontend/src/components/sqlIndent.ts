import type { KeyboardEvent } from "react";

const STEP = "  ";

/** Tab in a SQL box: two spaces at the caret, or in front of every selected line. */
export function indent(text: string, start: number, end: number) {
  if (start === end) {
    const caret = start + STEP.length;
    return { text: text.slice(0, start) + STEP + text.slice(end), start: caret, end: caret };
  }
  const first = start === 0 ? 0 : text.lastIndexOf("\n", start - 1) + 1;
  const last = text[end - 1] === "\n" ? end - 1 : end;
  const lines = text.slice(first, last).split("\n");
  return {
    text: text.slice(0, first) + lines.map((l) => STEP + l).join("\n") + text.slice(last),
    start: start + STEP.length,
    end: end + STEP.length * lines.length,
  };
}

/** Key handler of a SQL box. Shift+Tab still moves the focus: it is the keyboard's way out. */
export const indentOnTab =
  (onChange: (text: string) => void) => (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const box = e.currentTarget;
    const modified = e.shiftKey || e.ctrlKey || e.altKey || e.metaKey;
    if (e.key !== "Tab" || modified || box.readOnly || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const next = indent(box.value, box.selectionStart, box.selectionEnd);
    onChange(next.text);
    // React puts the new value in on render, which moves the caret to the end.
    requestAnimationFrame(() => box.setSelectionRange(next.start, next.end));
  };
