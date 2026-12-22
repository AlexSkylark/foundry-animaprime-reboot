import { SUCCESS_THRESHOLD, countSuccesses } from "./dice.mjs";

/** Most focus dice a character may add to one strike or achievement, all targets together. */
export const MAX_FOCUS_DICE = 2;

/** The dice that can cause threat or progress. All others only help to beat the defense or difficulty. */
const NATURAL_KINDS = ["ability", "strike", "focus"];

/** @typedef {"ability"|"strike"|"focus"|"threat"|"progress"|"bonus"|"condition"} DieKind */

/**
 * @typedef {object} Pool
 * @property {DieKind[]} rolled    The dice to roll, in roll order.
 * @property {DieKind[]} resisted  Dice the target's resistance removed before the roll.
 */

/**
 * @typedef {object} RolledDie
 * @property {DieKind} kind
 * @property {number|null} face   null when the die was never rolled (voided by resistance).
 * @property {boolean} success    The face succeeds, whether or not the success was voided.
 * @property {null|"resistance"|"scale"|"weakened"} voidedBy
 * @property {boolean} gains      Counts towards the threat or progress gain. Can be true on a die voided by
 *                                weakened: see `voidSuccesses`.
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
 * The dice of a strike against one target. Resistance removes dice from the end.
 * @param {object} input
 * @param {number} input.abilityDice    The N of the action's "Nd+M" roll.
 * @param {boolean} [input.weakness]    The target is weak to the strike.
 * @param {number} [input.strikeDice]
 * @param {number} [input.focusDice]
 * @param {number} [input.threatDice]   All the threat the target has.
 * @param {number} [input.bonusDice]    Chosen in the dialog plus any from scripts and boosts.
 * @param {boolean} [input.empowered]
 * @param {number} [input.resistance]   From `resistanceAgainst`.
 * @returns {Pool}
 */
export function strikePool({
  abilityDice,
  weakness = false,
  strikeDice = 0,
  focusDice = 0,
  threatDice = 0,
  bonusDice = 0,
  empowered = false,
  resistance = 0,
}) {
  const dice = [
    ...kinds("ability", abilityDice * (weakness ? 2 : 1)),
    ...kinds("strike", strikeDice),
    ...kinds("focus", focusDice),
    ...kinds("threat", threatDice),
    ...kinds("bonus", bonusDice),
    ...kinds("condition", empowered ? 1 : 0),
  ];
  const kept = Math.max(0, dice.length - resistance);
  return { rolled: dice.slice(0, kept), resisted: dice.slice(kept) };
}

/** An achievement on a goal of another disposition than the owner's holds the goal back instead of advancing it. */
export function isHampering(ownerDisposition, goalDisposition) {
  return ownerDisposition !== goalDisposition;
}

/**
 * The dice of an achievement on one goal. Hampering rolls natural dice only.
 * @param {object} input
 * @param {number} input.abilityDice    The N of the action's "Nd+M" roll.
 * @param {number} [input.strikeDice]
 * @param {number} [input.focusDice]
 * @param {number} [input.progressDice] All the progress the goal has.
 * @param {number} [input.bonusDice]
 * @param {boolean} [input.supported]
 * @param {boolean} [input.hampering]
 * @returns {Pool}
 */
export function achievementPool({
  abilityDice,
  strikeDice = 0,
  focusDice = 0,
  progressDice = 0,
  bonusDice = 0,
  supported = false,
  hampering = false,
}) {
  const natural = [...kinds("ability", abilityDice), ...kinds("strike", strikeDice), ...kinds("focus", focusDice)];
  if (hampering) return { rolled: natural, resisted: [] };
  return {
    rolled: [...natural, ...kinds("progress", progressDice), ...kinds("bonus", bonusDice + (supported ? 1 : 0))],
    resisted: [],
  };
}

function kinds(kind, count) {
  return Array(count).fill(kind);
}

/* -------------------------------------------- */
/*  The roll                                    */
/* -------------------------------------------- */

/** What successes are multiplied by: every step of power scale doubles or halves them. */
export function powerScaleFactor(ownerPowerScale, targetPowerScale) {
  return 2 ** (ownerPowerScale - targetPowerScale);
}

/** Defense including the shielded condition. */
export function effectiveDefense(defense, { shielded = false } = {}) {
  return defense + (shielded ? 2 : 0);
}

