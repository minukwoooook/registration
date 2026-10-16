import { describe, expect, it } from "vitest";
import { ApiError } from "./client";
import { describeRejection, rejectionMessages } from "./queryRejection";

describe("rejectionMessages", () => {
  it("turns QUERY_REJECTED fields into readable lines", () => {
    expect(
      rejectionMessages([
        { reason: "NOT_SELECT", detail: null },
        { reason: "FORBIDDEN_KEYWORD", detail: "DELETE" },
        { reason: "BIND_NOT_ALLOWED", detail: "foo" },
        { reason: "MISSING_COLUMN", detail: "LABEL" },
        { reason: "TIMEOUT", detail: "5000 ms" },
        { reason: "SQL_ERROR", detail: "ORA-00942: table or view does not exist" },
        { reason: "MULTIPLE_STATEMENTS", detail: null },
        { reason: "TEMPLATE_PLACEHOLDER", detail: "<YOUR_STATUS_TABLE>" },
      ]),
    ).toEqual([
      "SELECT 또는 WITH 문만 쓸 수 있습니다",
      "허용되지 않는 키워드: DELETE",
      "허용되지 않는 바인드 변수: :foo",
      "결과 컬럼이 없습니다: LABEL",
      "5초 안에 끝나지 않았습니다",
      "SQL 오류: ORA-00942: table or view does not exist",
      "문장은 하나만 쓸 수 있습니다",
      "예제의 <YOUR_STATUS_TABLE>을 실제 테이블로 바꾸세요",
    ]);
  });

  it("falls back to the raw reason for unknown ones", () => {
    expect(rejectionMessages([{ reason: "NEW_RULE", detail: "x" }])).toEqual(["NEW_RULE: x"]);
  });
});

describe("describeRejection", () => {
  it("returns lines only for QUERY_REJECTED errors", () => {
    const rejected = new ApiError(422, "QUERY_REJECTED", "m", [
      { reason: "NOT_SELECT", detail: null },
    ]);
    expect(describeRejection(rejected)).toEqual(["SELECT 또는 WITH 문만 쓸 수 있습니다"]);
    expect(describeRejection(new ApiError(409, "RULE_VIOLATION", "m"))).toBeNull();
    expect(describeRejection(new Error("x"))).toBeNull();
  });
});
