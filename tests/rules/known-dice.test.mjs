import { describe, expect, it, vi } from "vitest";
import { asUsed, draw, rollsFor, useOf, withRolls } from "../../src/rules/known-dice.mjs";

const use = (card, item = "slash", unit = "hero") => ({ unit, item, card });
const fresh = (...of) => ({ ...use(...of), isNew: true });
const rolls = (faces, used = faces.length) => ({ hit: { faces, used } });

describe("draw", () => {
  const known = rolls([1, 2, 3], 0);

  it("gives the known dice first, and rolls no more than are missing", () => {
    const roll = vi.fn((count) => Array(count).fill(6));
    expect(draw(known, "hit", 2, roll)).toEqual({ faces: [1, 2], rolls: rolls([1, 2, 3], 2) });
    expect(roll).not.toHaveBeenCalled();
    expect(draw(known, "hit", 5, roll)).toEqual({ faces: [1, 2, 3, 6, 6], rolls: rolls([1, 2, 3, 6, 6]) });
    expect(roll).toHaveBeenCalledExactlyOnceWith(2);
    expect(known).toEqual(rolls([1, 2, 3], 0));
  });

  it("goes on where the last ones for the same purpose ended, and keeps the purposes apart", () => {
    const roll = (count) => Array(count).fill(4);
    const first = draw(known, "hit", 1, roll).rolls;
    expect(draw(first, "hit", 1, roll).faces).toEqual([2]);
    expect(draw(first, "other", 1, roll)).toEqual({ faces: [4], rolls: { ...first, other: { faces: [4], used: 1 } } });
  });

  it("of no dice changes nothing", () => {
    const { faces, rolls: after } = draw(known, "other", 0, () => []);
    expect([faces, after]).toEqual([[], known]);
    expect(after).toBe(known);
  });
});

describe("the dice of a round", () => {
  const add = (dice, one, of) => ({ ...dice, ...withRolls(dice, one, of) });
  const three = () => add(add(add({}, fresh("a"), rolls([1])), fresh("b"), rolls([2])), fresh("c", "bite"), rolls([3]));
  const usesOf = (dice) => Object.fromEntries(Object.entries(dice).map(([key, one]) => [key, useOf(one)]));

  it("have one entry for each use, and go to the same uses again once these are undone", () => {
    const dice = add(three(), use("a"), rolls([1, 4]));
    expect(Object.values(dice).map(({ card }) => card)).toEqual(["a", "b", "c"]);
    // Nothing waits before that.
    expect(rollsFor(dice, fresh("d"))).toEqual({});

    const back = asUsed(dice, (key) => usesOf({ c: dice.c })[key]);
    expect(back).toEqual({
      a: { ...use(""), rolls: rolls([1, 4], 0) },
      b: { ...use(""), rolls: rolls([2], 0) },
      c: dice.c,
    });
    expect(rollsFor(back, fresh("d"))).toEqual(rolls([1, 4], 0));
    expect(rollsFor(back, fresh("d", "slash", "mate"))).toEqual({});
    const claimed = withRolls(back, fresh("d"), rolls([1, 4], 1));
    expect(claimed).toEqual({ a: { ...use("d"), rolls: rolls([1, 4], 1) } });
    expect(rollsFor({ ...back, ...claimed }, fresh("e"))).toEqual(rolls([2], 0));
    // And forward again: each card has its own once more.
    expect(asUsed(back, (key) => usesOf(dice)[key])).toEqual(dice);
  });

  it("that wait are not for what follows on another card of the same kind", () => {
    const back = asUsed(three(), () => null);
    expect(rollsFor(back, use("old"))).toEqual({});
    expect(withRolls(back, { ...use("old"), isNew: false }, rolls([5]))).toEqual({
      old: { ...use("old"), rolls: rolls([5]) },
    });
  });

  it("that were only drawn since for a card that stays come again for it", () => {
    const now = { a: { ...use("a"), rolls: { ...rolls([1, 2, 3, 4], 4), again: { faces: [6], used: 1 } } } };
    expect(asUsed(now, () => ({ card: "a", used: { hit: 1 } }))).toEqual({
      a: { ...use("a"), rolls: { ...rolls([1, 2, 3, 4], 1), again: { faces: [6], used: 0 } } },
    });
  });
});
