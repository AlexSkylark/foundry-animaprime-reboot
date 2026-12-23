/**
 * How a roll is written down in a chat card, and read again (docs/rules-spec.md §4, ADR-0007).
 *
 * A record holds what the roll fixed and what came of it, so a commit needs no current number. It never holds the
 * defense or difficulty, nor the total needed: every client receives every message whole. What each die did is worked
 * out again from the rest by src/rules when somebody asks.
 *
 * Pure: plain values in, plain values out.
 */
import { MANEUVER_DICE, resolveManeuver } from "../rules/maneuver.mjs";
import { DIE_KINDS, resolveAchievement, resolveStrike } from "../rules/strike.mjs";

/** Kinds of dice in roll order. A record only counts them, and leaves out a kind that has none. */
export const STRIKE_DICE = DIE_KINDS.filter((kind) => kind !== "progress");
export const ACHIEVEMENT_DICE = DIE_KINDS.filter((kind) => !["threat", "condition"].includes(kind));

/** Most targets a card records. A limit against damaged or malicious requests, far above anything in play. */
export const MOST_TARGETS = 100;

/** What a script may give a roll; the ids of `ROLL_CHANGES` in src/scripting/registry.mjs, which players do not load. */
export const GIVEN = /** @type {const} */ (["dice", "modifier", "ignoredResistance", "extraWounds", "abilityFactor"]);

/** Most notes of scripts on one card, and their characters together. The rest is left out. */
export const MOST_NOTES = 10;
export const LONGEST_NOTES = 1000;
/** Most times scripts roll dice of their own for one card. The rest counts, but is not kept. */
export const MOST_SCRIPT_ROLLS = 20;

/**
 * Why somebody took nothing of a committed roll. Written down only then, as `skipped`.
 * @typedef {typeof SKIPPED[number]} Skipped
 */
export const SKIPPED = /** @type {const} */ (["gone", "completed", "fallen"]);

/** Against a defense of 0 the rules answer infinitely many wounds, which JSON cannot hold. */
export const MOST_WOUNDS = 999;

/** A strike leaves out every number that is 0: it may be written once for each of several targets. */
const withoutZeros = (numbers) => Object.fromEntries(Object.entries(numbers).filter(([, number]) => number !== 0));

const diceOf = (counts, kinds) => kinds.flatMap((kind) => Array(counts[kind] ?? 0).fill(kind));

/** A pool as `{ pool, guarded, resisted }`: its dice by kind, and how many of them, from the end, were not rolled. */
function recordPool({ rolled, guarded = [], resisted = [] }, kinds) {
  const all = [...rolled, ...guarded, ...resisted];
  const pool = {};
  for (const kind of all) pool[kind] = (pool[kind] ?? 0) + 1;
  if (diceOf(pool, kinds).join() !== all.join()) throw new Error(`Not a pool in the known order: ${all.join()}`);
  return { pool, guarded: guarded.length, resisted: resisted.length };
}

function readPool({ pool, guarded = 0, resisted = 0 }, kinds) {
  const all = diceOf(pool, kinds);
  const unresisted = all.length - resisted;
  const kept = unresisted - guarded;
  return { rolled: all.slice(0, kept), guarded: all.slice(kept, unresisted), resisted: all.slice(unresisted), cut: 0 };
}

/* -------------------------------------------- */
/*  Strikes                                     */
/* -------------------------------------------- */

const strikeOutcome = (record, defense) =>
  resolveStrike({
    ...record,
    pool: readPool(record, STRIKE_DICE),
    defense: Math.max(0, defense + (record.defenseChange ?? 0)),
  });

/**
 * One target of a strike.
 * @param {object} roll
 * @param {string} roll.unit      Uuid of the target's token.
 * @param {string} [roll.actor]   Uuid of the world actor it stands for, unless it is a copy.
 * @param {string} roll.name
 * @param {boolean} roll.secret   From `hasSecretDefense`: what would give its defense away is for the GM only.
 * @param {import("../rules/strike.mjs").Pool} roll.pool
 * @param {number[]} roll.faces
 * @param {string} [roll.damage]  The damage type, when another than the card's was chosen.
 * @param {number} [roll.modifier]
 * @param {number} [roll.scale]
 * @param {number} [roll.weakened]       How many successes it takes, 0 without the condition.
 * @param {number} [roll.extraWounds]
 * @param {number} [roll.defenseChange]  What conditions add to the target's defense, or take from it.
 * @param {number} defense  The target's own, without its conditions. Used here and not written down.
 */
