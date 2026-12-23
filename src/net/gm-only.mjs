/**
 * Asked on the GM's client before it goes by a value that only a GM may write (src/documents/trust.mjs), since then it would
 * do a player's bidding with a GM's rights: refuses, and tells the GM.
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { inDoubt } from "../documents/trust.mjs";
import { QueryRefusal } from "./queries.mjs";

/** The hook that says that a document is in doubt, on the page of the GM who was to use it. */
export const IN_DOUBT = `${SYSTEM_ID}.inDoubt`;

/**
 * May the GM's client go by what this document says? If not, the GM is told.
 * @param {Actor|Item} document
 * @param {{ field?: string, isAsked?: boolean }} [options]  Only one field of it, and whether somebody asked for this. If
 *   nobody did, a GM who has put the question off is not asked again about the same values.
 */
export function isTrusted(document, { field, isAsked = false } = {}) {
  if (!inDoubt(document, field).length) return true;
  Hooks.callAll(IN_DOUBT, document, isAsked);
  return false;
}

/**
 * Refuses a request that would go by what only a GM may write, but a player may have.
 * @param {Actor|Item} document
 * @param {string} [field]  Only this one.
 */
export function requireTrusted(document, field) {
  if (!isTrusted(document, { field, isAsked: true }))
    throw new QueryRefusal("ANIMAPRIME.GMOnly.Refused", { name: document.name });
}

/**
 * The same for the cards of an action.
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item} item
 * @param {{ item: string }|null} [boost]  The boost it is used with, armed or as a card in the chat names it.
 */
export function requireTrustedCards(unit, item, boost) {
  for (const card of unit.actor.items) if ([item.uuid, boost?.item].includes(card.uuid)) requireTrusted(card);
}
