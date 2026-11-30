import { describe, expect, it } from "vitest";
import { HEAT_LABEL, shortTime } from "./heatText";

describe("heatText", () => {
  it("labels every heatmap state in priority order", () => {
    expect(Object.values(HEAT_LABEL)).toEqual([
      "Error",
      "Warning",
      "Needs input",
      "Healthy",
      "Support ended",
      "Deactivated",
    ]);
  });

  it("shortens a check time to month-day hour:minute", () => {
    expect(shortTime("2026-10-05T14:00:31")).toBe("10-05 14:00");
  });
});
