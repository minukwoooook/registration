import { describe, expect, it } from "vitest";
import { statusText } from "./statusText";

describe("statusText", () => {
  it("names each Registration Status as the screens do", () => {
    expect(["IN_PROGRESS", "INCOMPLETE", "DONE", "DEACTIVATED"].map(statusText)).toEqual([
      "입력 완료",
      "입력 필요",
      "지원 종료",
      "비활성",
    ]);
  });

  it("leaves an unknown value as it is", () => {
    expect(statusText("SOMETHING")).toBe("SOMETHING");
  });
});
