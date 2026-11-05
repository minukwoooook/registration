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
      "예제에서 바꿀 곳: <YOUR_STATUS_TABLE>",
    ]);
  });

  it("explains the Sync Query reasons (P9zo)", () => {
    expect(
      rejectionMessages([
        { reason: "NOT_DML", detail: null },
        { reason: "MULTI_TABLE_INSERT", detail: null },
        { reason: "TARGET_NOT_TABLE", detail: "SYNC_REG_V → REG_SYNC_T.SYNC_REG_V" },
        { reason: "TARGET_UNRESOLVED", detail: "NOPE" },
        { reason: "WRITE_TARGET_FORBIDDEN", detail: "R_PROJECT → REG.R_PROJECT" },
        { reason: "SYNC_UNIT_MISMATCH", detail: "item_name" },
      ]),
    ).toEqual([
      "INSERT INTO · UPDATE · MERGE INTO · DELETE FROM 중 하나여야 합니다",
      "INSERT ALL · INSERT FIRST는 쓸 수 없습니다",
      "쓰기 대상은 테이블만 가능합니다: SYNC_REG_V → REG_SYNC_T.SYNC_REG_V",
      "쓰기 대상을 찾을 수 없습니다: NOPE",
      "앱 스키마나 R_ 테이블에는 쓸 수 없습니다: R_PROJECT → REG.R_PROJECT",
      "이 실행 단위에서 쓸 수 없는 바인드: :item_name",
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
