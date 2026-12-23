import { describe, expect, it, vi } from "vitest";
import { afterUndoing, draw, drawnBetween, rollsFor, withRolls } from "../../src/rules/known-dice.mjs";

const use = (card, item = "slash", unit = "hero") => ({ unit, item, card });
const again = (...of) => ({ ...use(...of), isOfRound: true });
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

  it("is told between two states, by purpose", () => {
    const after = { hit: { faces: [1, 2, 3], used: 2 }, other: { faces: [5], used: 1 }, not: { faces: [1], used: 0 } };
    expect(drawnBetween(rolls([1, 2, 3], 1), after)).toEqual({ hit: 1, other: 1 });
  });
});

describe("the dice of a round", () => {
  const three = () => {
    let dice = withRolls({}, again("a"), rolls([1]));
    dice = { ...dice, ...withRolls(dice, again("b"), rolls([2])) };
    dice = { ...dice, ...withRolls(dice, again("c", "bite"), rolls([3])) };
    return { ...dice, ...withRolls(dice, use("a"), rolls([1, 4])) };
  };

  it("have one entry for each use, in order, and go to the same uses again once these are undone", () => {
    const dice = three();
    expect(Object.values(dice).map(({ card }) => card)).toEqual(["a", "b", "c"]);
    // Nothing waits before that.
    expect(rollsFor(dice, again("d"))).toEqual({});

    const changed = afterUndoing(dice, ["a", "b"]);
    expect(changed).toEqual({ 1: { ...use(""), rolls: rolls([1, 4], 0) }, 2: { ...use(""), rolls: rolls([2], 0) } });
    const back = { ...dice, ...changed };
    expect(rollsFor(back, again("d"))).toEqual(rolls([1, 4], 0));
    expect(rollsFor(back, again("d", "slash", "mate"))).toEqual({});
    const claimed = withRolls(back, again("d"), rolls([1, 4], 1));
    expect(claimed).toEqual({ 1: { ...use("d"), rolls: rolls([1, 4], 1) } });
    expect(rollsFor({ ...back, ...claimed }, again("e"))).toEqual(rolls([2], 0));
    // Undone a second time, only that one waits anew.
    expect(afterUndoing({ ...back, ...claimed }, ["d", ""])).toEqual({ 1: back[1] });
  });

  it("that wait are not for what follows on another card of the same kind", () => {
    const back = { ...three(), ...afterUndoing(three(), ["a"]) };
    expect(rollsFor(back, use("old"))).toEqual({});
    expect(withRolls(back, use("old"), rolls([5]))).toEqual({ 4: { ...use("old"), rolls: rolls([5]) } });
  });

  it("that were only drawn for a card that stays come again for it", () => {
    const dice = withRolls({}, again("a"), { ...rolls([1, 2, 3, 4], 4), again: { faces: [6], used: 1 } });
    const later = [
      { card: "a", drawn: { hit: 1, again: 1 } },
      { card: "a", drawn: { hit: 2 } },
      { card: "b", drawn: { hit: 9 } },
    ];
    expect(afterUndoing(dice, [], later)).toEqual({
      1: { ...use("a"), rolls: { ...rolls([1, 2, 3, 4], 1), again: { faces: [6], used: 0 } } },
    });
    expect(afterUndoing(dice, ["a"], later)[1]).toMatchObject({ card: "", rolls: { hit: { used: 0 } } });
  });
});
