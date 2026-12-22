/**
 * What making a roll uses up (rules-spec §4, step 3). It is paid when the roll is made, not when its result is applied, so
 * the same dice are never in two rolls at once.
 *
 * Pools go in as they are at that moment, by their field name in the data. Only those the unit has come out. The charge is
 * paid earlier: see `chargeCost`. Supported ends now too, but conditions are no pools: whoever makes the roll removes it.
 */

/**
 * The owner's pools once its maneuver, strike or achievement is rolled. All its edge dice are gone, unless it hampers a
 * goal: there they are not rolled (Q38).
 * @template {object} T
 * @param {T} pools
 * @param {{ strikeDice?: number, focusDice?: number, hampering?: boolean }} [roll]  Dice chosen, all targets together.
 * @returns {T}  A copy.
 */
export function ownerAfterRoll(pools, { strikeDice = 0, focusDice = 0, hampering = false } = {}) {
  const spent = { strikeDice, actionDice: focusDice, edgeDice: hampering ? 0 : Infinity };
  const left = { ...pools };
  for (const [pool, dice] of Object.entries(spent)) {
    if (Object.hasOwn(pools, pool)) left[pool] = Math.max(0, pools[pool] - dice);
  }
  return left;
}

/**
 * The pools of a target once a strike against it is rolled: its guard dice are gone, however many were of use. Each target
 * spends its own.
 * @template {object} T
 * @param {T} pools
 * @returns {T}  A copy.
 */
export function targetAfterRoll(pools) {
  return Object.hasOwn(pools, "guardDice") ? { ...pools, guardDice: 0 } : { ...pools };
}
