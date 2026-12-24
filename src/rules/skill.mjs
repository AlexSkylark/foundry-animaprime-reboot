import { countSuccesses } from "./dice.mjs";

/** Dice rolled when a character has no fitting trait/ability ("Generic Roll"). */
export const UNTRAINED_DICE = 2;

export const SKILL_DIFFICULTIES = /** @type {const} */ ({ regular: 3, hard: 4, veryHard: 5, nearImpossible: 6 });

/**
 * @param {{ rating?: number|null, help?: boolean }} options  `rating` null/undefined means untrained.
 * @returns {number} dice to roll
 */
export function skillPoolSize({ rating = null, help = false } = {}) {
  return (rating ?? UNTRAINED_DICE) + (help ? 1 : 0);
}

/**
 * @param {number[]} faces       The d6 results.
 * @param {number} difficulty    Minimum face that counts as a success (3–6).
 * @returns {{ successes: number, sixes: number, outcome: "critical"|"success"|"partial"|"failure" }}
 */
export function resolveSkillCheck(faces, difficulty) {
  const successes = countSuccesses(faces, difficulty);
  const sixes = countSuccesses(faces, 6);
  let outcome = "failure";
  if (sixes >= 3) outcome = "critical";
  else if (successes >= 2) outcome = "success";
  else if (successes === 1) outcome = "partial";
  return { successes, sixes, outcome };
}

/** Most dice of a roll that the GM makes without a sheet. Traits hardly go beyond ten. */
export const MOST_FREE_DICE = 50;
