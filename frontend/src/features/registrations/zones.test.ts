import { describe, expect, it } from "vitest";
import { zonesOf, type Zone } from "./zones";

type I = { inputKey: string; inputGroup?: string | null };
const inp = (inputKey: string, inputGroup: string | null = null): I => ({ inputKey, inputGroup });
const common = (...inputs: I[]) => ({
  sectionKey: "common",
  name: "Common",
  subcatType: null,
  inputs,
});
const item = (sectionKey: string, ...inputs: I[]) => ({
  sectionKey,
  name: sectionKey.toUpperCase(),
  subcatType: "BLOCK",
  inputs,
});

const shape = (zones: Zone<unknown, I>[] | null) =>
  zones?.map((z) => [z.kind, z.name, z.inputs.map((i) => i.inputKey)]);

describe("zonesOf", () => {
  it("has no zones when there is only the common Section without Input Groups", () => {
    expect(zonesOf([common(inp("a"), inp("b"))], { keepEmpty: true })).toBeNull();
    expect(zonesOf([common(inp("a"))], { keepEmpty: false })).toBeNull();
  });

  it("puts Common first, then the Input Groups in definition order", () => {
    const sections = [common(inp("a"), inp("b", "Regression"), inp("c", "Env"), inp("d", "Env"))];
    expect(shape(zonesOf(sections, { keepEmpty: false }))).toEqual([
      ["common", "Common", ["a"]],
      ["group", "Regression", ["b"]],
      ["group", "Env", ["c", "d"]],
    ]);
  });

  it("puts the Item zones after the Input Groups", () => {
    const sections = [common(inp("a", "Env")), item("blk", inp("x"))];
    expect(shape(zonesOf(sections, { keepEmpty: true }))).toEqual([
      ["common", "Common", []],
      ["group", "Env", ["a"]],
      ["item", "BLK", ["x"]],
    ]);
  });

  it("has zones with Item Sections alone", () => {
    expect(shape(zonesOf([common(inp("a")), item("blk", inp("x"))], { keepEmpty: false }))).toEqual(
      [
        ["common", "Common", ["a"]],
        ["item", "BLK", ["x"]],
      ],
    );
  });

  it("keeps empty zones for the tree and hides them for the PM screen", () => {
    const sections = [common(inp("a", "Env")), item("blk")];
    const groupOrder = ["Regression", "Env"]; // the editor's order, empty Input Groups included
    expect(shape(zonesOf(sections, { keepEmpty: true, groupOrder }))).toEqual([
      ["common", "Common", []],
      ["group", "Regression", []],
      ["group", "Env", ["a"]],
      ["item", "BLK", []],
    ]);
    expect(shape(zonesOf(sections, { keepEmpty: false }))).toEqual([["group", "Env", ["a"]]]);
  });

  it("has no zones on the PM screen when only Common has Inputs", () => {
    expect(zonesOf([common(inp("a")), item("blk")], { keepEmpty: false })).toBeNull();
  });

  it("names the Common zone Common even if an old version renamed the common Section", () => {
    const old = { ...common(inp("a"), inp("b", "Env")), name: "공통 정보" };
    expect(zonesOf([old], { keepEmpty: false })?.[0].name).toBe("Common");
  });

  it("keeps the section each zone comes from", () => {
    const blk = item("blk", inp("x"));
    const zones = zonesOf([common(inp("a", "Env")), blk], { keepEmpty: false })!;
    expect(zones.map((z) => z.section.sectionKey)).toEqual(["common", "blk"]);
    expect(zones[1].section).toBe(blk);
  });
});
