/**
 * The two sides of a conflict, and what they mean to units and goals. The one place where a token disposition is
 * read as a side; everything else compares sides.
 *
 * @typedef {"friendly"|"hostile"} Side
 */

const FRIENDLY_DISPOSITION = 1;
const HOSTILE_DISPOSITION = -1;

function requireSide(side) {
  if (side !== "friendly" && side !== "hostile") throw new Error(`Not a side: ${side}`);
}

/**
 * Characters never change sides. Everything else does by its token, and a neutral or secret token leaves it where its
 * type belongs: an ally with the players, the others against them.
 * @param {string} type         Actor type.
 * @param {number} disposition  Of the token in play, or of the prototype when there is none.
 * @returns {Side}
 */
export function sideOf(type, disposition) {
  if (type === "character") return "friendly";
  if (type === "ally") return disposition === HOSTILE_DISPOSITION ? "hostile" : "friendly";
  return disposition === FRIENDLY_DISPOSITION ? "friendly" : "hostile";
}

/** @param {Side} side  @returns {number} the token disposition that stands for it */
export function dispositionOf(side) {
  requireSide(side);
  return side === "friendly" ? FRIENDLY_DISPOSITION : HOSTILE_DISPOSITION;
}

/**
 * What a being counts as where a rule asks for a type because of its side: who can be targeted together, by which
 * maneuver style, and who acts after the human players. There a friendly adversity is an ally, and a hostile ally an
 * adversity. What a being *has* (focus, rerolls) goes by its actor type.
 * @param {string} type  Actor type.
 * @param {Side} side
 * @returns {string} an actor type
 */
export function roleOf(type, side) {
  requireSide(side);
  if (type === "adversity" && side === "friendly") return "ally";
  if (type === "ally" && side === "hostile") return "adversity";
  return type;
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
