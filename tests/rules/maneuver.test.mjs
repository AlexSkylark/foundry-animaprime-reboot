import { describe, expect, it } from "vitest";
import { MAX_POOL_DICE } from "../../src/rules/dice.mjs";
import {
  MANEUVER_DICE,
  MANEUVER_STYLES,
  availableStyles,
  describeGainTable,
  maneuverPool,
  ownerAfterManeuver,
  resolveManeuver,
  targetAfterManeuver,
} from "../../src/rules/maneuver.mjs";

/** The Basic Maneuver table: 1-2 fail, 3-5 strike, 6 charge. */
const BASIC = { 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 2 };

const maneuverPoolSize = (dice, options) => maneuverPool(dice, options).rolled.length;

/** Resolves faces with as many base dice as the style and conditions leave. */
function roll({ faces, gain = BASIC, style, dazed, ...options }) {
  const extra = maneuverPoolSize(0, { style, ...options });
  const pool = maneuverPool(faces.length - extra, { style, ...options });
  return resolveManeuver({ pool, faces, gain, style, dazed });
}

describe("maneuverPool", () => {
  it("is the base pool for a plain maneuver", () => expect(maneuverPoolSize(6)).toBe(6));
  it("adds two dice when reckless", () => expect(maneuverPoolSize(6, { style: "reckless" })).toBe(8));
  it("adds one die each for quickened and supported", () => {
    expect(maneuverPoolSize(6, { quickened: true, supported: true })).toBe(8);
    expect(maneuverPoolSize(4, { style: "reckless", quickened: true, supported: true })).toBe(8);
  });
});

describe("resolveManeuver", () => {
  it("maps faces through the gain table", () => {
    const result = roll({ faces: [1, 2, 3, 4, 5, 6], gain: BASIC });
    expect(result).toMatchObject({ strike: 3, charge: 1, ownerThreatDelta: 0, targetEffect: null });
    expect(result.dice.map((d) => d.gain)).toEqual([null, null, "strike", "strike", "strike", "charge"]);
  });

  it("aggressive adds a strike die that was not rolled", () => {
    const result = roll({ faces: [1, 1, 3], gain: BASIC, style: "aggressive" });
    expect(result).toMatchObject({ strike: 2, charge: 0, bonusStrike: 1 });
  });

  it("defensive voids one strike success and lowers own threat", () => {
    const result = roll({ faces: [6, 3, 4], gain: BASIC, style: "defensive" });
    expect(result).toMatchObject({ strike: 1, charge: 1, ownerThreatDelta: -1 });
    expect(result.dice[1].cancelledBy).toBe("defensive");
  });

  it("defensive voids nothing when no die gained strike", () => {
    const result = roll({ faces: [6, 1], gain: BASIC, style: "defensive" });
    expect(result).toMatchObject({ strike: 0, charge: 1, ownerThreatDelta: -1 });
  });

  it("reckless rolls two extra dice and raises own threat", () => {
    const result = roll({ faces: [1, 1, 3, 6], gain: BASIC, style: "reckless" });
    expect(result).toMatchObject({ strike: 1, charge: 1, ownerThreatDelta: 1 });
    expect(result.dice.map((d) => d.source)).toEqual(["base", "base", "reckless", "reckless"]);
  });

  it.each([
    ["cunning", "threat+1"],
    ["methodical", "progress±1"],
    ["supportive", "strike+1"],
  ])("%s affects the target", (style, targetEffect) => {
    expect(roll({ faces: [3], gain: BASIC, style }).targetEffect).toBe(targetEffect);
  });

  it("dazed voids the first successful die, whatever it gained", () => {
    const charge = roll({ faces: [6, 3], gain: BASIC, dazed: true });
    expect(charge).toMatchObject({ strike: 1, charge: 0 });
    const strike = roll({ faces: [3, 6], gain: BASIC, dazed: true });
    expect(strike).toMatchObject({ strike: 0, charge: 1 });
  });

  describe("may void a bonus die (decided by the owner, see Q2)", () => {
    it("dazed, whichever bonus die is the first success", () => {
      const quickened = roll({ faces: [1, 6], gain: BASIC, quickened: true, dazed: true });
      expect(quickened).toMatchObject({ strike: 0, charge: 0 });
      expect(quickened.dice[1]).toMatchObject({ source: "quickened", cancelledBy: "dazed" });
      const reckless = roll({
        faces: [1, 1, 3, 6],
        gain: BASIC,
        style: "reckless",
        supported: true,
        dazed: true,
      });
      expect(reckless.dice.map((d) => d.cancelledBy)).toEqual([null, null, "dazed", null]);
      const supported = roll({ faces: [1, 3], gain: BASIC, supported: true, dazed: true });
      expect(supported.dice[1]).toMatchObject({ source: "supported", cancelledBy: "dazed" });
    });

    it("defensive, passing over a charge", () => {
      const faces = [1, 6, 3];
      const result = roll({ faces, gain: BASIC, style: "defensive", quickened: true, supported: true });
      expect(result).toMatchObject({ strike: 0, charge: 1 });
      expect(result.dice.map((d) => d.cancelledBy)).toEqual([null, null, "defensive"]);
    });

    it("both, on the only two successes left", () => {
      const faces = [1, 3, 4];
      const options = { style: "defensive", quickened: true, supported: true, dazed: true };
      const result = roll({ faces, gain: BASIC, ...options });
      expect(result.strike).toBe(0);
      expect(result.dice.map((d) => d.cancelledBy)).toEqual([null, "dazed", "defensive"]);
    });

    it("only after the base dice, which come first in the roll", () => {
      const result = roll({ faces: [1, 3, 6], gain: BASIC, quickened: true, dazed: true });
      expect(result.dice.map((d) => d.cancelledBy)).toEqual([null, "dazed", null]);
    });
  });

  it("dazed and defensive void different dice", () => {
    const result = roll({ faces: [3, 4, 5], gain: BASIC, style: "defensive", dazed: true });
    expect(result.strike).toBe(1);
    expect(result.dice.map((d) => d.cancelledBy)).toEqual(["dazed", "defensive", null]);
  });

  it("orders bonus dice: reckless, quickened, supported", () => {
    const result = roll({
      faces: [1, 2, 3, 4, 5],
      gain: BASIC,
      style: "reckless",
      quickened: true,
      supported: true,
    });
    expect(result.dice.map((d) => d.source)).toEqual(["base", "reckless", "reckless", "quickened", "supported"]);
  });

  it("rolls a script's bonus dice and edge dice last", () => {
    const { rolled } = maneuverPool(1, { quickened: true, supported: 2, bonusDice: 1, edgeDice: 2 });
    expect(rolled).toEqual(["base", "quickened", "supported", "supported", "bonus", "edge", "edge"]);
    expect(
      new Set(maneuverPool(1, { style: "reckless", quickened: 1, supported: 1, bonusDice: 1, edgeDice: 1 }).rolled),
    ).toEqual(new Set(MANEUVER_DICE));
    expect(roll({ faces: [3, 6, 3], bonusDice: 1, edgeDice: 1 })).toMatchObject({ strike: 2, charge: 1 });
  });

  it("rolls no more than the maximum", () => {
    const pool = maneuverPool(6, { bonusDice: 99, edgeDice: 99 });
    expect([pool.rolled.length, pool.cut]).toEqual([MAX_POOL_DICE, 204 - MAX_POOL_DICE]);
    const faces = pool.rolled.map(() => 3);
    expect(resolveManeuver({ pool, faces, gain: BASIC }).strike).toBe(MAX_POOL_DICE);
  });

  it("dazed voids as many successful dice as it is strong, before the defensive style", () => {
    const left = (dazed, style) => roll({ faces: [1, 3, 6, 3], dazed, style });
    expect([true, 2, 9].map((dazed) => left(dazed).strike + left(dazed).charge)).toEqual([2, 1, 0]);
    expect(left(1, "defensive").dice.map((d) => d.cancelledBy)).toEqual([null, "dazed", null, "defensive"]);
  });

  it("rejects a roll with too few dice", () => {
    const pool = maneuverPool(1, { style: "reckless" });
    expect(() => resolveManeuver({ pool, faces: [3], gain: BASIC, style: "reckless" })).toThrow(/Expected 3 faces/);
  });
});

