import { describe, expect, it } from "vitest";
import { POOLS_AT_END, isUsedUp, poolsAtStart, withoutTurn } from "../../src/rules/index.mjs";

describe("the pools at the start of a fight", () => {
  it("fill the focus of characters and the charge of vehicles, and empty strike and threat dice", () => {
    const max = { actionDiceMax: 3, chargeDiceMax: 8 };
    const empty = { strikeDice: 0, threatDice: 0 };
    expect(poolsAtStart({ type: "character", ...max })).toEqual({ ...empty, actionDice: 3 });
    expect(poolsAtStart({ type: "vehicle", ...max })).toEqual({ ...empty, chargeDice: 8 });
    for (const type of ["adversity", "ally"]) expect(poolsAtStart({ type, ...max })).toEqual(empty);
  });
});

it("a fight ends with every pool empty; health and rerolls are none of them", () => {
  const pools = ["strikeDice", "chargeDice", "threatDice", "actionDice", "edgeDice", "guardDice", "counter"];
  expect(POOLS_AT_END).toEqual(Object.fromEntries(pools.map((pool) => [pool, 0])));
});

describe("the use limit of a card", () => {
  const use = (item, round, turn) => ({ item, round, turn });
  const uses = [use("a", 1, "x"), use("a", 1, "y"), use("a", 2, "x"), use("b", 2, "x")];
  const limit = (times, per) => ({ times, per });

  it("counts in the turn, the round or the fight, for each card by itself", () => {
    const next = use("a", 2, "x");
    expect([1, 2].map((times) => isUsedUp(limit(times, "turn"), uses, next))).toEqual([true, false]);
    expect([1, 2].map((times) => isUsedUp(limit(times, "round"), uses, next))).toEqual([true, false]);
    expect([3, 4].map((times) => isUsedUp(limit(times, "fight"), uses, next))).toEqual([true, false]);
    expect(isUsedUp(limit(1, "fight"), uses, use("c", 2, "x"))).toBe(false);
  });

  it("starts anew with the next turn and the next round", () => {
    expect(isUsedUp(limit(1, "turn"), uses, use("a", 2, "y"))).toBe(false);
    expect(isUsedUp(limit(1, "round"), uses, use("a", 2, "y"))).toBe(true);
    // The same unit's turn, a round later.
    expect(isUsedUp(limit(1, "turn"), uses, use("a", 3, "x"))).toBe(false);
    expect(isUsedUp(limit(1, "round"), uses, use("a", 3, "x"))).toBe(false);
  });

  it("is none without a number", () => {
    expect(isUsedUp(limit(null, "turn"), uses, use("a", 2, "x"))).toBe(false);
  });

  it("gives back what was used in a cancelled turn, and only that", () => {
    expect(withoutTurn(uses, { round: 2, turn: "x" })).toEqual([use("a", 1, "x"), use("a", 1, "y")]);
  });
});
