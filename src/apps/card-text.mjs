/**
 * The text that a card's automation makes (src/scripting/text), as the windows show it: in the boxes of a card, unless
 * somebody writes their own, and in the script editor under "In words". Both draw this one view, so they say the same. A file of its own that only a GM's client loads. No Foundry and no DOM; words come through
 * `say(key, data)`.
 */
import { BLOCKS, SLOTS, slotOf } from "../scripting/registry.mjs";
import { composeCardText } from "../scripting/text/compose.mjs";

const KEY = "ANIMAPRIME.Item.Text.";
const FIELD = "ANIMAPRIME.Item.Field.";
/** The boxes of a card that the text goes into. */
export const BOXES = { effect: "system.effect", also: "system.additionalEffect" };

const list = (value) => (Array.isArray(value) ? value : [...(value ?? [])]);

/**
 * @typedef {object} TextCard  What of the card its text goes by, as it is typed and not as it is stored. The window of the
 *   card gives it to the script editor too, which reads only the first two.
 * @property {string} actionType
 * @property {string} [fires]         What sets the card off; "" when it is used by hand.
 * @property {boolean} [hasEffect]    Whether its type has the box "Effect" beside "Also".
 * @property {string} [targetSide]
 * @property {number} [targets]
 * @property {number} [cost]
 * @property {string[]} [actionTypes]
 */

/** @returns {import("../scripting/text/compose.mjs").Card} */
function cardOf(script, card) {
  const { actionType: type, fires = "", hasEffect = false, targetSide = "any", targets, cost, actionTypes } = card;
  return {
    ...{ type, script, hasEffect, fires, targetSide },
    ...{ targets: Number(targets) || 0, cost: Number(cost) || 0, actionTypes: list(actionTypes) },
  };
}

/** Whether there is anything to say. */
export const hasBlocks = (script) => Object.keys(SLOTS).some((id) => list(script?.[id]).length > 0);

/**
 * @typedef {object} BoxView
 * @property {"effect"|"also"} id
 * @property {string} path       Of the field the text is for.
 * @property {string} label      Of that field.
 * @property {string} text       "" when the automation gives this box nothing.
 * @property {string[]} leftOut  A line for each block that the text cannot say, with the reason.
 *
 * @typedef {object} TextView
 * @property {boolean} isFaulty  The script has a problem: such a card has no text.
 * @property {string} first      The path of the box that is read first.
 * @property {BoxView[]} boxes
 * @property {string} folded     Requirements that the text says in another way, as a sentence. "" for none.
 */

/** A word that is missing is a mistake of ours, told in the console: the window of the card goes on without the text. */
function written(card, say) {
  try {
    return composeCardText(card, say);
  } catch (error) {
    console.error(error);
    return undefined;
  }
}

/**
 * @param {import("../scripting/registry.mjs").Script} script
 * @param {TextCard} card
 * @param {(key: string, data?: object) => string} say
 * @returns {TextView|null}  Null for a card without automation, and for one whose text could not be made.
 */
export function textView(script, card, say) {
  const { actionType: type, hasEffect } = card;
  if (!hasBlocks(script)) return null;
  const first = hasEffect ? BOXES.effect : BOXES.also;
  const made = written(cardOf(script, card), say);
  if (made === undefined) return null;
  if (!made) return { isFaulty: true, first, boxes: [], folded: "" };
  const line = ({ slot, index, type: block, reason }) => {
    const place = say(slotOf(slot, script, { actionType: type }).label);
    const data = { place, number: index + 1, label: say(BLOCKS[block].label) };
    return say(`${KEY}LeftOut`, {
      place: say("ANIMAPRIME.Action.ScriptPlace", data),
      reason: say(`ANIMAPRIME.CardText.Untold.${reason}`),
    });
  };
  const boxes = made.boxes.map(({ id, text, untold }) => {
    const label = say(FIELD + BOXES[id].split(".").at(-1));
    return { id, path: BOXES[id], label, text, leftOut: untold.map(line) };
  });
  return { isFaulty: false, first, boxes, folded: made.folded };
}

/** The text for a box: "" when the automation gives it nothing, null when there is no saying. @param {TextView|null} view */
export const textFor = (view, path) =>
  !view || view.isFaulty ? null : (view.boxes.find((one) => one.path === path)?.text ?? "");

/**
 * Whether a box holds words of somebody's own. While nobody has said so, whatever stands there that is not what the
 * automation makes: no text that somebody wrote is replaced without being asked.
 * @param {boolean|null|undefined} said  `system.ownText` of the box.
 * @param {string} held                  What the box holds.
 * @param {string|null} made             The text of the automation as it is stored.
 */
export const isOwnText = (said, held, made) => said ?? (held.trim() !== "" && held.trim() !== made);

/**
 * What stands below one box of the card.
 * @param {TextView|null} view
 * @param {string} path           Of the box.
 * @param {{ isOwn: boolean, typed: string, hasKept: boolean }} box  Whether it holds somebody's own words, and which; and
 *   whether words of their own that the automation replaced can be put back.
 * @param {(key: string, data?: object) => string} say
 * @returns {{ label: string, text: string, note: string, leftOut: string[], canOwn: boolean, canFollow: boolean,
 *   canUndo: boolean, isShown: boolean }}
 */
export function proposalView(view, path, { isOwn, typed, hasKept }, say) {
  const isShown = Boolean(view) && Object.values(BOXES).includes(path);
  const text = textFor(view, path);
  const note = !view ? "" : view.isFaulty ? "Faulty" : !text ? "Nothing" : isOwn && typed.trim() === text ? "Same" : "";
  return {
    ...{ isShown, canOwn: !isOwn, canFollow: isOwn, canUndo: !isOwn && hasKept },
    label: say(`${KEY}${isOwn ? "Own" : "Automatic"}`),
    text: isOwn && !note ? text : "",
    note: note && say(`${KEY}${note}`),
    leftOut: view?.boxes.find((one) => one.path === path)?.leftOut ?? [],
  };
}
