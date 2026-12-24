/**
 * The two sides of a conflict, and what they mean to units and goals. The one place where a token disposition is
 * read as a side; everything else compares sides.
 *
 * @typedef {"friendly"|"hostile"} Side
 * @typedef {Side|"neutral"} Stand  Neutral is on no side yet. A conflict has only two, so there it counts as hostile.
 */

/** The token disposition that stands for each. */
const DISPOSITIONS = { friendly: 1, neutral: 0, hostile: -1 };
/** With the types that were one of its sides: RETIRED_ACTOR_TYPES in src/config/constants.mjs. */
const NPC_TYPES = ["npc", "adversity", "ally"];

function requireSide(side) {
  if (side !== "friendly" && side !== "hostile") throw new Error(`Not a side: ${side}`);
}

/**
 * Characters never change sides. Everything else does by its token, and a neutral or secret one is against the players:
 * their numbers stay hidden until a GM says otherwise. Only what was an "ally" before is with them then.
 * @param {string} type         Actor type.
 * @param {number} disposition  Of the token in play, or of the prototype when there is none.
 * @returns {Side}
 */
export function sideOf(type, disposition) {
  if (type === "character") return "friendly";
  if (type === "ally") return disposition === DISPOSITIONS.hostile ? "hostile" : "friendly";
  return disposition === DISPOSITIONS.friendly ? "friendly" : "hostile";
}

/**
 * Where it stands outside of a conflict: only an NPC may be neutral.
 * @param {string} type
 * @param {number} disposition
 * @returns {Stand}
 */
export const standOf = (type, disposition) =>
  type === "npc" && Math.abs(disposition) !== 1 ? "neutral" : sideOf(type, disposition);

/** @param {Stand} stand  @returns {number} the token disposition that stands for it */
export function dispositionOf(stand) {
  const disposition = DISPOSITIONS[stand];
  if (disposition === undefined) throw new Error(`Not a side: ${stand}`);
  return disposition;
}

/**
 * What a being counts as where a rule asks for a type because of its side: who can be targeted together, by which
 * maneuver style, and who acts after the human players. There a friendly NPC is an "ally", a hostile one an "adversity":
 * these two are roles and no longer types. What a being *has* (focus, rerolls) goes by its actor type.
 * @param {string} type  Actor type.
 * @param {Side} side
 * @returns {string} "ally", "adversity", or the actor type
 */
export function roleOf(type, side) {
  requireSide(side);
  if (!NPC_TYPES.includes(type)) return type;
  return side === "friendly" ? "ally" : "adversity";
}

/**
 * Whether players may not know a unit's defense, nor the total needed to hit it, whatever its type and whoever owns
 * it. Its exact health and threat follow the same rule, because next to a coarse readout they give the defense away.
 * @param {Side} side
 */
export function hasSecretDefense(side) {
  requireSide(side);
  return side === "hostile";
}

/**
 * A unit advances the goals of its own side and hampers those of the other, by achievement or methodical maneuver.
 * @param {Side} unitSide
 * @param {Side} goalSide
 */
export function isHampering(unitSide, goalSide) {
  requireSide(unitSide);
  requireSide(goalSide);
  return unitSide !== goalSide;
}
