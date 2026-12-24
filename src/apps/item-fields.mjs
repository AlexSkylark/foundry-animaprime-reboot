/**
 * Which fields the window of an item has, for every type at once: a row shows what the model has, so a card of any type is
 * edited in the same window. No Foundry and no DOM in here; words come through `say(key, data)`.
 *
 * `as` says how a field is drawn: "long" text of several lines, "tick", "faces" for the table of gains. Without it, a field
 * with choices is a list, one with several of them a list of ticks, and everything else is written by hand.
 */
import { ACTION_TYPES } from "../config/constants.mjs";
import { GAIN } from "../rules/maneuver.mjs";
import { traitLevel } from "./components.mjs";

const KEY = "ANIMAPRIME.Item.";

const ROWS = [
  [{ path: "name", isWide: true }, { path: "system.cost" }, { path: "system.rating" }],
  [{ path: "system.trigger", as: "long" }],
  [{ path: "system.actionTypes", hasHint: true }],
  [{ path: "system.description", as: "long" }],
  [{ path: "system.effect", as: "long", isComposed: true }],
  [{ path: "system.additionalEffect", as: "long", isComposed: true }],
  [
    { path: "system.roll", hasHint: true },
    { path: "system.sdl", isWide: true },
    { path: "system.targets", hasHint: true },
  ],
  [{ path: "system.gain", as: "faces" }],
  [{ path: "system.targetSide", hasHint: true }, { path: "system.range" }, { path: "system.damage" }],
  [{ path: "system.key", hasHint: true }],
  [{ path: "system.useLimit.times", hasHint: true }, { path: "system.useLimit.per" }],
  [{ path: "system.basic", as: "tick" }],
  [{ path: "system.raisesFallen", as: "tick", isForGM: true }],
];

/** What the table leaves out, and why. A test wants every field of the models in one of the two. */
export const NOT_IN_ROWS = {
  "system.basicManeuver": "shown to the GM, never offered: only the cards of the basic packs have it",
  "system.script": "the tab for the automation (WP-042)",
  "system.fires": "the same tab, above the script: see `firesField`",
  "system.scriptValidations": "old scripts, turned into `script` by WP-053",
  "system.scriptBeforeResolve": "the same",
  "system.scriptAfterResolve": "the same",
  "system.costing": "the tab for the cost",
  "system.ownCost": "said by typing a cost, or by the button below it",
  "system.ownText.effect": "the buttons below the box: see card-text.mjs",
  "system.ownText.additionalEffect": "the same",
};

/** Every path the table can show. */
export const PATHS = ROWS.flat().map(({ path }) => path);

const nameOf = (path) => path.split(".").at(-1);

/** The choices of a field, `{ value, label }`. Foundry allows a list or an object. */
function optionsOf(choices, say) {
  if (Array.isArray(choices)) return choices.map((type) => ({ value: type, label: say(`TYPES.Item.${type}`) }));
  return Object.entries(choices).map(([value, label]) => ({ value, label: say(label) }));
}

/**
 * @typedef {object} FieldView
 * @property {string} path     Names the field in the page and in the draft.
 * @property {string} id       Ends the ids of its elements.
 * @property {string} label
 * @property {string} hint     "" when the label says enough.
 * @property {boolean} isWide
 * @property {{ [kind: string]: true }} is  One of long, tick, faces, choice, set, number, text.
 * @property {boolean} hasProposal  A text of the automation may stand below it, for the GM: see card-text.mjs.
 * @property {boolean} isPriced    The recommended cost may stand in it, for the GM: see card-cost.mjs.
 * @property {{ value: string, label: string }[]} [options]
 * @property {number[]} [faces]
 * @property {number} [least]  Of a number.
 */

/**
 * @param {(path: string) => object|undefined} fieldAt  The field of the model.
 * @param {boolean} isGM
 * @param {(key: string, data?: object) => string} say
 * @param {string} [type]  Of the item. A trait has a level where a resistance has a rating.
 * @returns {{ fields: FieldView[] }[]}
 */
export function fieldRows(fieldAt, isGM, say, type) {
  return ROWS.map((row) => ({
    fields: row
      .filter(({ path, isForGM }) => fieldAt(path) && (isGM || !isForGM))
      .map((one) => ({
        ...viewOf(one, fieldAt(one.path), say),
        hasProposal: isGM && Boolean(one.isComposed),
        isPriced: isGM && one.path === "system.cost",
      }))
      .map((view) =>
        type === "skill" && view.id === "rating"
          ? { ...view, label: say(`${KEY}Field.level`), hint: say(`${KEY}Hint.level`), least: 1 }
          : view,
      ),
  })).filter(({ fields }) => fields.length);
}

/** @returns {FieldView} */
function viewOf({ path, as, isWide = false, hasHint = false }, { choices, element, integer, min }, say) {
  const id = nameOf(path);
  const kind = as ?? (element ? "set" : choices ? "choice" : integer ? "number" : "text");
  const hint = hasHint ? say(`${KEY}Hint.${id}`) : "";
  const listed = element?.choices ?? choices;
  return {
    ...{ path, id, isWide, hint, label: say(`${KEY}Field.${id}`), is: { [kind]: true } },
    ...(kind === "number" && { least: min ?? 0 }),
    ...(kind === "faces" && { faces: [1, 2, 3, 4, 5, 6] }),
    ...((kind === "set" || kind === "choice") && { options: optionsOf(listed, say) }),
  };
}

/**
 * What sets a card off that fires by itself, for the tab of its script. Null for a card that cannot.
 * @returns {FieldView|null}
 */
export function firesField(fieldAt, say) {
  const path = "system.fires";
  const field = fieldAt(path);
  if (!field) return null;
  const view = viewOf({ path, hasHint: true }, field, say);
  return { ...view, options: [{ value: "", label: say(`${KEY}ByHand`) }, ...view.options] };
}

const GAINS = [GAIN.FAIL, GAIN.STRIKE, GAIN.CHARGE];
const GAIN_WORDS = ["nothing", "strike", "charge"];

/** What a click on a face makes of it: nothing, strike, charge, and from the start. */
export const nextGain = (gain) => GAINS[(GAINS.indexOf(gain) + 1) % GAINS.length];

/** How one face of the table looks and what it is called. */
export function faceView(face, gain, say) {
  const word = GAIN_WORDS[GAINS.indexOf(gain)] ?? GAIN_WORDS[0];
  const text = say(`${KEY}Gain.${word}`);
  return { gain: word, text, label: say(`${KEY}Face`, { face, gain: text }) };
}

/**
 * What the card itself does not say, for who may not change it. Traits and resistances have no card and say it all here.
 * @param {string} type
 * @param {object} system  As it is stored.
 * @returns {{ label: string, text: string }[]}
 */
export function factsOf(type, { rating, basic, key, useLimit }, say) {
  const label = (id) => say(`${KEY}Field.${id}`);
  if (type === "skill") return [{ label: label("level"), text: traitLevel(rating) }];
  if (!ACTION_TYPES.includes(type)) return [{ label: label("rating"), text: String(rating) }];
  const per = useLimit?.times && say(`ANIMAPRIME.UseLimit.${useLimit.per}`);
  return [
    ...(key ? [{ label: label("key"), text: key }] : []),
    ...(per ? [{ label: label("times"), text: say(`${KEY}Times`, { times: useLimit.times, per }) }] : []),
    ...(basic ? [{ label: "", text: say(`${KEY}IsBasic`) }] : []),
  ];
}
