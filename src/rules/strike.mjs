import { conditionStrength } from "./conditions.mjs";
import { SUCCESS_THRESHOLD, countSuccesses, layOutPool } from "./dice.mjs";

/** Most focus dice a character may add to one strike or achievement, all targets together. */
export const MAX_FOCUS_DICE = 2;

/** The dice that can cause threat or progress. All others only help to beat the defense or difficulty. */
const NATURAL_KINDS = ["ability", "strike", "focus"];

/** Every kind of die a strike or achievement may roll. */
export const DIE_KINDS = /** @type {const} */ ([
  ...NATURAL_KINDS,
  ...["threat", "progress", "bonus", "edge", "condition"],
]);

/** Everything that may keep a die from counting. */
export const VOID_REASONS = /** @type {const} */ (["resistance", "guard", "scale", "weakened"]);

/** @typedef {typeof DIE_KINDS[number]} DieKind */
/** @typedef {import("./conditions.mjs").Held} Held */

/**
 * @typedef {object} Pool
 * @property {DieKind[]} rolled    The dice to roll, in roll order.
 * @property {DieKind[]} resisted  Dice the target's resistance removed before the roll.
 * @property {DieKind[]} guarded   Dice the target's guard dice removed before the roll.
 * @property {number} cut          Dice not rolled because of `MAX_POOL_DICE`. Tell the GM.
 */

/**
 * @typedef {object} RolledDie
 * @property {DieKind} kind
 * @property {number|null} face   null when the die was never rolled (voided by resistance or guard).
 * @property {boolean} success    The face succeeds, whether or not the success was voided.
 * @property {null|typeof VOID_REASONS[number]} voidedBy
 * @property {boolean} gains      Counts towards the threat or progress gain: an unvoided success on a natural die.
 */

/* -------------------------------------------- */
/*  Before the roll                             */
/* -------------------------------------------- */

/**
 * Strike and focus dice an owner may add to one action, shared by all its targets.
 * @param {object} owner
 * @param {string} owner.type
 * @param {number} [owner.strikeDice]
 * @param {number} [owner.focusDice]   `actionDice` in the stored data.
 * @param {number} strikeDiceLimit     The action's SDL.
 * @returns {{ strikeDice: number, focusDice: number }}
 */
export function diceBudget({ type, strikeDice = 0, focusDice = 0 }, strikeDiceLimit) {
  return {
    strikeDice: Math.min(strikeDice, strikeDiceLimit),
    focusDice: type === "character" ? Math.min(MAX_FOCUS_DICE, focusDice) : 0,
  };
}

/**
 * @param {{ strikeDice?: number, focusDice?: number }[]} choices  What was chosen for each target.
 * @param {{ strikeDice: number, focusDice: number }} budget       From `diceBudget`.
 */
export function isWithinBudget(choices, budget) {
  return ["strikeDice", "focusDice"].every((key) => {
    const counts = choices.map((choice) => choice[key] ?? 0);
    const total = counts.reduce((sum, count) => sum + count, 0);
    return counts.every((count) => Number.isInteger(count) && count >= 0) && total <= budget[key];
  });
}

/**
 * Rating of the first resistance whose name occurs in the damage type, 0 if none does.
 * Legacy behaviour, see rules-spec Q12.
 * @param {string} damageType
 * @param {{ name: string, rating: number }[]} resistances  In the target's item order.
 */
export function resistanceAgainst(damageType, resistances) {
  const type = damageType.toUpperCase();
  return resistances.find(({ name }) => type.includes(name.toUpperCase()))?.rating ?? 0;
}

/**
 * The dice of a strike against one target. Resistance and guard dice remove dice from the end.
 * @param {object} input
 * @param {number} input.abilityDice    The N of the action's "Nd+M" roll.
 * @param {boolean} [input.weakness]    The target is weak to the strike: the ability dice double.
 * @param {number} [input.abilityFactor]  A script's own multiplier for them. The larger of the two counts.
 * @param {number} [input.strikeDice]
 * @param {number} [input.focusDice]
 * @param {number} [input.threatDice]   All the threat the target has.
 * @param {number} [input.bonusDice]    Chosen in the dialog plus any from scripts and boosts.
 * @param {number} [input.edgeDice]     All the edge dice the owner has.
 * @param {Held} [input.empowered]
 * @param {number} [input.resistance]   From `resistanceAgainst`.
 * @param {number} [input.ignoredResistance]  From scripts.
 * @param {number} [input.guardDice]    All the guard dice the target has.
 * @returns {Pool}
 */
