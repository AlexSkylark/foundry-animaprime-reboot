/**
 * The conditions a unit can be under, and what each one does mechanically.
 * `effect` is documentation for humans; the behaviour itself is implemented by
 * the rule functions that take these ids as input (see docs/rules-spec.md §6).
 * `strength` is the number in `effect`, the rules' own. A card may give the condition another one.
 */
export const CONDITIONS = /** @type {const} */ ([
  {
    id: "burning",
    strength: 1,
    icon: "candlebright.svg",
    effect: "Turn start: roll 1d6. On 6 it ends, otherwise +1 threat.",
  },
  {
    id: "bleeding",
    strength: 1,
    icon: "blood.svg",
    effect: "Turn start: roll 1d6. On 2 it ends, otherwise +1 threat.",
  },
  {
    id: "poisoned",
    strength: 1,
    icon: "poison-gas.svg",
    effect: "Turn start: roll 1d6. On 1 it ends, otherwise +1 threat.",
  },
  { id: "doomed", strength: 2, icon: "reaper-scythe.svg", effect: "Turn start: +2 threat." },
  { id: "dazed", strength: 1, icon: "star-swirl.svg", effect: "Maneuvers lose one successful die." },
  { id: "quickened", strength: 1, icon: "running-ninja.svg", effect: "Maneuvers roll +1 die." },
  { id: "empowered", strength: 1, icon: "swords-power.svg", effect: "Strikes roll +1 die." },
  { id: "weakened", strength: 1, icon: "breaking-chain.svg", effect: "Strikes lose one success." },
  { id: "hexed", strength: 1, icon: "death-note.svg", effect: "Actions with a charge cost cost +1." },
  { id: "shielded", strength: 2, icon: "shield-echoes.svg", effect: "+2 defense." },
  { id: "unguarded", strength: 2, icon: "skull-crack.svg", effect: "-2 defense." },
  {
    id: "supported",
    strength: 1,
    icon: "curly-wing.svg",
    effect: "Next maneuver or achievement rolls +1 die, then it ends.",
  },
  { id: "diseased", icon: "pill.svg", effect: "Marker only." },
  { id: "immobilized", icon: "frozen-body.svg", effect: "Marker only." },
  { id: "marked", icon: "cross-mark.svg", effect: "Marker only." },
]);

/** @typedef {boolean|number} Held  Whether a unit has a condition: true with the rules' own strength, or a strength. */

const OWN_STRENGTH = new Map(CONDITIONS.map(({ id, strength }) => [id, strength ?? null]));

/**
 * The number a condition counts with.
 * @param {string} id
 * @param {Held|undefined} held  A strength that is no whole number above 0 is none: the rules' own counts.
 * @returns {number|null}  0 when the unit does not have it; null when it has no number, as `marked`.
 */
export function conditionStrength(id, held) {
  if (!held) return 0;
  return Number.isSafeInteger(held) && held > 0 ? held : (OWN_STRENGTH.get(id) ?? null);
}

/**
 * The conditions of a unit, from all that gives it one. The same condition twice does not add up: the strongest counts.
 * @param {Iterable<{ statuses: Iterable<string>, strength?: unknown }>} sources
 * @returns {Record<string, true|number>}  By id; a number where a strength was given, as every rule takes it.
 */
export function heldConditions(sources) {
  const held = new Map();
  for (const { statuses, strength } of sources) {
    const given = Number.isSafeInteger(strength) && strength > 0 ? strength : true;
    for (const id of statuses) {
      const isStronger = conditionStrength(id, given) > conditionStrength(id, held.get(id));
      if (!held.has(id) || isStronger) held.set(id, given);
    }
  }
  return Object.fromEntries(held);
}

/** Damage-over-time conditions: the d6 face that ends each one. */
export const DOT_CLEANSE_FACE = /** @type {const} */ ({ poisoned: 1, bleeding: 2, burning: 6 });

/** Whether a condition ends by the roll at the start of a turn, so never by a time (rules-spec §6). @param {string} id */
export const endsByRoll = (id) => Object.hasOwn(DOT_CLEANSE_FACE, id);

/**
 * Resolves the start-of-turn roll of a damage-over-time condition.
 * @param {keyof typeof DOT_CLEANSE_FACE} conditionId
 * @param {number} face  The d6 result.
 * @param {Held} [held]  The threat it adds.
 * @returns {{ cleansed: boolean, threatDelta: number }}
 */
export function resolveDamageOverTime(conditionId, face, held = true) {
  const cleanseFace = DOT_CLEANSE_FACE[conditionId];
  if (cleanseFace === undefined) throw new Error(`"${conditionId}" is not a damage-over-time condition`);
  const cleansed = face === cleanseFace;
  return { cleansed, threatDelta: cleansed ? 0 : conditionStrength(conditionId, held) };
}

/** In the order they are resolved in. */
const AT_TURN_START = /** @type {const} */ (["doomed", "poisoned", "burning", "bleeding"]);

/**
 * How many d6 the start of a unit's turn needs.
 * @param {Record<string, Held>} conditions  Of the unit.
 */
export const turnStartDice = (conditions) =>
  AT_TURN_START.filter((id) => conditions[id] && DOT_CLEANSE_FACE[id]).length;

/**
 * What the conditions of a unit do at the start of its turn.
 * @param {Record<string, Held>} conditions
 * @param {number[]} faces  As many as `turnStartDice` says.
 * @returns {{ id: string, face: number|null, ended: boolean, threatGain: number }[]}  One for each that does something;
 *   `face` is null for one that does not roll.
 */
export function resolveTurnStart(conditions, faces) {
  const left = [...faces];
  return AT_TURN_START.filter((id) => conditions[id]).map((id) => {
    if (!DOT_CLEANSE_FACE[id]) {
      return { id, face: null, ended: false, threatGain: conditionStrength(id, conditions[id]) };
    }
    const face = left.shift();
    const { cleansed, threatDelta } = resolveDamageOverTime(id, face, conditions[id]);
    return { id, face, ended: cleansed, threatGain: threatDelta };
  });
}

/**
 * Charge cost of an action for a unit, including the hexed surcharge (which never applies to free actions).
 * @param {number|null} baseCost
 * @param {{ hexed?: Held }} [conditions]
 */
export function chargeCost(baseCost, { hexed = false } = {}) {
  const cost = Math.max(0, baseCost ?? 0);
  return cost > 0 ? cost + conditionStrength("hexed", hexed) : cost;
}
