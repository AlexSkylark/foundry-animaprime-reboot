/** The sides a strike can be aimed at: every target must belong to the same one. */
export const STRIKE_TARGET_SIDES = /** @type {const} */ ([["character", "ally"], ["adversity"], ["vehicle"]]);

/**
 * @typedef {object} TargetCheck
 * @property {boolean} valid
 * @property {null | "none" | "wrongType" | "mixedSides" | "tooMany"} reason
 */

/**
 * @param {string[]} types       Actor type of each target.
 * @param {number} [maxTargets]  The action's target limit.
 * @returns {TargetCheck}
 */
export function validateStrikeTargets(types, maxTargets = 1) {
  if (!types.length) return refuse("none");
  if (!types.every((type) => STRIKE_TARGET_SIDES.some((side) => side.includes(type)))) return refuse("wrongType");
  if (!STRIKE_TARGET_SIDES.some((side) => types.every((type) => side.includes(type)))) return refuse("mixedSides");
  if (types.length > maxTargets) return refuse("tooMany");
  return { valid: true, reason: null };
}

/**
 * @param {string[]} types       Actor type of each target.
 * @param {number} [maxTargets]  Achievements declare no target limit, which means one.
 * @returns {TargetCheck}
 */
export function validateAchievementTargets(types, maxTargets = 1) {
  if (!types.length) return refuse("none");
  if (!types.every((type) => type === "goal")) return refuse("wrongType");
  if (types.length > maxTargets) return refuse("tooMany");
  return { valid: true, reason: null };
}

function refuse(reason) {
  return { valid: false, reason };
}
