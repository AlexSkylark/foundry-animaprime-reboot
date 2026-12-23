/**
 * What a script asks when its card is used, as plain values: what the templates of the dialog draw, and what an answer has
 * to be. No Foundry and no DOM in here. The GM's client checks the answer again and asks anew when it does not fit.
 *
 * @typedef {import("../net/scripted-action.mjs").Ask} Ask
 */
import { footOf } from "./question-foot.mjs";

const KEY = "ANIMAPRIME.Choice.";
/** Up to so many numbers each have a button of their own; of more, one is written. */
const MOST_TILES = 8;

/** "Choose 1 to 2", in words. */
function ruleOf({ kind, least, most }, say) {
  if (kind === "number") return say(`${KEY}Number`, { least, most });
  if (least === most) return say(`${KEY}Exactly.${least === 1 ? "one" : "other"}`, { count: least });
  return least ? say(`${KEY}Between`, { least, most }) : say(`${KEY}UpTo`, { most });
}

/**
 * @param {Ask} ask
 * @param {string} refusal  Why the last answer does not do, in words.
 * @param {(key: string, data?: object) => string} say
 */
export function choiceView(ask, refusal, say) {
  const { name, text, about, kind, options, least, most } = ask;
  const isNumber = kind === "number";
  const isWritten = isNumber && most - least >= MOST_TILES;
  const tiles = isNumber && !isWritten ? Array.from({ length: most - least + 1 }, (_, i) => least + i) : [];
  return {
    // Players do not know the name of a unit they do not see.
    head: {
      name,
      facts: about === null ? [] : [say(`${KEY}About`, { name: about || say("ANIMAPRIME.Card.Unknown") })],
    },
    body: {
      text,
      rule: ruleOf(ask, say),
      tiles,
      rows: options.map((option, i) => ({ value: i, name: option || say(`${KEY}Option`, { number: i + 1 }) })),
      isOne: isNumber || (least === 1 && most === 1),
      written: isWritten ? { least, most } : null,
    },
    refusal: { text: refusal },
    foot: footOf(say(`${KEY}Submit`), say),
  };
}

/**
 * @param {Ask} ask
 * @param {string[]} values  Of the fields.
 * @returns {number|number[]|null} null when it is none that the card offers
 */
export function readChoice({ kind, least, most }, values) {
  const numbers = values.filter((value) => value !== "").map(Number);
  const fits = (number) => Number.isInteger(number) && number >= least && number <= most;
  if (kind === "number") return numbers.length === 1 && fits(numbers[0]) ? numbers[0] : null;
  return fits(numbers.length) ? numbers : null;
}