describe("describeGainTable", () => {
  it("summarises contiguous ranges", () => {
    expect(describeGainTable(BASIC)).toBe("1-2 fail, 3-5 strike, 6 charge");
    expect(describeGainTable({ 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 1 })).toBe("1-2 fail, 3-6 strike");
  });
});

describe("availableStyles", () => {
  const styles = (ownerType, isBasicManeuver) => availableStyles({ ownerType, isBasicManeuver });

  it("gives a character all styles with the basic maneuver", () => {
    expect(styles("character", true)).toEqual(MANEUVER_STYLES);
  });

  it("gives any other maneuver, and anybody else, regular only (Q28)", () => {
    expect(styles("character", false)).toEqual(["regular"]);
    for (const type of ["vehicle", "adversity", "ally"]) expect(styles(type, true)).toEqual(["regular"]);
  });
});

describe("what a maneuver leaves", () => {
  const OWNER = { strikeDice: 1, chargeDice: 2, threatDice: 0, edgeDice: 3 };

  it("adds the gains to the owner, and its threat never goes below 0", () => {
    const outcome = { strike: 3, charge: 1, ownerThreatDelta: -1 };
    expect(ownerAfterManeuver(OWNER, outcome)).toEqual({ ...OWNER, strikeDice: 4, chargeDice: 3 });
    expect(ownerAfterManeuver(OWNER, { ...outcome, ownerThreatDelta: 1 }).threatDice).toBe(1);
  });

  it.each([
    ["cunning", { threatDice: 3 }, false, { threatDice: 4 }],
    ["supportive", { strikeDice: 0 }, false, { strikeDice: 1 }],
    ["methodical", { progressDice: 2 }, false, { progressDice: 3 }],
    ["methodical", { progressDice: 2 }, true, { progressDice: 1 }],
    ["methodical", { progressDice: 0 }, true, { progressDice: 0 }],
    ["reckless", { threatDice: 3 }, false, { threatDice: 3 }],
  ])("%s on %j, hampering %s: %j", (style, pools, hampering, after) => {
    const pool = maneuverPool(1, { style });
    const faces = pool.rolled.map(() => 1);
    const { targetEffect } = resolveManeuver({ pool, faces, gain: BASIC, style });
    expect(targetAfterManeuver(pools, targetEffect, hampering)).toEqual(after);
  });
});
