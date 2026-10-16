import { describe, expect, it } from "vitest";
import { fillBinds, usedBinds } from "./bindPreview";

describe("usedBinds (S8 바인드 표: 쿼리에서 쓰는 바인드)", () => {
  it("names the binds in the SQL, lower-cased, outside literals and comments", () => {
    const sql = "SELECT :PROJECT_CODE, ':in_a' -- :in_b\n/* :in_c */ FROM T WHERE x = :in_d";
    expect([...usedBinds(sql)].sort()).toEqual(["in_d", "project_code"]);
  });
});

describe("fillBinds (S8 실행될 쿼리, 보기용)", () => {
  it("puts quoted values in place of the binds and NULL for empty ones", () => {
    const sql = "SELECT * FROM T WHERE project = :project_code AND evt = :revision AND a = :in_a";
    expect(fillBinds(sql, { project_code: "ABC", revision: "EVT1", in_a: null })).toBe(
      "SELECT * FROM T WHERE project = 'ABC' AND evt = 'EVT1' AND a = NULL",
    );
  });

  it("doubles a quote inside a value", () => {
    expect(fillBinds("SELECT :in_a FROM DUAL", { in_a: "it's" })).toBe("SELECT 'it''s' FROM DUAL");
  });

  it("matches bind names case-insensitively and keeps unknown binds", () => {
    expect(fillBinds("SELECT :PROJECT_CODE, :in_nope FROM DUAL", { project_code: "A" })).toBe(
      "SELECT 'A', :in_nope FROM DUAL",
    );
  });

  it("leaves string literals and comments alone", () => {
    const sql =
      "SELECT ':project_code', 'it''s :revision' -- :project_code\n/* :revision */ FROM DUAL";
    expect(fillBinds(sql, { project_code: "A", revision: "B" })).toBe(sql);
  });

  it("does not take a longer name for a shorter one", () => {
    expect(fillBinds("SELECT :in_ab FROM DUAL", { in_a: "x" })).toBe("SELECT :in_ab FROM DUAL");
  });
});
