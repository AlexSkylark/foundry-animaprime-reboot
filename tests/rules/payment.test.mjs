import { describe, expect, it } from "vitest";
import { ownerAfterRoll, targetAfterRoll } from "../../src/rules/payment.mjs";
import { poolsAfterWound } from "../../src/rules/wounds.mjs";

const CHARACTER = Object.freeze({
  ...{ strikeDice: 5, chargeDice: 4, actionDice: 2, threatDice: 3, edgeDice: 2, guardDice: 1, counter: 1, reroll: 1 },
});

describe("what the owner pays when it rolls (rules-spec §4)", () => {
  it("is the strike and focus dice chosen, and every edge die", () => {
    expect(ownerAfterRoll(CHARACTER, { strikeDice: 3, focusDice: 1 })).toEqual({
      ...CHARACTER,
      ...{ strikeDice: 2, actionDice: 1, edgeDice: 0 },
    });
  });

  it("is only the edge dice for a maneuver", () => {
    expect(ownerAfterRoll(CHARACTER)).toEqual({ ...CHARACTER, edgeDice: 0 });
  });

  it("leaves the edge dice when hampering (Q38)", () => {
    expect(ownerAfterRoll(CHARACTER, { strikeDice: 1, hampering: true })).toEqual({ ...CHARACTER, strikeDice: 4 });
  });

  it("never goes below 0, nor invents a pool", () => {
    expect(ownerAfterRoll({ strikeDice: 1 }, { strikeDice: 3, focusDice: 2 })).toEqual({ strikeDice: 0 });
  });
});

describe("what a target uses up when a strike against it is rolled", () => {
  it("is all its guard dice", () => {
    expect(targetAfterRoll({ ...CHARACTER, guardDice: 3 })).toEqual({ ...CHARACTER, guardDice: 0 });
    expect(targetAfterRoll({ threatDice: 1 })).toEqual({ threatDice: 1 });
  });
});

it("a unit that strikes itself pays both, and a wound then takes the rest", () => {
  const rolled = targetAfterRoll(ownerAfterRoll(CHARACTER, { strikeDice: 2 }));
  expect(rolled).toMatchObject({ strikeDice: 3, edgeDice: 0, guardDice: 0, threatDice: 3 });
  expect(poolsAfterWound(rolled)).toEqual({
    ...CHARACTER,
    ...{ strikeDice: 0, threatDice: 0, counter: 0, edgeDice: 0, guardDice: 0 },
  });
});
