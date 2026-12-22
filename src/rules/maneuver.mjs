import { conditionStrength } from "./conditions.mjs";
import { layOutPool } from "./dice.mjs";

/** What one face of the die yields on a maneuver's gain table. */
export const GAIN = /** @type {const} */ ({ FAIL: 0, STRIKE: 1, CHARGE: 2 });

export const MANEUVER_STYLES = /** @type {const} */ ([
  "regular",
  "aggressive",
  "cunning",
  "defensive",
  "methodical",
  "reckless",
  "supportive",
]);

/** Styles that need exactly one target, and the roles (`roleOf`) that target may have. Only characters use styles. */
export const STYLE_TARGETS = /** @type {const} */ ({
  cunning: ["adversity", "vehicle"],
  methodical: ["goal"],
  supportive: ["character", "ally", "vehicle"],
});

/**
 * The styles a unit may choose for a maneuver. Only the basic maneuver has any besides regular, and only characters
 * choose one, not vehicles with the basic maneuver of theirs (rules-spec Q28).
 * @param {{ ownerType: string, isBasicManeuver: boolean }} maneuver  `isBasicManeuver` is the mark on that one card, not
 *   whether the card is a basic action.
 * @returns {readonly string[]}
 */
export function availableStyles({ ownerType, isBasicManeuver }) {
  return ownerType === "character" && isBasicManeuver ? MANEUVER_STYLES : ["regular"];
}

/** Where a die of a maneuver comes from, in roll order. */
export const MANEUVER_DICE = /** @type {const} */ (["base", "reckless", "quickened", "supported", "bonus", "edge"]);

/** @typedef {import("./conditions.mjs").Held} Held */

/**
 * The dice of a maneuver, by where they come from.
 * @param {number} baseDice  The N of the action's "Nd" roll.
 * @param {object} [options]
 * @param {string} [options.style]
 * @param {Held} [options.quickened]
 * @param {Held} [options.supported]
 * @param {number} [options.bonusDice]  From scripts and boosts.
 * @param {number} [options.edgeDice]   All the edge dice the owner has.
 * @returns {{ rolled: typeof MANEUVER_DICE[number][], cut: number }}  The dice to roll, in roll order, and how many more
 *   there would be without `MAX_POOL_DICE`. Tell the GM.
 */
export function maneuverPool(baseDice, { style = "regular", quickened, supported, bonusDice = 0, edgeDice = 0 } = {}) {
  const { rolled, cut } = layOutPool([
    ["base", baseDice],
    ["reckless", style === "reckless" ? 2 : 0],
    ["quickened", conditionStrength("quickened", quickened)],
    ["supported", conditionStrength("supported", supported)],
    ["bonus", bonusDice],
    ["edge", edgeDice],
  ]);
  return { rolled, cut };
}

/**
 * Resolves a maneuver roll.
 *
 * @param {object} input
 * @param {ReturnType<typeof maneuverPool>} input.pool  Built with the same `style`.
 * @param {number[]} input.faces      One face per rolled die, in roll order.
 * @param {Record<1|2|3|4|5|6, 0|1|2>} input.gain   Gain table: face -> GAIN value.
 * @param {string} [input.style]
 * @param {Held} [input.dazed]
 * @returns {{
 *   strike: number, charge: number,
 *   dice: { face: number, source: typeof MANEUVER_DICE[number], gain: "strike"|"charge"|null, cancelledBy: "dazed"|"defensive"|null }[],
 *   bonusStrike: number,
 *   ownerThreatDelta: number,
 *   targetEffect: null | "threat+1" | "progress±1" | "strike+1",
 * }}
 */
export function resolveManeuver({ pool, faces, gain, style = "regular", dazed = false }) {
  if (faces.length !== pool.rolled.length) {
    throw new Error(`Expected ${pool.rolled.length} faces for this pool, got ${faces.length}`);
  }
  const dice = faces.map((face, i) => {
    const g = gain[face];
    return {
      face,
      source: pool.rolled[i],
      gain: g === GAIN.CHARGE ? "charge" : g === GAIN.STRIKE ? "strike" : null,
      cancelledBy: null,
    };
  });

  // Dazed and the defensive style void the first successful dice, bonus dice included (Q2).
  const cancel = (reason, count, predicate) => {
    const found = dice.filter((d) => !d.cancelledBy && predicate(d)).slice(0, count);
    for (const die of found) die.cancelledBy = reason;
  };
  cancel("dazed", conditionStrength("dazed", dazed), (d) => d.gain !== null);
  if (style === "defensive") cancel("defensive", 1, (d) => d.gain === "strike");

  const tally = (kind) => dice.filter((d) => d.gain === kind && !d.cancelledBy).length;
  const bonusStrike = style === "aggressive" ? 1 : 0;

  return {
    strike: tally("strike") + bonusStrike,
    charge: tally("charge"),
    dice,
    bonusStrike,
    ownerThreatDelta: style === "defensive" ? -1 : style === "reckless" ? 1 : 0,
    targetEffect:
      style === "cunning"
        ? "threat+1"
        : style === "methodical"
          ? "progress±1"
          : style === "supportive"
            ? "strike+1"
            : null,
  };
}

/**
 * The owner's pools once its maneuver is applied.
 * @template {{ strikeDice: number, chargeDice: number, threatDice: number }} T
 * @param {T} pools
 * @param {{ strike: number, charge: number, ownerThreatDelta: number }} outcome  From `resolveManeuver`.
 * @returns {T}  A copy.
 */
export function ownerAfterManeuver(pools, { strike, charge, ownerThreatDelta }) {
  return {
    ...pools,
    strikeDice: pools.strikeDice + strike,
    chargeDice: pools.chargeDice + charge,
    threatDice: Math.max(0, pools.threatDice + ownerThreatDelta),
  };
}

/**
 * The pools of a style's target once the maneuver is applied. Progress alone never completes a goal.
 * @template {object} T
 * @param {T} pools
 * @param {ReturnType<typeof resolveManeuver>["targetEffect"]} targetEffect
 * @param {boolean} [hampering]  The target is a goal of the other side.
 * @returns {T}  A copy.
 */
export function targetAfterManeuver(pools, targetEffect, hampering = false) {
  switch (targetEffect) {
    case "threat+1":
      return { ...pools, threatDice: pools.threatDice + 1 };
    case "strike+1":
      return { ...pools, strikeDice: pools.strikeDice + 1 };
    case "progress±1":
      return { ...pools, progressDice: Math.max(0, pools.progressDice + (hampering ? -1 : 1)) };
    default:
      return { ...pools };
  }
}

/**
 * Human-readable summary of a gain table, e.g. "1-2 fail, 3-5 strike, 6 charge".
 * Assumes each gain occupies a contiguous run of faces, as every published table does.
 * @param {Record<1|2|3|4|5|6, 0|1|2>} gain
 */
export function describeGainTable(gain, labels = { 0: "fail", 1: "strike", 2: "charge" }) {
  const parts = [];
  for (const value of [GAIN.FAIL, GAIN.STRIKE, GAIN.CHARGE]) {
    const faces = [1, 2, 3, 4, 5, 6].filter((f) => gain[f] === value);
    if (!faces.length) continue;
    const range = faces.length === 1 ? `${faces[0]}` : `${faces[0]}-${faces.at(-1)}`;
    parts.push(`${range} ${labels[value]}`);
  }
  return parts.join(", ");
}