export function recordStrike(roll, defense) {
  const { unit, actor, name, secret, pool, faces, damage, modifier = 0, scale = 1 } = roll;
  const { weakened = 0, extraWounds = 0, defenseChange = 0 } = roll;
  const { pool: counts, guarded, resisted } = recordPool(pool, STRIKE_DICE);
  const changes = { guarded, resisted, modifier: Math.max(0, modifier), weakened, extraWounds, defenseChange };
  const target = { unit, ...(actor && { actor }), name };
  const record = { ...target, secret, pool: counts, scale, ...(damage !== undefined && { damage }) };
  return rerollStrike({ ...record, ...withoutZeros(changes) }, faces, defense);
}

/** The same roll with new faces. Not for a settled record, which no longer has all it takes. */
export function rerollStrike(record, faces, defense) {
  const { wounds, threatGain } = strikeOutcome({ ...record, faces }, defense);
  return { ...record, faces, outcome: withoutZeros({ wounds: Math.min(wounds, MOST_WOUNDS), threatGain }) };
}

/**
 * The record of a strike that will not be rolled again: committed, cancelled, or of a unit without rerolls left. It leaves
 * out what only a reroll needs: what conditions had changed in the target's defense, and what scripts would add to a hit,
 * which a script may have read from a defense.
 */
export function settleStrike(record) {
  const settled = { ...record };
  delete settled.defenseChange;
  delete settled.extraWounds;
  return settled;
}

/** What `resolveStrike` answered when the strike was rolled, wounds up to MOST_WOUNDS. */
export function readStrike(record) {
  // The dice, successes and total do not depend on the defense.
  const detail = strikeOutcome(record, Infinity);
  const { wounds = 0, threatGain = 0 } = record.outcome;
  // A hit is a wound at least.
  const hit = wounds > 0;
  return { ...detail, hit, missed: !hit && detail.successes === 0, wounds, threatGain };
}

/* -------------------------------------------- */
/*  Achievements                                */
/* -------------------------------------------- */

const achievementOutcome = (record, difficulty) =>
  resolveAchievement({ ...record, pool: readPool(record, ACHIEVEMENT_DICE), difficulty });

/**
 * @param {object} roll  As for `recordStrike`, with `hampering` in place of what only strikes have.
 * @param {number} difficulty  Used here and not written down.
 */
export function recordAchievement({ unit, actor, name, pool, faces, modifier = 0, hampering = false }, difficulty) {
  const { pool: counts } = recordPool(pool, ACHIEVEMENT_DICE);
  const target = { unit, ...(actor && { actor }), name };
  const record = { ...target, pool: counts, modifier: Math.max(0, modifier), hampering };
  return rerollAchievement(record, faces, difficulty);
}

export function rerollAchievement(record, faces, difficulty) {
  const { completed, progressDelta } = achievementOutcome({ ...record, faces }, difficulty);
  return { ...record, faces, outcome: { completed, progressDelta } };
}

/** What `resolveAchievement` answered when the achievement was rolled. */
export function readAchievement(record) {
  const { completed, progressDelta } = record.outcome;
  return { ...achievementOutcome(record, Infinity), completed, progressDelta };
}

/* -------------------------------------------- */
/*  Maneuvers                                   */
/* -------------------------------------------- */

const maneuverOutcome = ({ pool, faces, gain, style, dazed }) =>
  resolveManeuver({
    pool: readPool({ pool }, MANEUVER_DICE),
    faces,
    gain: Object.fromEntries(gain.map((value, i) => [i + 1, value])),
    style,
    dazed,
  });

/**
 * @param {object} roll  What `resolveManeuver` takes; `dazed` is how many successes it takes, 0 without the condition.
 *   The gain table is kept as a list, faces 1 to 6, because the card may change before the commit.
 */
export function recordManeuver({ pool, faces, gain, style = "regular", dazed = 0 }) {
  const { pool: counts } = recordPool(pool, MANEUVER_DICE);
  return rerollManeuver({ style, gain: [1, 2, 3, 4, 5, 6].map((face) => gain[face]), dazed, pool: counts }, faces);
}

export function rerollManeuver(record, faces) {
  const { strike, charge } = maneuverOutcome({ ...record, faces });
  return { ...record, faces, outcome: { strike, charge } };
}

/** What `resolveManeuver` answered when the maneuver was rolled. */
export function readManeuver(record) {
  const { strike, charge } = record.outcome;
  return { ...maneuverOutcome(record), strike, charge };
}
