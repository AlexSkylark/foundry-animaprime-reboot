/**
 * Every block, value and test a script may hold (ADR-0005), described as data. Validation, the interpreter and the
 * editor all read this. How the format evolves is in README.md: an id in here never changes its meaning.
 */
import { ACTION_TYPES, ACTOR_TYPES } from "../config/constants.mjs";
import { CONDITIONS } from "../rules/conditions.mjs";

/**
 * @typedef {"requirements"|"before"|"after"} Slot
 * @typedef {{ type: string, [field: string]: unknown }} Node  A block, value or test; `type` is its id in the registry.
 * @typedef {{ version: 1, requirements?: Node[], before?: Node[], after?: Node[] }} Script
 *
 * @typedef {object} Option       One choice of a `choice` field.
 * @property {string} id          What is stored.
 * @property {string} label       Localization key.
 * @property {string[]} [actionTypes]  Offered only on these action cards.
 *
 * @typedef {object} Field
 * @property {string} name        The property that holds it.
 * @property {"choice"|"number"|"text"|"value"|"test"|"tests"|"blocks"|"branches"} kind
 *   `value` and `test` hold one node, `tests` and `blocks` a list of nodes, `branches` a list of records with the
 *   fields in `fields`. `tests` and `branches` may not be empty.
 * @property {string} label       Localization key.
 * @property {boolean} [optional] May be missing, which means the same as `initial`. Readers never notice: `completeBlocks`.
 * @property {unknown} [initial]  What it holds in a new node. Without it, the default of its kind: see `defaultOf`.
 * @property {string} [clause]    Localization key of what the sentence of its node goes on with, unless the field is empty.
 * @property {Option[]} [options] For `choice`. The first one offered is the default.
 * @property {Field[]} [fields]   For `branches`.
 *
 * @typedef {object} Entry
 * @property {string} id
 * @property {string} label       Localization key of its name.
 * @property {string} summary     Localization key of the sentence it reads as; `{field}` stands for each field. See summarize.mjs.
 * @property {string} [join]      Localization key that puts two of its `tests`, `{left}` and `{right}`, together.
 * @property {Field[]} fields     In reading order.
 * @property {Slot[]} [slots]     Slots it may stand in; all when missing.
 * @property {string[]} [actionTypes]  Action cards it makes sense for; all when missing.
 */

/** A bigger script is refused by validation; a longer run is stopped by the interpreter, with no change made. */
export const LIMITS = {
  /** Blocks, values and tests inside one another. */
  depth: 12,
  /** Blocks, values and tests in the whole script. */
  size: 200,
  /** A number typed in, either sign. */
  number: 999,
  /** Characters in a text. */
  text: 500,
  /** Times one `repeat` goes round. */
  repeats: 100,
  /** Blocks executed and rounds of loops in one run. */
  steps: 1000,
  /** Bonus dice one script gives one roll. */
  dice: 99,
  /** Any calculated number, either sign. */
  result: 999_999,
};

const KEY = "ANIMAPRIME.Script.";
const options = (group, ids) => ids.map((id) => ({ id, label: `${KEY}${group}.${id}` }));

/* -------------------------------------------- */
/*  Choices                                     */
/* -------------------------------------------- */

/**
 * Numbers of a unit. `path` is where it is stored under `system`; a script may change those marked `pool`.
 * @type {(Option & { path: string, pool?: boolean })[]}
 */
export const STATS = [
  { id: "strike", path: "strikeDice", pool: true },
  { id: "charge", path: "chargeDice", pool: true },
  { id: "threat", path: "threatDice", pool: true },
  { id: "focus", path: "actionDice", pool: true },
  { id: "progress", path: "progressDice", pool: true },
  { id: "focusMax", path: "actionDiceMax" },
  { id: "difficulty", path: "difficulty" },
  { id: "defense", path: "defense" },
  { id: "wounds", path: "health.value" },
  { id: "woundsMax", path: "health.max" },
].map((stat) => ({ ...stat, label: `${KEY}Stat.${stat.id}` }));

