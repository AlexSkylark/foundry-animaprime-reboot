/** What this user may see of the targets of an action, for `optionsOf` (action-options.mjs). */
import { mayReadNumbers } from "./actor-view.mjs";

const VIDEO = /\.(m4v|mp4|ogv|webm)(\?|$)/i;

/** The picture by which players know a unit: its token's, not the portrait, which they may never have seen. */
function imageOf({ token, actor }) {
  const src = token?.texture?.src ?? actor?.img ?? "";
  return VIDEO.test(src) ? "" : src;
}

/** @param {import("../documents/units.mjs").Unit[]} units  The targets. */
export const readerOf = (units) => ({
  isGM: game.user.isGM,
  known: units.map(({ actor }) => mayReadNumbers(actor)),
  images: units.map(imageOf),
});
