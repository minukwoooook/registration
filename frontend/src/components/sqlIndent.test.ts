import { describe, expect, it } from "vitest";
import { indent } from "./sqlIndent";

describe("indent", () => {
  it("puts two spaces at the caret", () => {
    expect(indent("SELECT 1", 6, 6)).toEqual({ text: "SELECT   1", start: 8, end: 8 });
  });

  it("indents the line of a selection inside one line and deletes nothing", () => {
    expect(indent("A\nSELECT 1", 2, 8)).toEqual({ text: "A\n  SELECT 1", start: 4, end: 10 });
  });

  it("indents every selected line", () => {
    expect(indent("A\nB\nC", 0, 3)).toEqual({ text: "  A\n  B\nC", start: 2, end: 7 });
  });

  it("leaves out the line after a selection that ends at a line break", () => {
    expect(indent("A\nB", 0, 2)).toEqual({ text: "  A\nB", start: 2, end: 4 });
  });

  it("starts at the first line when the text begins with a line break", () => {
    expect(indent("\nA", 0, 2)).toEqual({ text: "  \n  A", start: 2, end: 6 });
  });
});
