/** The conditions of a unit whose time is over, or shorter by a turn or round, as writes. GM's client only. */
import { SYSTEM_ID } from "../config/constants.mjs";
import { readLasts } from "../rules/durations.mjs";

/**
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {(lasts: import("../rules/durations.mjs").Lasts) => import("../rules/durations.mjs").Lasts|null} count
 * @param {{ changes: object[], others: object[] }} writes  Of the same step. What they change or delete already is new, or
 *   gone, and does not count.
 * @returns {{ changes: { document: Document, update: object }[], others: object[] }}  For `applyChanges`.
 */
export function countDown({ actor }, count, writes) {
  const isTouched = (effect) =>
    writes.changes.some(({ document }) => document === effect) ||
    writes.others.some(({ action, parent, ids }) => action === "delete" && parent === actor && ids.includes(effect.id));
  const [changes, ids] = [[], []];
  for (const effect of actor.effects) {
    const { active, statuses, flags } = effect;
    const lasts = active ? readLasts({ statuses, lasts: flags[SYSTEM_ID]?.lasts }) : null;
    const next = lasts && count(lasts);
    if (next === lasts || isTouched(effect)) continue;
    if (next) changes.push({ document: effect, update: { [`flags.${SYSTEM_ID}.lasts`]: next } });
    else ids.push(effect.id);
  }
  return {
    changes,
    others: ids.length ? [{ action: "delete", documentName: "ActiveEffect", parent: actor, ids }] : [],
  };
}
