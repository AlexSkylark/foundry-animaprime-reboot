import { describe, expect, it } from "vitest";
import { afterRound, afterTurn, lastingOf, readLasts, renew } from "../../src/rules/durations.mjs";

const turns = (number, last) => ({ turns: number, ...(last && { last }) });
const rounds = (number) => ({ rounds: number });

describe("a time that passes", () => {
  it("is over with the last turn or round, and each counts its own", () => {
    expect(afterTurn(turns(2), "t1")).toEqual(turns(1, "t1"));
    expect(afterTurn(turns(1), "t1")).toBeNull();
    expect(afterRound(rounds(2))).toEqual(rounds(1));
    expect(afterRound(rounds(1))).toBeNull();
    const [byTurn, byRound] = [turns(1), rounds(1)];
    expect(afterTurn(byRound, "t1")).toBe(byRound);
    expect(afterRound(byTurn)).toBe(byTurn);
  });

  it("does not count the turn it was given in, nor one turn twice", () => {
    const given = turns(1, "t1");
    expect(afterTurn(given, "t1")).toBe(given);
    expect(afterTurn(given, "t2")).toBeNull();
    const once = afterTurn(turns(2), "t1");
    expect(afterTurn(once, "t1")).toBe(once);
  });
});

describe("a condition given again", () => {
  it.each([
    ["without end stays so", null, turns(1), null],
    ["now without end has none", turns(3), null, null],
    ["takes the longer time", turns(1), turns(3), turns(3)],
    ["keeps the longer time", rounds(3), rounds(1), rounds(3)],
    ["takes the new kind of time", turns(3), rounds(1), rounds(1)],
    // Given in the bearer's turn, which counts for the old one only.
    ["knows which one the turn counts for", turns(1), turns(1, "t1"), turns(1, "t1")],
    ["knows a turn that counts for neither from one that is over", turns(3, "old"), turns(2, "t1"), turns(2, "t1")],
    ["knows two that it does not count for", turns(2, "t1"), turns(1, "t1"), turns(2, "t1")],
  ])("%s", (_what, held, given, expected) => {
    expect(renew(held, given)).toEqual(expected);
  });

  it("is the very same when nothing changes", () => {
    const held = turns(3);
    expect(renew(held, turns(1))).toBe(held);
  });
});

describe("what is stored", () => {
  it("counts only as a whole number above 0", () => {
    for (const bad of [undefined, null, 3, "x", {}, turns(0), turns(-1), turns(1.5), turns("2"), rounds(null)])
      expect(readLasts(bad)).toBeNull();
    expect(readLasts(rounds(2))).toEqual(rounds(2));
  });

  it("has no end when one of several sources gives the condition without", () => {
    const sources = [
      { statuses: ["dazed", "hexed"], lasts: turns(1) },
      { statuses: ["hexed"] },
      { statuses: ["marked"], lasts: { turns: "?" } },
    ];
    expect(lastingOf(sources)).toEqual({ dazed: turns(1) });
  });
});
