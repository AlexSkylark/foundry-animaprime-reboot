/**
 * Cards that fire by themselves (rules-spec §7): whose cards an event sets off, and where a chain of them ends.
 *
 * @typedef {"turnStart"|"roundEnd"|"struck"|"wounded"|"defeated"} Happening
 *
 * @typedef {object} Event       Something that has happened in a fight.
 * @property {Happening} id      `defeated` is knocked out by wounds.
 * @property {string|null} unit  To whom. Null for the end of a round.
 * @property {string} [side]     Its side.
 * @property {string|null} cause  The unit that did it, if any did.
 * @property {number} wounds     Those it took in this.
 *
 * @typedef {object} State       A unit at one moment.
 * @property {string} id
 * @property {string} side
 * @property {number} wounds
 * @property {boolean} isFallen
 */
import { TRIGGERS } from "./triggers.mjs";

/**
 * Most cards that one step or card sets off through other cards. Those it sets off itself do not count: their number is that
 * of the units and cards there are. No limit of balance: it ends a chain that would go on for ever.
 */
export const MOST_CHAINED = 20;

/**
 * Whether an event sets off a card. A unit that is knocked out does nothing, but for what it does as it falls.
 * @param {string} trigger  Of the card.
 * @param {Event} event
 * @param {State} bearer    Whose card it is, as it is now.
 */
export function isSetOff(trigger, event, bearer) {
  const { on, whose } = TRIGGERS.find(({ id }) => id === trigger) ?? {};
  if (on !== event.id || (bearer.isFallen && trigger !== "defeated")) return false;
  if (whose === "own") return bearer.id === event.unit;
  return whose === "any" || (bearer.id !== event.unit && bearer.side === event.side);
}

/**
 * What the wounds between two moments were, unit by unit.
 * @param {State[]} before
 * @param {State[]} after     The same units in the same order.
 * @param {string|null} cause
 * @returns {Event[]}
 */
export function woundsBetween(before, after, cause) {
  return after.flatMap(({ id: unit, side, wounds: now, isFallen }, i) => {
    const wounds = now - before[i].wounds;
    const about = { unit, side, cause, wounds };
    // Who has no wounds to take has none, and a mark of the GM is no event of the fight.
    if (!(wounds > 0)) return [];
    return [{ id: "wounded", ...about }, ...(isFallen && !before[i].isFallen ? [{ id: "defeated", ...about }] : [])];
  });
}
