/**
 * The conditions a unit can be under, and what each one does mechanically.
 * `effect` is documentation for humans; the behaviour itself is implemented by
 * the rule functions that take these ids as input (see docs/rules-spec.md §6).
 */
export const CONDITIONS = /** @type {const} */ ([
  { id: "burning", icon: "candlebright.svg", effect: "Turn start: roll 1d6. On 6 it ends, otherwise +1 threat." },
  { id: "bleeding", icon: "blood.svg", effect: "Turn start: roll 1d6. On 2 it ends, otherwise +1 threat." },
  { id: "poisoned", icon: "poison-gas.svg", effect: "Turn start: roll 1d6. On 1 it ends, otherwise +1 threat." },
  { id: "doomed", icon: "reaper-scythe.svg", effect: "Turn start: +2 threat." },
  { id: "dazed", icon: "star-swirl.svg", effect: "Maneuvers lose one successful die." },
  { id: "quickened", icon: "running-ninja.svg", effect: "Maneuvers roll +1 die." },
  { id: "empowered", icon: "swords-power.svg", effect: "Strikes roll +1 die." },
  { id: "weakened", icon: "breaking-chain.svg", effect: "Strikes lose one success." },
  { id: "hexed", icon: "death-note.svg", effect: "Actions with a charge cost cost +1." },
  { id: "shielded", icon: "shield-echoes.svg", effect: "+2 defense." },
  { id: "supported", icon: "curly-wing.svg", effect: "Next maneuver or achievement rolls +1 die, then it ends." },
  { id: "diseased", icon: "pill.svg", effect: "Marker only." },
  { id: "immobilized", icon: "frozen-body.svg", effect: "Marker only." },
  { id: "marked", icon: "cross-mark.svg", effect: "Marker only." },
]);

/** Damage-over-time conditions: the d6 face that ends each one. */
export const DOT_CLEANSE_FACE = /** @type {const} */ ({ poisoned: 1, bleeding: 2, burning: 6 });

/**
 * Resolves the start-of-turn roll of a damage-over-time condition.
 * @param {keyof typeof DOT_CLEANSE_FACE} conditionId
 * @param {number} face  The d6 result.
 * @returns {{ cleansed: boolean, threatDelta: number }}
 */
export function resolveDamageOverTime(conditionId, face) {
  const cleanseFace = DOT_CLEANSE_FACE[conditionId];
  if (cleanseFace === undefined) throw new Error(`"${conditionId}" is not a damage-over-time condition`);
  const cleansed = face === cleanseFace;
  return { cleansed, threatDelta: cleansed ? 0 : 1 };
}

/** Charge cost of an action for a unit, including the hexed surcharge (which never applies to free actions). */
export function chargeCost(baseCost, { hexed = false } = {}) {
  const cost = Math.max(0, baseCost ?? 0);
  return cost > 0 && hexed ? cost + 1 : cost;
}