/** Numbers of a roll. `path` is its name in the outcome of src/rules. */
export const ROLL_NUMBERS = [
  { id: "successes", path: "successes", actionTypes: ["strike", "achievement"] },
  { id: "wounds", path: "wounds", actionTypes: ["strike"] },
  { id: "progress", path: "progressDelta", actionTypes: ["achievement"] },
  { id: "strike", path: "strike", actionTypes: ["maneuver"] },
  { id: "charge", path: "charge", actionTypes: ["maneuver"] },
].map((number) => ({ ...number, label: `${KEY}RollNumber.${number.id}` }));

/** Yes-or-no results of a roll. */
export const ROLL_RESULTS = [
  { id: "hit", path: "hit", actionTypes: ["strike"] },
  { id: "completed", path: "completed", actionTypes: ["achievement"] },
].map((result) => ({ ...result, label: `${KEY}RollResult.${result.id}` }));

const WHO = options("Who", ["self", "target"]);
const CONDITION_OPTIONS = CONDITIONS.map(({ id }) => ({ id, label: `ANIMAPRIME.Condition.${id}` }));
const ACTOR_TYPE_OPTIONS = ACTOR_TYPES.map((id) => ({ id, label: `TYPES.Actor.${id}` }));

/* -------------------------------------------- */
/*  Fields                                      */
/* -------------------------------------------- */

const field = (kind, name, more = {}) => ({ name, kind, label: `${KEY}Field.${name}`, ...more });
const choice = (name, list) => field("choice", name, { options: list });
const who = choice("who", WHO);

/**
 * What a field holds in a new node, and what a missing optional field means. A fresh object each time.
 * @param {Field} field
 * @param {{ slot?: Slot, actionType?: string }} [place]  Narrows the choices, as in `isOffered`.
 */
export function defaultOf({ kind, options, fields, initial }, place = {}) {
  if (initial !== undefined) return structuredClone(initial);
  switch (kind) {
    case "choice":
      return options.find((option) => isOffered(option, place)).id;
    case "number":
      return 1;
    case "text":
      return "";
    case "value":
      return createNode(VALUES.number);
    case "test":
      return createNode(TESTS.compare);
    case "tests":
      return [createNode(TESTS.compare)];
    case "blocks":
      return [];
    case "branches":
      return [defaultsOf(fields, place)];
  }
}

const defaultsOf = (fields, place) => Object.fromEntries(fields.map((each) => [each.name, defaultOf(each, place)]));

/**
 * A new node of an entry, valid as it is wherever the entry is offered.
 * @param {Entry} entry
 * @param {{ slot?: Slot, actionType?: string }} [place]
 * @returns {Node}
 */
export const createNode = (entry, place) => ({ type: entry.id, ...defaultsOf(entry.fields, place) });

/**
 * A copy of valid blocks in which no optional field is missing, so that whoever reads them need not care.
 * @param {Node[]} blocks
 * @param {{ slot?: Slot, actionType?: string }} [place]
 * @returns {Node[]}
 */
export const completeBlocks = (blocks, place) => blocks.map((block) => completeNode(BLOCKS, block, place));

const completeNode = (entries, node, place) => ({
  type: node.type,
  ...completeFields(entries[node.type].fields, node, place),
});

const completeFields = (fields, record, place) =>
  Object.fromEntries(
    fields.map((field) => {
      const value = Object.hasOwn(record, field.name) ? record[field.name] : defaultOf(field, place);
      return [field.name, completeField(field, value, place)];
    }),
  );

function completeField({ kind, fields }, value, place) {
  switch (kind) {
    case "value":
      return completeNode(VALUES, value, place);
    case "test":
      return completeNode(TESTS, value, place);
    case "tests":
      return value.map((test) => completeNode(TESTS, test, place));
    case "blocks":
      return completeBlocks(value, place);
    case "branches":
      return value.map((branch) => completeFields(fields, branch, place));
    default:
      return value;
  }
}

/** @returns {Script} */
export const emptyScript = () => ({ version: 1, requirements: [], before: [], after: [] });

/* -------------------------------------------- */
/*  Slots, blocks, values and tests             */
/* -------------------------------------------- */

const ROLLED = ["maneuver", "strike", "achievement"];

