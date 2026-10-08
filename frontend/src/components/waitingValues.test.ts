import { describe, expect, it } from "vitest";
import { waitingValues } from "./waitingValues";

describe("waitingValues", () => {
  it("counts the required Link cells a registered predecessor leaves empty", () => {
    const reuse = { mode: "LINK" as const, systemCode: "T", systemName: "TraceX", inputKey: "o" };
    const input = (inputKey: string, required: boolean) => ({
      inputKey,
      type: "TEXT" as const,
      label: inputKey,
      required,
      attrs: [],
      options: [],
      dependsOn: [],
      reuse,
    });
    const issue = (
      inputKey: string,
      item: string | null,
      predecessorRegistrationId: number | null,
    ) =>
      ({
        inputKey,
        item,
        detail: "PRED_EMPTY",
        predecessorSystemId: 1,
        predecessorRegistrationId,
      }) as const;
    const sections = [
      {
        sectionKey: "common",
        name: "공통",
        subcatType: null,
        minItems: 0,
        inputs: [input("a", true), input("b", false)],
      },
      {
        sectionKey: "blk",
        name: "Block",
        subcatType: "UD",
        minItems: 0,
        inputs: [input("c", true)],
      },
    ];
    expect(
      waitingValues(sections, [issue("a", null, 20), issue("b", null, 20), issue("c", "CPU", 20)]),
    ).toEqual({ 1: 2 }); // b is optional: not counted, like the missing count
    expect(waitingValues(sections, [issue("a", null, null)])).toEqual({}); // 미등록 says it all
  });
});