export function strikePool({
  abilityDice,
  weakness = false,
  abilityFactor = 1,
  strikeDice = 0,
  focusDice = 0,
  threatDice = 0,
  bonusDice = 0,
  edgeDice = 0,
  empowered = false,
  resistance = 0,
  ignoredResistance = 0,
  guardDice = 0,
}) {
  return layOutPool(
    [
      ["ability", abilityDice * Math.max(weakness ? 2 : 1, abilityFactor)],
      ["strike", strikeDice],
      ["focus", focusDice],
      ["threat", threatDice],
      ["bonus", bonusDice],
      ["edge", edgeDice],
      ["condition", conditionStrength("empowered", empowered)],
    ],
    { resistance: Math.max(0, resistance - ignoredResistance), guardDice },
  );
}

/**
 * The dice of an achievement on one goal. Hampering rolls natural dice only: no bonus or edge die counts (rules-spec Q38).
 * @param {object} input
 * @param {number} input.abilityDice    The N of the action's "Nd+M" roll.
 * @param {number} [input.strikeDice]
 * @param {number} [input.focusDice]
 * @param {number} [input.progressDice] All the progress the goal has.
 * @param {number} [input.bonusDice]
 * @param {number} [input.edgeDice]     All the edge dice the owner has.
 * @param {Held} [input.supported]
 * @param {boolean} [input.hampering]
 * @returns {Pool}
 */
export function achievementPool({
  abilityDice,
  strikeDice = 0,
  focusDice = 0,
  progressDice = 0,
  bonusDice = 0,
  edgeDice = 0,
  supported = false,
  hampering = false,
}) {
  const natural = [
    ["ability", abilityDice],
    ["strike", strikeDice],
    ["focus", focusDice],
  ];
  if (hampering) return layOutPool(natural);
  return layOutPool([
    ...natural,
    ["progress", progressDice],
    ["bonus", bonusDice + conditionStrength("supported", supported)],
    ["edge", edgeDice],
  ]);
}

/* -------------------------------------------- */
/*  The roll                                    */
/* -------------------------------------------- */

/** What successes are multiplied by: every step of power scale doubles or halves them. */
export function powerScaleFactor(ownerPowerScale, targetPowerScale) {
  return 2 ** (ownerPowerScale - targetPowerScale);
}

/**
 * What conditions add to a defense, or take from it.
 * @param {{ shielded?: Held, unguarded?: Held }} [conditions]
 */
export function defenseChange({ shielded, unguarded } = {}) {
  return conditionStrength("shielded", shielded) - conditionStrength("unguarded", unguarded);
}

/** Defense with what conditions add and take. Never below 0. */
export function effectiveDefense(defense, conditions) {
  return Math.max(0, defense + defenseChange(conditions));
}

/**
 * Resolves a strike against one target.
 * @param {object} input
 * @param {Pool} input.pool           From `strikePool`.
 * @param {number[]} input.faces      One face per rolled die, in roll order.
 * @param {number} [input.modifier]   The M of "Nd+M" plus what scripts add. Below 0 it counts as 0, as in the legacy system.
 * @param {number} input.defense      The target's effective defense.
 * @param {number} [input.scale]      From `powerScaleFactor`.
 * @param {Held} [input.weakened]
 * @param {number} [input.extraWounds]  From scripts: wounds more if it hits.
 * @returns {{
 *   hit: boolean, missed: boolean, wounds: number, threatGain: number,
 *   successes: number, modifier: number, total: number, scaleBonus: number, dice: RolledDie[],
 * }} `successes` and `modifier` are after scaling; `scaleBonus` is how much a higher scale added to them.
 *    `missed` means no hit and no success left, in which case there is no threat gain either (Q13).
 */
export function resolveStrike({ pool, faces, modifier = 0, defense, scale = 1, weakened = false, extraWounds = 0 }) {
  const lost = conditionStrength("weakened", weakened);
  const baseModifier = Math.max(0, modifier);
  const baseSuccesses = Math.max(0, countSuccesses(faces) - lost);
  const { dice, gain } = readDice(pool, faces, { scale, lost });

  const successes = Math.floor(baseSuccesses * scale);
  const scaledModifier = Math.floor(baseModifier * scale);
  const total = successes + scaledModifier;
  const hit = total > defense;

  return {
    hit,
    missed: !hit && successes === 0,
    wounds: hit ? (scale > 1 ? Math.floor(total / defense) : 1) + extraWounds : 0,
    threatGain: hit ? 0 : gain,
    successes,
    modifier: scaledModifier,
    total,
    scaleBonus: scale > 1 ? total - baseSuccesses - baseModifier : 0,
    dice,
  };
}

