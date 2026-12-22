import { describe, expect, it } from "vitest";
import { describeGainTable, maneuverPoolSize, resolveManeuver } from "../../src/rules/maneuver.mjs";

/** The Basic Maneuver table: 1-2 fail, 3-5 strike, 6 charge. */
const BASIC = { 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 2 };

describe("maneuverPoolSize", () => {
  it("is the base pool for a plain maneuver", () => expect(maneuverPoolSize(6)).toBe(6));
  it("adds two dice when reckless", () => expect(maneuverPoolSize(6, { style: "reckless" })).toBe(8));
  it("adds one die each for quickened and supported", () => {
    expect(maneuverPoolSize(6, { quickened: true, supported: true })).toBe(8);
    expect(maneuverPoolSize(4, { style: "reckless", quickened: true, supported: true })).toBe(8);
  });
});

describe("resolveManeuver", () => {
  it("maps faces through the gain table", () => {
    const result = resolveManeuver({ faces: [1, 2, 3, 4, 5, 6], gain: BASIC });
    expect(result).toMatchObject({ strike: 3, charge: 1, ownerThreatDelta: 0, targetEffect: null });
    expect(result.dice.map((d) => d.gain)).toEqual([null, null, "strike", "strike", "strike", "charge"]);
  });

  it("aggressive adds a strike die that was not rolled", () => {
    const result = resolveManeuver({ faces: [1, 1, 3], gain: BASIC, style: "aggressive" });
    expect(result).toMatchObject({ strike: 2, charge: 0, bonusStrike: 1 });
  });

  it("defensive voids one strike success and lowers own threat", () => {
    const result = resolveManeuver({ faces: [6, 3, 4], gain: BASIC, style: "defensive" });
    expect(result).toMatchObject({ strike: 1, charge: 1, ownerThreatDelta: -1 });
    expect(result.dice[1].cancelledBy).toBe("defensive");
  });

  it("defensive voids nothing when no die gained strike", () => {
    const result = resolveManeuver({ faces: [6, 1], gain: BASIC, style: "defensive" });
    expect(result).toMatchObject({ strike: 0, charge: 1, ownerThreatDelta: -1 });
  });

  it("reckless rolls two extra dice and raises own threat", () => {
    const result = resolveManeuver({ faces: [1, 1, 3, 6], gain: BASIC, style: "reckless" });
    expect(result).toMatchObject({ strike: 1, charge: 1, ownerThreatDelta: 1 });
    expect(result.dice.map((d) => d.source)).toEqual(["base", "base", "reckless", "reckless"]);
  });

  it.each([
    ["cunning", "threat+1"],
    ["methodical", "progress±1"],
    ["supportive", "strike+1"],
  ])("%s affects the target", (style, targetEffect) => {
    expect(resolveManeuver({ faces: [3], gain: BASIC, style }).targetEffect).toBe(targetEffect);
  });

  it("dazed voids the first successful die, whatever it gained", () => {
    const charge = resolveManeuver({ faces: [6, 3], gain: BASIC, dazed: true });
    expect(charge).toMatchObject({ strike: 1, charge: 0 });
    const strike = resolveManeuver({ faces: [3, 6], gain: BASIC, dazed: true });
    expect(strike).toMatchObject({ strike: 0, charge: 1 });
  });

  describe("may void a bonus die (decided by the owner, see Q2)", () => {
    it("dazed, whichever bonus die is the first success", () => {
      const quickened = resolveManeuver({ faces: [1, 6], gain: BASIC, quickened: true, dazed: true });
      expect(quickened).toMatchObject({ strike: 0, charge: 0 });
      expect(quickened.dice[1]).toMatchObject({ source: "quickened", cancelledBy: "dazed" });
      const reckless = resolveManeuver({
        faces: [1, 1, 3, 6],
        gain: BASIC,
        style: "reckless",
        supported: true,
        dazed: true,
      });
      expect(reckless.dice.map((d) => d.cancelledBy)).toEqual([null, null, "dazed", null]);
      const supported = resolveManeuver({ faces: [1, 3], gain: BASIC, supported: true, dazed: true });
      expect(supported.dice[1]).toMatchObject({ source: "supported", cancelledBy: "dazed" });
    });

    it("defensive, passing over a charge", () => {
      const faces = [1, 6, 3];
      const result = resolveManeuver({ faces, gain: BASIC, style: "defensive", quickened: true, supported: true });
      expect(result).toMatchObject({ strike: 0, charge: 1 });
      expect(result.dice.map((d) => d.cancelledBy)).toEqual([null, null, "defensive"]);
    });

    it("both, on the only two successes left", () => {
      const faces = [1, 3, 4];
      const options = { style: "defensive", quickened: true, supported: true, dazed: true };
      const result = resolveManeuver({ faces, gain: BASIC, ...options });
      expect(result.strike).toBe(0);
      expect(result.dice.map((d) => d.cancelledBy)).toEqual([null, "dazed", "defensive"]);
    });

    it("only after the base dice, which come first in the roll", () => {
      const result = resolveManeuver({ faces: [1, 3, 6], gain: BASIC, quickened: true, dazed: true });
      expect(result.dice.map((d) => d.cancelledBy)).toEqual([null, "dazed", null]);
    });
  });

  it("dazed and defensive void different dice", () => {
    const result = resolveManeuver({ faces: [3, 4, 5], gain: BASIC, style: "defensive", dazed: true });
    expect(result.strike).toBe(1);
    expect(result.dice.map((d) => d.cancelledBy)).toEqual(["dazed", "defensive", null]);
  });

  it("orders bonus dice: reckless, quickened, supported", () => {
    const result = resolveManeuver({
      faces: [1, 2, 3, 4, 5],
      gain: BASIC,
      style: "reckless",
      quickened: true,
      supported: true,
    });
    expect(result.dice.map((d) => d.source)).toEqual(["base", "reckless", "reckless", "quickened", "supported"]);
  });

  it("rejects a roll with too few dice", () => {
    expect(() => resolveManeuver({ faces: [3], gain: BASIC, style: "reckless" })).toThrow();
  });
});

describe("describeGainTable", () => {
  it("summarises contiguous ranges", () => {
    expect(describeGainTable(BASIC)).toBe("1-2 fail, 3-5 strike, 6 charge");
    expect(describeGainTable({ 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 1 })).toBe("1-2 fail, 3-6 strike");
  });
});
