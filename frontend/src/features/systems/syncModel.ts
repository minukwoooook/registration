// S8 Sync: pure rules for showing and starting Sync Query statements (spec → Sync Query,
// ui/screens.md → S8 Sync).
import { ApiError } from "../../api/client";
import { rejectionMessages } from "../../api/queryRejection";
import type { Scope } from "../../api/types";

/** An Item Section a statement may run per Item of. */
export type ItemSection = { sectionKey: string; name: string; inputKeys: string[] };
export type Statement = { sqlText: string; sectionKey: string | null };

const LEADING = /^(?:\s+|--[^\n]*\n?|\/\*[\s\S]*?\*\/)*/;

/** The DML a statement starts with, for its folded card; null while it is not one yet. */
export function statementKind(sql: string): "INSERT" | "UPDATE" | "MERGE" | "DELETE" | null {
  const word = sql
    .replace(LEADING, "")
    .match(/^[A-Za-z]+/)?.[0]
    .toUpperCase();
  return word === "INSERT" || word === "UPDATE" || word === "MERGE" || word === "DELETE"
    ? word
    : null;
}

export function unitLabel(sectionKey: string | null, sections: ItemSection[]): string {
  if (sectionKey == null) return "Registration당 1번";
  return `Item마다: ${sections.find((s) => s.sectionKey === sectionKey)?.name ?? sectionKey}`;
}

/** 전체 교체 예시: delete the Registration's rows, then insert its current Items. */
export function replaceExample(scope: Scope, section: ItemSection): [Statement, Statement] {
  const pr = scope === "PR";
  const value = section.inputKeys[0];
  const cols = [
    "<PROJECT_COLUMN>",
    ...(pr ? ["<REVISION_COLUMN>"] : []),
    "<ITEM_COLUMN>",
    ...(value ? [`<${value.toUpperCase()}_COLUMN>`] : []),
  ];
  const binds = [
    ":project_code",
    ...(pr ? [":revision"] : []),
    ":item_name",
    ...(value ? [`:in_${value}`] : []),
  ];
  return [
    {
      sqlText:
        "DELETE FROM <TARGET_TABLE>\nWHERE <PROJECT_COLUMN> = :project_code" +
        (pr ? " AND <REVISION_COLUMN> = :revision" : ""),
      sectionKey: null,
    },
    {
      sqlText: `INSERT INTO <TARGET_TABLE> (${cols.join(", ")})\nVALUES (${binds.join(", ")})`,
      sectionKey: section.sectionKey,
    },
  ];
}

type Problem = { seq: number; inputKey: string | null; sectionKey: string | null };

/** 문제 상태: what each statement refers to that the latest published version lacks. */
export function problemLines(problems: Problem[], sections: ItemSection[]): string[] {
  return problems.map(
    (p) =>
      `문장 ${p.seq} ` + (p.inputKey ? `:in_${p.inputKey}` : unitLabel(p.sectionKey, sections)),
  );
}

/** Why saving or testing was refused, by statement (422 fields carry `seq`). */
export function statementErrors(error: unknown): {
  bySeq: Record<number, string[]>;
  other: string[];
} {
  const bySeq: Record<number, string[]> = {};
  if (!error) return { bySeq, other: [] };
  if (!(error instanceof ApiError) || error.code !== "QUERY_REJECTED")
    return { bySeq, other: [(error as Error).message] };
  const other: string[] = [];
  for (const f of error.fields) {
    // The Sync limit is the whole list's 30 seconds, not a single query's 5.
    const text =
      f.reason === "TIMEOUT"
        ? "문장 전체가 30초 안에 끝나지 않았습니다"
        : rejectionMessages([f])[0];
    if (f.seq == null) other.push(text);
    else (bySeq[f.seq] ??= []).push(text);
  }
  return { bySeq, other };
}
