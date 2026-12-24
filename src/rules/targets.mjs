import { STYLE_TARGETS } from "./maneuver.mjs";

/** The roles a strike can be aimed at: every target must belong to the same group. */
export const STRIKE_TARGET_GROUPS = /** @type {const} */ ([["character", "ally"], ["adversity"], ["vehicle"]]);

/**
 * @typedef {object} Target
 * @property {string} role  From `roleOf`, not the bare actor type: a friendly adversity is an "ally" here.
 * @property {boolean} [completed]  Of a goal, always: whether it is completed.
 * @property {boolean} [isSelf]     Whether it is the unit that acts. Only the styles ask.
 *
 * @typedef {object} TargetCheck
 * @property {boolean} valid
 * @property {null | "none" | "wrongType" | "mixedSides" | "tooMany" | "completed" | "self"} reason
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
  if (hasCompletedGoal(targets)) return refuse("completed");
  if (targets.length > maxTargets) return refuse("tooMany");
  return { valid: true, reason: null };
}

/**
 * The target of a maneuver style. A style that needs none accepts any targets and ignores them.
 * @param {Target[]} targets  Each being once, however many tokens it has.
 * @param {string} style
 * @returns {TargetCheck}
 */
export function validateStyleTargets(targets, style) {
  const roles = STYLE_TARGETS[style];
  if (!roles) return { valid: true, reason: null };
  if (!targets.length) return refuse("none");
  if (!targets.every((target) => roles.includes(target.role))) return refuse("wrongType");
  if (style === "supportive" && targets.some(({ isSelf }) => isSelf)) return refuse("self");
  if (hasCompletedGoal(targets)) return refuse("completed");
  if (targets.length > 1) return refuse("tooMany");
  return { valid: true, reason: null };
}

/**
 * A completed goal is no target of any action until the GM reopens it (Q5). Actions without a check of their own, such as
 * powers, ask this.
 * @param {Target[]} targets
 */
export function hasCompletedGoal(targets) {
  return targets.some(({ role, completed }) => {
    if (role !== "goal") return false;
    if (typeof completed !== "boolean") throw new Error("Whether the goal is completed must be known");
    return completed;
  });
}

/** Whose side the target of a card is on, as the card defines it. */
export const TARGET_SIDES = /** @type {const} */ (["any", "friendly", "hostile"]);

/**
 * Whether a target is not what the card defines. A unit is its own friend. A goal is on no side.
 * @param {{ role: string, side: string }[]} targets
 * @param {string} own  The side of the unit that acts.
 * @param {typeof TARGET_SIDES[number]} [targetSide]
 */
export const isOnWrongSide = (targets, own, targetSide = "any") =>
  targetSide !== "any" &&
  targets.some(({ role, side }) => role === "goal" || (side === own) !== (targetSide === "friendly"));

function refuse(reason) {
  return { valid: false, reason };
}
