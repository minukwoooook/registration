import { describe, expect, it } from "vitest";
import { inOptionOrder } from "./optionOrder";

const options = [{ value: "A" }, { value: "B" }, { value: "C" }];

describe("inOptionOrder", () => {
  it("puts values in the option order", () => {
    expect(inOptionOrder(["C", "A"], options)).toEqual(["A", "C"]);
  });

  it("keeps values not in the options at the end in their order", () => {
    expect(inOptionOrder(["Y", "B", "X"], options)).toEqual(["B", "Y", "X"]);
  });
});
