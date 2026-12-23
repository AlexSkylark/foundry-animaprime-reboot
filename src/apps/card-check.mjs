/** Why a card cannot be used now, to show it on the card. The same checks as before the dialog, see play.mjs. */
import { actingUnitOf } from "../documents/units.mjs";
import { checkAction } from "../net/action-checks.mjs";
import { describeBeing, describeCard } from "../net/beings.mjs";
import { mayActNow } from "../net/turn-gate.mjs";

/** @typedef {import("../net/action-checks.mjs").Notice} Notice */

/**
 * Two things are left for the click. Targets, because they are marked after the card was read. And that there is no fight:
 * then no card can be used, and marking all of them would tell nothing and hide the colours by which they are known.
 */
const isForTheClick = ({ key }) => key === "ANIMAPRIME.Turn.NoFight" || key.startsWith("ANIMAPRIME.Target.");

/**
 * @param {Actor} actor
 * @returns {(item: Item) => Notice|null}  For one drawing: it reads the unit once, for all its cards.
 */
export function cardCheck(actor) {
  const unit = actingUnitOf(actor);
  // A card that fires by itself is used by nobody, wherever it is.
  if (!unit) return (item) => (item.system.fires ? mayActNow(unit, item) : null);
  const owner = describeBeing(unit);
  return (item) => {
    const refused = mayActNow(unit, item) ?? checkAction({ card: describeCard(item), owner, targets: [] });
    return refused && !isForTheClick(refused) ? refused : null;
  };
}
