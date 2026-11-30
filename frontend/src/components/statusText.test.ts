import { describe, expect, it } from "vitest";
import { statusText } from "./statusText";

describe("statusText", () => {
  it("names each Registration Status as the screens do", () => {
    expect(["IN_PROGRESS", "INCOMPLETE", "DONE", "DEACTIVATED"].map(statusText)).toEqual([
      "Registered",
      "Needs input",
      "Support ended",
      "Deactivated",
    ]);
  });

  it("leaves an unknown value as it is", () => {
    expect(statusText("SOMETHING")).toBe("SOMETHING");
  });
});
