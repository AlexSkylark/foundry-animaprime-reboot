import { describe, expect, it, vi } from "vitest";
import { afterCancel, afterTurn, draw, rollsFor, withRolls } from "../../src/rules/known-dice.mjs";

const use = (card, item = "slash", unit = "hero") => ({ unit, item, card });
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
});

describe("the list", () => {
  it("has one entry for each use, in order, and gives those of a cancelled turn to the same uses again", () => {
    let list = withRolls([], use("a"), rolls([1]));
    list = withRolls(list, use("b"), rolls([2]));
    list = withRolls(list, use("c", "bite"), rolls([3]));
    list = withRolls(list, use("a"), rolls([1, 4]));
    expect(list.map(({ card }) => card)).toEqual(["a", "b", "c"]);
    // Nothing waits as long as the turn goes on.
    expect(rollsFor(list, use("d"))).toEqual({});

    const back = afterCancel(list, ["a", "b"]);
    expect(back.map(({ card }) => card)).toEqual(["", "", "c"]);
    expect(rollsFor(back, use("d"))).toEqual(rolls([1, 4], 0));
    expect(rollsFor(back, use("d", "slash", "mate"))).toEqual({});
    const again = withRolls(back, use("d"), rolls([1, 4], 1));
    expect(again).toHaveLength(3);
    expect(rollsFor(again, use("d"))).toEqual(rolls([1, 4], 1));
    expect(rollsFor(again, use("e"))).toEqual(rolls([2], 0));
  });

  it("forgets with a turn what was used in it and what waited for its unit, and nothing else", () => {
    const list = [use("a"), use(""), use("b", "parry", "mate"), use("", "parry", "mate")];
    expect(afterTurn(list, "hero")).toEqual([list[3]]);
  });
});
