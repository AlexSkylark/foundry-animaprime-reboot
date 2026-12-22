/** What the beginning and the end of a fight do to the pools of its units (rules-spec §8). */

/**
 * @param {{ type: string, actionDiceMax?: number, chargeDiceMax?: number }} unit  `type` is the actor's own.
 * @returns {Record<string, number>} the new values; what is missing stays as it is
 */
export function poolsAtStart({ type, actionDiceMax, chargeDiceMax }) {
  return {
    strikeDice: 0,
    threatDice: 0,
    ...(type === "character" && { actionDice: actionDiceMax }),
    ...(type === "vehicle" && { chargeDice: chargeDiceMax }),
  };
}

/** The new values, of the pools a unit has. `counter` is its number: what the GM calls it stays. */
export const POOLS_AT_END = /** @type {const} */ ({
  strikeDice: 0,
  chargeDice: 0,
  threatDice: 0,
  actionDice: 0,
  edgeDice: 0,
  guardDice: 0,
  counter: 0,
});
