/**
 * The numbers and conditions of everybody in an action while it is worked out. Pure.
 *
 * @typedef {import("./action-checks.mjs").Being} Being
 *
 * @typedef {object} BeingChange
 * @property {string} id
 * @property {Record<string, any>} pools  The numbers that changed, and only those.
 * @property {string[]} ended             Conditions to take away.
 * @property {{ id: string, strength?: number, lasts?: import("../rules/durations.mjs").Lasts }[]} [given]  Conditions to give,
 *   once those are taken away; without `lasts` they have no end. Missing when none.
 * @property {true} [raised]              It is knocked out no longer: Foundry's defeat mark goes.
 * @property {true} [disarmed]            Its armed boost is lost: `boostsAfter` in boosts.mjs writes it.
 * @property {{ extra: number, lost: number, more: number }} [turns]  What `giveTurns` of rules/turn-order.mjs takes.
 *
 * @typedef {object} Entry
 * @property {Being} being                As it was.
 * @property {Record<string, any>} pools  As they are now.
 * @property {Record<string, true|number>} held  Its conditions, as they are now.
 * @property {Record<string, import("../rules/durations.mjs").Lasts|null>} [renewed]  How long the conditions last that a script
 *   gave, by id; null is without end. For each effect to be made anew, or its time would be lost.
 * @property {true} [raised]
 * @property {true} [disarmed]
 * @property {{ extra: number, lost: number, more: number }} [turns]
 */

/**
 * A being that is owner and target, or named by two tokens, is in here once, so every step sees what the one before left.
 * @param {(Being|null)[]} beings
 */
export function openLedger(beings) {
  /** @type {Map<string, Entry>} */
  const entries = new Map();
  for (const being of beings) {
    if (!being || entries.has(being.id)) continue;
    entries.set(being.id, { being, pools: { ...being.pools }, held: { ...being.conditions } });
  }
  return {
    /** For scripts, which change it directly (scripted-action.mjs). @param {string} id */
    entry: (id) => entries.get(id),

    pools: ({ id }) => entries.get(id).pools,

    /** Takes over new values. A pool the being does not have stays unknown. */
    change({ id }, next) {
      const { pools } = entries.get(id);
      for (const pool of Object.keys(pools)) if (Object.hasOwn(next, pool)) pools[pool] = next[pool];
    },

    end({ id }, conditions) {
      for (const condition of conditions) delete entries.get(id).held[condition];
    },

    /** @returns {BeingChange[]}  At most one for each being. */
    changes() {
      return [...entries.values()].flatMap(({ being, pools, held, renewed = {}, ...marks }) => {
        const changed = Object.entries(pools).filter(([pool, value]) => value !== being.pools[pool]);
        // Another strength or time is another effect.
        const isOther = (id) => held[id] !== being.conditions[id] || id in renewed;
        const ended = Object.keys(being.conditions).filter(isOther);
        const given = Object.keys(held)
          .filter(isOther)
          .map((id) => ({
            ...{ id, ...(held[id] !== true && { strength: held[id] }) },
            ...(renewed[id] && { lasts: renewed[id] }),
          }));
        if (!changed.length && !ended.length && !given.length && !Object.keys(marks).length) return [];
        return [{ id: being.id, pools: Object.fromEntries(changed), ended, ...(given.length && { given }), ...marks }];
      });
    },
  };
}