/**
 * Resolves a strike against one target.
 * @param {object} input
 * @param {Pool} input.pool           From `strikePool`.
 * @param {number[]} input.faces      One face per rolled die, in roll order.
 * @param {number} [input.modifier]   The M of "Nd+M". A negative one counts as 0, as in the legacy system.
 * @param {number} input.defense      The target's effective defense.
 * @param {number} [input.scale]      From `powerScaleFactor`.
 * @param {boolean} [input.weakened]
 * @returns {{
 *   hit: boolean, missed: boolean, wounds: number, threatGain: number,
 *   successes: number, modifier: number, total: number, scaleBonus: number, dice: RolledDie[],
 * }} `successes` and `modifier` are after scaling; `scaleBonus` is how much a higher scale added to them.
 *    `missed` means no success on the dice, which does not rule out a threat gain (Q13).
 */
export function resolveStrike({ pool, faces, modifier = 0, defense, scale = 1, weakened = false }) {
  const baseModifier = Math.max(0, modifier);
  const baseSuccesses = Math.max(0, countSuccesses(faces) - (weakened ? 1 : 0));
  const { dice, gain } = readDice(pool, faces, { scale, weakened });

  const successes = Math.floor(baseSuccesses * scale);
  const scaledModifier = Math.floor(baseModifier * scale);
  const total = successes + scaledModifier;
  const hit = total > defense;

  return {
    hit,
    missed: !hit && successes === 0,
    wounds: !hit ? 0 : scale > 1 ? Math.floor(total / defense) : 1,
    threatGain: hit ? 0 : gain,
    successes,
    modifier: scaledModifier,
    total,
    scaleBonus: scale > 1 ? total - baseSuccesses - baseModifier : 0,
    dice,
  };
}

/**
 * Resolves an achievement on one goal.
 * @param {object} input
 * @param {Pool} input.pool           From `achievementPool`, built with the same `hampering`.
 * @param {number[]} input.faces      One face per rolled die, in roll order.
 * @param {number} [input.modifier]   The M of "Nd+M". A negative one counts as 0, as in the legacy system.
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
 * @param {Pool} pool
 * @param {number[]} faces
 * @returns {{ dice: RolledDie[], gain: number }}
 */
function readDice(pool, faces, { scale = 1, weakened = false } = {}) {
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

  const abilityDice = voidSuccesses(dice, { scale, weakened });
  const gaining = dice.filter((die) => die.gains).length;
  const gain = Math.min(
    scale > 1 ? Math.floor(gaining * scale) : gaining,
    // The cap counts the ability dice left after voiding, not the ones rolled (legacy dice-rolls.js:337).
    Math.floor((abilityDice + 1) * scale),
  );

  const resisted = pool.resisted.map((kind) => ({
    kind,
    face: null,
    success: false,
    voidedBy: "resistance",
    gains: false,
  }));
  return { dice: [...dice, ...resisted], gain };
}

/**
 * Marks which successes a lower scale and the weakened condition void, last dice first, and which dice gain
 * threat or progress.
 *
 * This keeps the bookkeeping of the legacy `splitRollResult` (dice-rolls.js:261-297), including its slip: weakened
 * takes one entry out of the list of kinds but not out of the list of faces, so the voided die is then read as the
 * kind of the die *after* it. It still gains when that next die is a natural one, and does not when it is a threat,
 * bonus or condition die or when there is none. Legacy behaviour, see rules-spec Q13.
 *
 * @param {RolledDie[]} dice  Updated in place.
 * @returns {number} ability dice left to cap the gain with
 */
function voidSuccesses(dice, { scale, weakened }) {
  if (scale < 1) {
    const successes = dice.filter((die) => die.success).length;
    let lost = successes - Math.floor(successes * scale);
    for (const die of dice.toReversed()) {
      if (lost === 0) break;
      if (!die.success) continue;
      die.voidedBy = "scale";
      lost--;
    }
  }

  const readAs = dice.map((die) => (die.voidedBy ? null : die.kind));
  if (weakened) {
    const last = dice.findLastIndex((die) => die.success);
    if (last >= 0) {
      dice[last].voidedBy = "weakened";
      readAs.splice(last, 1);
    }
  }
  readAs.forEach((kind, i) => {
    dice[i].gains = dice[i].success && NATURAL_KINDS.includes(kind);
  });
  return readAs.filter((kind) => kind === "ability").length;
}

/* -------------------------------------------- */
/*  After the roll                              */
/* -------------------------------------------- */

/** The target's threat dice once a strike is applied: a wound resets them. */
export function threatAfterStrike(threatDice, { hit, threatGain }) {
  return hit ? 0 : threatDice + threatGain;
}

/** The goal's progress dice once an achievement is applied: completing the goal resets them. */
export function progressAfterAchievement(progressDice, { completed, progressDelta }) {
  return completed ? 0 : Math.max(0, progressDice + progressDelta);
}
