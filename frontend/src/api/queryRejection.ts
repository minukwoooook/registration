import { ApiError, type ErrorField } from "./client";

// Reasons of 422 QUERY_REJECTED (docs/api.md → 오류 응답).
const TEXT: Record<string, (detail: string | null | undefined) => string> = {
  NOT_SELECT: () => "SELECT 또는 WITH 문만 쓸 수 있습니다",
  MULTIPLE_STATEMENTS: () => "문장은 하나만 쓸 수 있습니다",
  FORBIDDEN_KEYWORD: (d) => `허용되지 않는 키워드: ${d}`,
  BIND_NOT_ALLOWED: (d) => `허용되지 않는 바인드 변수: :${d}`,
  MISSING_COLUMN: (d) => `결과 컬럼이 없습니다: ${d}`,
  TEMPLATE_PLACEHOLDER: (d) => `예제의 ${d}을 실제 테이블로 바꾸세요`,
  TIMEOUT: () => "5초 안에 끝나지 않았습니다",
  SQL_ERROR: (d) => `SQL 오류: ${d}`,
};

export function rejectionMessages(fields: ErrorField[]): string[] {
  return fields.map((f) => TEXT[f.reason]?.(f.detail) ?? `${f.reason}: ${f.detail ?? ""}`);
}

/** Readable lines for a QUERY_REJECTED error, or null for any other error. */
export function describeRejection(error: unknown): string[] | null {
  if (error instanceof ApiError && error.code === "QUERY_REJECTED") {
    return rejectionMessages(error.fields);
  }
  return null;
}
