import { describe, expect, it } from "vitest";
import { countSuccesses, formatRollNotation, parseRollNotation } from "../../src/rules/dice.mjs";

describe("parseRollNotation", () => {
  it.each([
    ["1d", { dice: 1, modifier: 0 }],
    ["6d", { dice: 6, modifier: 0 }],
    ["2d+1", { dice: 2, modifier: 1 }],
    ["3d-1", { dice: 3, modifier: -1 }],
    [" 2D + 1 ", { dice: 2, modifier: 1 }],
  ])("parses %s", (notation, expected) => {
    expect(parseRollNotation(notation)).toEqual(expected);
  });

  it.each(["", "d", "2", "2d+", "two dice", null, undefined])("rejects %s", (notation) => {
    expect(() => parseRollNotation(notation)).toThrow(/Invalid roll notation/);
  });

  it("round-trips through formatRollNotation", () => {
    for (const notation of ["1d", "2d+1", "3d-2"]) {
      const { dice, modifier } = parseRollNotation(notation);
      expect(formatRollNotation(dice, modifier)).toBe(notation);
    }
  });
});

describe("countSuccesses", () => {
  it("counts faces of 3 or more by default", () => {
    expect(countSuccesses([1, 2, 3, 4, 5, 6])).toBe(4);
    expect(countSuccesses([1, 2, 2])).toBe(0);
    expect(countSuccesses([])).toBe(0);
  });

  it("honours a custom threshold", () => {
    expect(countSuccesses([3, 4, 5, 6], 5)).toBe(2);
  });
});
