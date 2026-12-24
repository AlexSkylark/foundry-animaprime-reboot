/** What a GM may change on a card for one use, for the window that asks and for the query that writes it. Pure. */
import { ONCE, gainCode } from "../documents/once.mjs";
import { parseRollNotation } from "../rules/dice.mjs";
import { TARGET_SIDES } from "../rules/targets.mjs";

/** 99 targets are all of them. More than that of anything is a slip of the keyboard. */
export const MOST = 99;

const isNumber = (least) => (value) => Number.isInteger(value) && value >= least && value <= MOST;
const isRoll = (value) => {
  try {
    const { dice, modifier } = parseRollNotation(value);
    return typeof value === "string" && dice <= MOST && Math.abs(modifier) <= MOST;
  } catch {
    return false;
  }
};

/** The least of each number: a card without a target is none. */
export const leastOf = (key) => (key === "targets" ? 1 : 0);

export const RANGES = ["short", "long"];

/** What each of the words may be. */
const FITS = {
  roll: isRoll,
  damage: (value) => typeof value === "string" && value.trim() === value && value.length <= 200,
  range: (value) => RANGES.includes(value),
  targetSide: (value) => TARGET_SIDES.includes(value),
  gain: (value) => /^[012]{6}$/.test(value),
  raisesFallen: (value) => typeof value === "boolean",
};

/** What stands on the card, in the form of a change. */
export const valueOn = (system, key) => (key === "gain" ? system.gain && gainCode(system.gain) : system[key]);

/**
 * What this card has of it. A boost has only a cost; and a card that is aimed at no unit, so without a side, reaches nobody
 * who is knocked out.
 */
export const changeable = (system) =>
  ONCE.filter((key) => system[key === "raisesFallen" ? "targetSide" : key] !== undefined);

/**
 * @param {object} system  Of the card, as it is stored.
 * @param {object} asked   Value by the name of the field.
 * @returns {{ change: import("../documents/once.mjs").Change, wrong: string[] }}  `change` leaves out what is as on the
 *   card, `wrong` names the fields that make no sense.
 */
export function readChange(system, asked) {
  const keys = changeable(system).filter((key) => (asked[key] ?? null) !== null);
  const wrong = keys.filter((key) => !(FITS[key] ?? isNumber(leastOf(key)))(asked[key]));
  const isOther = (key) => !wrong.includes(key) && asked[key] !== valueOn(system, key);
  return { change: Object.fromEntries(keys.filter(isOther).map((key) => [key, asked[key]])), wrong };
}
