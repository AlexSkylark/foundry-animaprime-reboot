/**
 * What being struck does to the pools of the unit that is struck (rules-spec §4, Q3, Q37).
 * The strike pipeline and the scripts both take it from here.
 *
 * Pools go in as they are at that moment, with everything already spent or gained in the same action, and come out as
 * they are afterwards. So nothing spent earlier may be subtracted from the result, and nothing gained later is lost.
 *
 * A wound also removes every condition of the unit. Conditions are no pools: whoever applies the wound removes them.
 */

/**
 * A wound, whatever caused it, takes all momentum from the unit that suffers it: threat, strike dice, counter, edge dice
 * and guard dice. Charge, focus and rerolls stay. The number of wounds makes no difference.
 *
 * All five are always in the answer: write only what the unit has. The counter is stored as `counter.value`.
 *
 * @template {object} T
 * @param {T} pools  The wounded unit's pools, by their field name in the data; `counter` is the number alone.
 * @returns {T & { threatDice: 0, strikeDice: 0, counter: 0, edgeDice: 0, guardDice: 0 }}  A copy.
 */
export function poolsAfterWound(pools) {
  return { ...pools, threatDice: 0, strikeDice: 0, counter: 0, edgeDice: 0, guardDice: 0 };
}

/**
 * The target's pools once a strike is applied: a hit is a wound, anything else may raise its threat.
 *
 * @template {{ threatDice: number }} T
 * @param {T} pools
 * @param {{ hit: boolean, threatGain: number }} outcome  From `resolveStrike`.
 * @returns {T}  A copy.
 */
export function poolsAfterStrike(pools, { hit, threatGain }) {
  return hit ? poolsAfterWound(pools) : { ...pools, threatDice: pools.threatDice + threatGain };
}

/**
 * The wounds a unit has after taking more. They stop at its maximum; what is above it already stays.
 * @param {{ wounds: number, maxWounds: number }} unit
 * @param {number} taken  May be `Infinity`, see `resolveStrike`.
 */
export function addWounds({ wounds, maxWounds }, taken) {
  return Math.max(wounds, Math.min(maxWounds, wounds + taken));
}