/** @type {Record<Slot, { id: string, label: string, actionTypes?: string[] }>} */
export const SLOTS = describe("Slot", {
  requirements: {},
  /** A boost's runs with the roll of the action it boosts. */
  before: { actionTypes: ["strike", "achievement", "boost"] },
  after: { actionTypes: ACTION_TYPES.filter((type) => type !== "boost") },
});

/** @type {Record<string, Entry>} */
export const BLOCKS = describe("Block", {
  /* Control flow */
  if: {
    fields: [
      field("branches", "branches", { fields: [field("test", "test"), field("blocks", "blocks")] }),
      field("blocks", "else", { optional: true, clause: `${KEY}Block.if.else` }),
    ],
  },
  forEachTarget: { fields: [field("blocks", "blocks")] },
  repeat: { slots: ["before", "after"], fields: [field("value", "times"), field("blocks", "blocks")] },
  stop: { fields: [] },

  /* Operations */
  require: {
    slots: ["requirements"],
    fields: [
      field("test", "test"),
      field("text", "message", { optional: true, clause: `${KEY}Block.require.message` }),
    ],
  },
  changePool: {
    slots: ["before", "after"],
    fields: [
      who,
      choice("change", options("PoolChange", ["add", "remove", "set"])),
      field("value", "amount"),
      choice(
        "pool",
        STATS.filter(({ pool }) => pool),
      ),
    ],
  },
  addDice: { slots: ["before"], fields: [field("value", "amount")] },
  changeCondition: {
    slots: ["before", "after"],
    fields: [
      who,
      choice("change", options("ConditionChange", ["add", "remove"])),
      choice("condition", CONDITION_OPTIONS),
    ],
  },
  note: { slots: ["before", "after"], fields: [field("text", "text", { clause: `${KEY}Block.note.text` })] },
});

/** @type {Record<string, Entry>} */
export const VALUES = describe("Value", {
  number: { fields: [field("number", "number")] },
  stat: { fields: [who, choice("stat", STATS)] },
  targetCount: { fields: [] },
  roll: { slots: ["after"], actionTypes: ROLLED, fields: [choice("result", ROLL_NUMBERS)] },
  math: {
    fields: [
      field("value", "left"),
      choice("operator", options("Math", ["add", "subtract", "multiply"])),
      field("value", "right"),
    ],
  },
});

/** @type {Record<string, Entry>} */
export const TESTS = describe("Test", {
  compare: {
    fields: [
      field("value", "left"),
      choice("operator", options("Compare", ["equal", "notEqual", "atLeast", "atMost", "more", "less"])),
      field("value", "right"),
    ],
  },
  hasCondition: { fields: [who, choice("condition", CONDITION_OPTIONS)] },
  isType: { fields: [who, choice("actorType", ACTOR_TYPE_OPTIONS)] },
  roll: { slots: ["after"], actionTypes: ["strike", "achievement"], fields: [choice("result", ROLL_RESULTS)] },
  all: { join: `${KEY}Test.all.join`, fields: [field("tests", "tests")] },
  any: { join: `${KEY}Test.any.join`, fields: [field("tests", "tests")] },
  not: { fields: [field("test", "test")] },
});

/** Localization keys that put sentences together. See summarize.mjs. */
export const PHRASES = Object.fromEntries(
  ["nothing", "sequence", "group", "branch", "nextBranch"].map((id) => [id, `${KEY}Phrase.${id}`]),
);

function describe(group, entries) {
  return Object.fromEntries(
    Object.entries(entries).map(([id, entry]) => {
      const key = `${KEY}${group}.${id}`;
      return [id, { id, label: `${key}.label`, summary: `${key}.summary`, ...entry }];
    }),
  );
}

/**
 * Whether an entry, option or slot may be used here. The editor offers what this allows; validation refuses the rest.
 * @param {{ slots?: Slot[], actionTypes?: string[] }} item
 * @param {{ slot?: Slot, actionType?: string }} place  What is left out is not checked.
 */
export function isOffered({ slots, actionTypes }, { slot, actionType }) {
  return (!slot || !slots || slots.includes(slot)) && (!actionType || !actionTypes || actionTypes.includes(actionType));
}
