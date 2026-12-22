/** The roles a strike can be aimed at: every target must belong to the same group. */
export const STRIKE_TARGET_GROUPS = /** @type {const} */ ([["character", "ally"], ["adversity"], ["vehicle"]]);

/**
 * @typedef {object} Target
 * @property {string} role  From `roleOf`, not the bare actor type: a friendly adversity is an "ally" here.
 *
 * @typedef {object} TargetCheck
 * @property {boolean} valid
 * @property {null | "none" | "wrongType" | "mixedSides" | "tooMany"} reason
 */

/**
 * @param {Target[]} targets     Each being once, however many tokens it has.
 * @param {number} [maxTargets]  The action's target limit.
 * @returns {TargetCheck}
 */
export function validateStrikeTargets(targets, maxTargets = 1) {
  const inGroup = (group) => (target) => group.includes(target.role);
  if (!targets.length) return refuse("none");
  if (!targets.every(inGroup(STRIKE_TARGET_GROUPS.flat()))) return refuse("wrongType");
  if (!STRIKE_TARGET_GROUPS.some((group) => targets.every(inGroup(group)))) return refuse("mixedSides");
  if (targets.length > maxTargets) return refuse("tooMany");
  return { valid: true, reason: null };
}

/**
 * @param {Target[]} targets     Each being once, however many tokens it has.
 * @param {number} [maxTargets]  Achievements declare no target limit, which means one.
 * @returns {TargetCheck}
 */
export function validateAchievementTargets(targets, maxTargets = 1) {
  if (!targets.length) return refuse("none");
  if (!targets.every((target) => target.role === "goal")) return refuse("wrongType");
  if (targets.length > maxTargets) return refuse("tooMany");
  return { valid: true, reason: null };
}

function refuse(reason) {
  return { valid: false, reason };
}
