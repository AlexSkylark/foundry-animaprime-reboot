/** What this user may see of the targets of an action, for `optionsOf` (action-options.mjs). */
import { findActingUnit, uuidOfUnit } from "../documents/units.mjs";
import { mayReadNumbers } from "./actor-view.mjs";

const VIDEO = /\.(m4v|mp4|ogv|webm)(\?|$)/i;

/** The picture by which players know a unit: its token's, not the portrait, which they may never have seen. */
function imageOf({ token, actor }) {
  const src = token?.texture?.src ?? actor?.img ?? "";
  return VIDEO.test(src) ? "" : src;
}

/** A unit as it is by now: it may have changed sides. @returns {import("../documents/units.mjs").Unit|null} null when it is gone */
const presentOf = (unit) => findActingUnit(uuidOfUnit(unit));

/** The same, and one that is gone as it was. @param {import("../documents/units.mjs").Unit} unit */
export const latestOf = (unit) => presentOf(unit) ?? unit;

/**
 * @param {import("../documents/units.mjs").Unit[]} units  The targets. Of one that is gone nobody can tell the side, so its
 *   numbers are secret.
 */
export const readerOf = (units) => ({
  isGM: game.user.isGM,
  known: units.map(presentOf).map((unit) => Boolean(unit) && mayReadNumbers(unit.actor)),
  images: units.map(latestOf).map(imageOf),
});
