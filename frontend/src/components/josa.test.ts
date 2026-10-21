import { describe, expect, it } from "vitest";
import { josa } from "./josa";

describe("josa", () => {
  it.each([
    ["POM", "POM이"], // 엠
    ["Portal", "Portal이"], // ㄹ
    ["Jira", "Jira가"],
    ["DVFS", "DVFS가"], // 에스
    ["TraceX", "TraceX가"], // 엑스
    ["Perf", "Perf가"],
    ["Wiki", "Wiki가"],
    ["Running", "Running이"], // ㅇ
    ["EVT1", "EVT1이"], // 일
    ["EVT2", "EVT2가"], // 이
    ["담당자", "담당자가"],
    ["대시보드 관리", "대시보드 관리가"],
    ["포털", "포털이"],
  ])("%s → %s", (name, out) => {
    expect(josa(name, "이/가")).toBe(out);
  });

  it("picks 은/는 the same way", () => {
    expect(josa("POM", "은/는")).toBe("POM은");
    expect(josa("Jira", "은/는")).toBe("Jira는");
  });
});