/**
 * The dice of a strike that its threat comes from: as many as it takes to reach it, for more may succeed than the cap lets
 * count.
 * @param {{ dice: RolledDie[], threatGain: number }} result  From `resolveStrike`.
 * @param {number} [scale]
 * @returns {Set<RolledDie>}  Empty after a hit.
 */
export function diceOfThreat({ dice, threatGain }, scale = 1) {
  const count = Math.ceil(threatGain / Math.max(1, scale));
  return new Set(dice.filter(({ gains }) => gains).slice(0, count));
}

/**
 * Resolves an achievement on one goal.
 * @param {object} input
 * @param {Pool} input.pool           From `achievementPool`, built with the same `hampering`.
 * @param {number[]} input.faces      One face per rolled die, in roll order.
 * @param {number} [input.modifier]   The M of "Nd+M" plus what scripts add. Below 0 it counts as 0, as in the legacy system.
 * @param {number} input.difficulty
 * @param {boolean} [input.hampering]
 * @returns {{
 *   completed: boolean, progressDelta: number,
 *   successes: number, modifier: number, total: number, dice: RolledDie[],
 * }} `progressDelta` is negative when hampering, and 0 when the goal is completed.
 */
export function resolveAchievement({ pool, faces, modifier = 0, difficulty, hampering = false }) {
  const { dice, gain } = readDice(pool, faces);
  const successes = countSuccesses(faces);
  const flatModifier = Math.max(0, modifier);
  const total = successes + flatModifier;
  const completed = !hampering && total >= difficulty;
  const progressDelta = completed || gain === 0 ? 0 : hampering ? -gain : gain;

  return { completed, progressDelta, successes, modifier: flatModifier, total, dice };
}

/**
 * Per-die detail of a roll and the threat or progress it is worth.
 *
 * Weakened takes its successes first, then a lower scale takes its share of what is left. A voided success gains
 * nothing (Q13), but its die still counts for the cap (Q16). However low the scale makes the cap, a natural success that
 * is left gains at least 1 (Q25).
 *
 * @param {Pool} pool
 * @param {number[]} faces
 * @returns {{ dice: RolledDie[], gain: number }}
 */
function readDice(pool, faces, { scale = 1, lost = 0 } = {}) {
  if (faces.length !== pool.rolled.length) {
    throw new Error(`Expected ${pool.rolled.length} faces for this pool, got ${faces.length}`);
  }
  const dice = faces.map((face, i) => ({
    kind: pool.rolled[i],
    face,
    success: face >= SUCCESS_THRESHOLD,
    voidedBy: null,
    gains: false,
  }));

  voidLastSuccesses(dice, lost, "weakened");
  if (scale < 1) {
    const left = dice.filter(isUnvoidedSuccess).length;
    voidLastSuccesses(dice, left - Math.floor(left * scale), "scale");
  }
  for (const die of dice) die.gains = isUnvoidedSuccess(die) && NATURAL_KINDS.includes(die.kind);

  const gaining = dice.filter((die) => die.gains).length;
  const abilityDice = dice.filter((die) => die.kind === "ability").length;
  const cap = Math.max(1, Math.floor((abilityDice + 1) * scale));
  const gain = Math.min(scale > 1 ? Math.floor(gaining * scale) : gaining, cap);

  const unrolled = (kinds, voidedBy) =>
    kinds.map((kind) => ({ kind, face: null, success: false, voidedBy, gains: false }));
  return { dice: [...dice, ...unrolled(pool.guarded, "guard"), ...unrolled(pool.resisted, "resistance")], gain };
}

function isUnvoidedSuccess(die) {
  return die.success && !die.voidedBy;
}

/** Voids up to `count` successes, starting from the end of the pool so that natural dice go last. */
function voidLastSuccesses(dice, count, reason) {
  const last = dice.filter(isUnvoidedSuccess).toReversed().slice(0, count);
  for (const die of last) die.voidedBy = reason;
}
