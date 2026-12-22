import { describe, expect, it } from "vitest";
import { resolveStrike, strikePool } from "../../src/rules/strike.mjs";
import { addWounds, poolsAfterStrike, poolsAfterWound } from "../../src/rules/wounds.mjs";

const UNIT = {
  threatDice: 4,
  strikeDice: 5,
  counter: 3,
  chargeDice: 6,
  actionDice: 2,
  reroll: 1,
  edgeDice: 2,
  guardDice: 7,
};
const LOST = { threatDice: 0, strikeDice: 0, counter: 0, edgeDice: 0, guardDice: 0 };

function strike(faces, defense) {
  return resolveStrike({ pool: strikePool({ abilityDice: faces.length }), faces, defense });
}

describe("a wound takes all momentum (Q37)", () => {
  it("empties threat, strike dice, counter, edge and guard dice, and leaves charge, focus and rerolls", () => {
    expect(poolsAfterWound(UNIT)).toEqual({ ...LOST, chargeDice: 6, actionDice: 2, reroll: 1 });
  });

  it("leaves a vehicle its charge", () => {
    const vehicle = { threatDice: 1, strikeDice: 2, counter: 0, chargeDice: 10, reroll: 1 };
    expect(poolsAfterWound(vehicle)).toEqual({ ...vehicle, ...LOST });
  });

  it("says what becomes of counter, edge and guard dice even for a unit that has none yet", () => {
    expect(poolsAfterWound({ threatDice: 1, strikeDice: 1 })).toEqual(LOST);
  });

  it("does not change what it is given", () => {
    const unit = Object.freeze({ ...UNIT });
    poolsAfterWound(unit);
    poolsAfterStrike(unit, { hit: true, threatGain: 0 });
    poolsAfterStrike(unit, { hit: false, threatGain: 2 });
    expect(unit).toEqual(UNIT);
  });
});

describe("the target after a strike (Q37)", () => {
  it("is wounded by a hit", () => {
    expect(poolsAfterStrike(UNIT, strike([3, 3], 1))).toEqual({ ...UNIT, ...LOST });
  });

  it("loses the same however many wounds it takes", () => {
    const outcome = resolveStrike({
      pool: strikePool({ abilityDice: 6 }),
      faces: [3, 3, 3, 3, 3, 3],
      defense: 2,
      scale: 2,
    });
    expect(outcome.wounds).toBeGreaterThan(1);
    expect(poolsAfterStrike(UNIT, outcome)).toEqual({ ...UNIT, ...LOST });
  });

  it("only gains threat when it is not hit", () => {
    expect(poolsAfterStrike(UNIT, strike([3, 3], 9))).toEqual({ ...UNIT, threatDice: 6 });
  });

  it("stays as it is on a miss", () => {
    expect(poolsAfterStrike(UNIT, strike([1, 2], 9))).toEqual(UNIT);
  });
});

describe("a unit wounded within its own action (Q37)", () => {
  // The order of rules-spec §4: every step works on what the one before it left.
  const spend = (pools, dice) => ({ ...pools, strikeDice: pools.strikeDice - dice });
  const gain = (pools, dice) => ({ ...pools, strikeDice: pools.strikeDice + dice });

  it("loses the strike dice it kept, and does not owe those it spent", () => {
    expect(poolsAfterWound(spend(UNIT, 2)).strikeDice).toBe(0);
  });

  it("loses what it gained before the wound and keeps what it gains after", () => {
    expect(poolsAfterWound(gain(spend(UNIT, 2), 3)).strikeDice).toBe(0);
    expect(gain(poolsAfterWound(spend(UNIT, 2)), 3).strikeDice).toBe(3);
  });
});

describe("wounds stop at the unit's maximum", () => {
  it.each([
    [0, 2, 1, 1],
    [1, 2, 5, 2],
    [0, 3, Infinity, 3],
    [2, 2, 1, 2],
    [5, 2, 1, 5],
  ])("%i of %i, %d more: %i", (wounds, maxWounds, taken, after) => {
    expect(addWounds({ wounds, maxWounds }, taken)).toBe(after);
  });
});
