/**
 * Every block, value and test a script may hold (ADR-0005), described as data. Validation, the interpreter and the
 * editor all read this. How the format evolves is in README.md: an id in here never changes its meaning.
 */
import { ACTOR_TYPES } from "../config/constants.mjs";
import { CONDITIONS, endsByRoll } from "../rules/conditions.mjs";
import { CAUSED_TRIGGERS } from "../rules/triggers.mjs";

/**
 * @typedef {"requirements"|"before"|"after"} Slot
 * @typedef {{ type: string, [field: string]: unknown }} Node  A block, value or test; `type` is its id in the registry.
 * @typedef {{ version: 1, requirements?: Node[], before?: Node[], after?: Node[] }} Script
 *
 * @typedef {object} Option       One choice of a `choice` field.
 * @property {string} id          What is stored.
 * @property {string} label       Localization key.
 * @property {string[]} [actionTypes]  Offered only on these action cards.
 * @property {string} [inside]    Offered only somewhere inside a block of this type.
 * @property {string[]} [events]  Offered only on cards that these set off, see `TRIGGERS` in rules/triggers.mjs; "" is a card
 *   that is used by hand.
 *
 * @typedef {object} Field
 * @property {string} name        The property that holds it.
 * @property {"choice"|"number"|"text"|"value"|"test"|"tests"|"blocks"|"branches"} kind
 *   `value` and `test` hold one node, `tests` and `blocks` a list of nodes, `branches` a list of records with the
 *   fields in `fields`. `tests` and `branches` may not be empty.
 * @property {string} label       Localization key.
 * @property {boolean} [optional] May be missing, which means the same as `initial`. Readers never notice: `completeBlocks`.
 * @property {boolean} [needed]   Of a text: it may not be empty.
 * @property {unknown} [initial]  What it holds in a new node. Without it, the default of its kind: see `defaultOf`. With
 *   null a new node lacks the field, and missing has a meaning of its own.
 * @property {Record<string, string[]>} [when]  It matters only while these fields hold one of these. See `matters`.
 * @property {{ when: Record<string, string[]>, text: string }} [instead]  What the editor says in its place while these fields
 *   hold one of these: why it does not matter. A localization key.
 * @property {string} [clause]    Localization key of how the sentence says it. Without anything to say it leaves no trace.
 * @property {Option[]} [options] For `choice`. The first one offered is the default.
 * @property {Field[]} [fields]   For `branches`.
 *
 * @typedef {object} Entry
 * @property {string} id
 * @property {string} label       Localization key of its name.
 * @property {string} summary     Localization key of the sentence it reads as; `{field}` stands for each field: the editor
 *   draws it with a control at the place of each.
 * @property {string} [join]      Localization key that puts two of its `tests`, `{left}` and `{right}`, together.
 * @property {Field[]} fields     In reading order.
 * @property {Slot[]} [slots]     Slots it may stand in; all when missing.
 * @property {string[]} [actionTypes]  Action cards it makes sense for; all when missing.
 * @property {string[]} [events]  As for an option.
 * @property {boolean} [asks]     Of a block: the user of the card chooses. `rolls`: it rolls dice. `loops`: what is in it may
 *   run several times. `isOneOf`: at most one of the lists in it runs. See questions.mjs.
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
  /** Bonus dice one script gives one roll, and dice of one `rollDice`. */
  dice: 99,
  /** Times one run may roll dice of its own. */
  rolls: 50,
  /** Times one run may ask the user of the card. */
  choices: 20,
  /** Any calculated number, either sign. */
  result: 999_999,
};

const KEY = "ANIMAPRIME.Script.";
const options = (group, ids) => ids.map((id) => ({ id, label: `${KEY}${group}.${id}` }));

/* -------------------------------------------- */
/*  Choices                                     */
/* -------------------------------------------- */

/**
 * Numbers of a unit. `path` is where it is stored under `system`; a script may change those marked `pool`. `most` is the
 * number it cannot pass.
 * @type {(Option & { path: string, pool?: boolean, most?: string })[]}
 */
export const STATS = [
  { id: "strike", path: "strikeDice", pool: true },
  { id: "charge", path: "chargeDice", pool: true },
  { id: "threat", path: "threatDice", pool: true },
  { id: "focus", path: "actionDice", pool: true },
  { id: "progress", path: "progressDice", pool: true },
  { id: "wounds", path: "health.value", pool: true, most: "woundsMax" },
  { id: "rerolls", path: "reroll", pool: true },
  { id: "edge", path: "edgeDice", pool: true },
  { id: "guard", path: "guardDice", pool: true },
  { id: "counter", path: "counter.value", pool: true },
  { id: "countdown", path: "loomingTurns", pool: true },
  { id: "focusMax", path: "actionDiceMax" },
  { id: "difficulty", path: "difficulty" },
  { id: "defense", path: "defense" },
  { id: "woundsMax", path: "health.max" },
].map((stat) => ({ ...stat, label: `${KEY}Stat.${stat.id}` }));

/** Numbers of a roll. `path` is its name in the outcome of src/rules. A boost has those of the action it boosts. */
export const ROLL_NUMBERS = [
  { id: "successes", path: "successes", actionTypes: ["strike", "achievement", "boost"] },
  { id: "wounds", path: "wounds", actionTypes: ["strike", "boost"] },
  { id: "progress", path: "progressDelta", actionTypes: ["achievement", "boost"] },
  { id: "strike", path: "strike", actionTypes: ["maneuver", "boost"] },
  { id: "charge", path: "charge", actionTypes: ["maneuver", "boost"] },
].map((number) => ({ ...number, label: `${KEY}RollNumber.${number.id}` }));

/** Yes-or-no results of a roll. */
export const ROLL_RESULTS = [
  { id: "hit", path: "hit", actionTypes: ["strike", "boost"] },
  { id: "completed", path: "completed", actionTypes: ["achievement", "boost"] },
].map((result) => ({ ...result, label: `${KEY}RollResult.${result.id}` }));

/**
 * What a script may change about the roll that follows. Amounts for one roll add up between `least` and `most`, or the
 * largest counts. The first is what `addDice` did before there were others.
 */
export const ROLL_CHANGES = [
  { id: "dice", least: 0, most: LIMITS.dice },
  { id: "modifier", least: -LIMITS.result, most: LIMITS.result, actionTypes: ["strike", "achievement", "boost"] },
  { id: "ignoredResistance", least: 0, most: LIMITS.result, actionTypes: ["strike", "boost"] },
  { id: "extraWounds", least: 0, most: LIMITS.result, actionTypes: ["strike", "boost"] },
  { id: "abilityFactor", least: 1, most: LIMITS.dice, isLargest: true, actionTypes: ["strike", "boost"] },
].map((change) => ({ ...change, label: `${KEY}RollChange.${change.id}` }));

/** Threat readouts by level, as `threatReadout` gives them. */
export const READOUTS = options("Readout", [
  "guarded",
  "cautious",
  "exposed",
  "vulnerable",
  "defenseless",
  "fatalOpening",
]);

const WHO = [
  ...options("Who", ["self"]),
  // Nobody is the target of the start of a turn or the end of a round.
  { ...options("Who", ["target"])[0], events: ["", ...CAUSED_TRIGGERS] },
  { ...options("Who", ["unit"])[0], inside: "forEachUnit" },
  { ...options("Who", ["cause"])[0], events: CAUSED_TRIGGERS },
];
const CONDITION_OPTIONS = CONDITIONS.map(({ id }) => ({ id, label: `ANIMAPRIME.Condition.${id}` }));
const BY_ROLL = CONDITIONS.map(({ id }) => id).filter(endsByRoll);
const NOT_BY_ROLL = CONDITIONS.map(({ id }) => id).filter((id) => !endsByRoll(id));
const ACTOR_TYPE_OPTIONS = ACTOR_TYPES.map((id) => ({ id, label: `TYPES.Actor.${id}` }));

/* -------------------------------------------- */
/*  Fields                                      */
/* -------------------------------------------- */

const field = (kind, name, more = {}) => ({ name, kind, label: `${KEY}Field.${name}`, ...more });
const choice = (name, list) => field("choice", name, { options: list });
const who = choice("who", WHO);
/** Whoever gives something away is the target first, where there is one. */
const FROM = [WHO[1], WHO[0], ...WHO.slice(2)];
/** What one unit can hand to another: not wounds, and not what only a goal has. */
const TRANSFERABLE = ["strike", "charge", "threat", "focus", "rerolls", "edge", "guard", "counter"];
/** Units in the fight: a group, or those of it under a condition. */
const units = [
  choice("group", options("Group", ["enemies", "allies", "side", "everyone"])),
  field("choice", "condition", {
    options: CONDITION_OPTIONS,
    optional: true,
    initial: null,
    clause: `${KEY}Phrase.withCondition`,
  }),
];

/**
 * What a field holds in a new node, and what a missing optional field means. A fresh object each time.
 * @param {Field} field
 * @param {Place} [place]  Narrows the choices, as in `isOffered`.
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

const defaultsOf = (fields, place) =>
  Object.fromEntries(
    fields.filter(({ initial }) => initial !== null).map((each) => [each.name, defaultOf(each, place)]),
  );

/**
 * A new node of an entry, valid as it is wherever the entry is offered, but for texts that only the GM can write (`needed`).
 * @param {Entry} entry
 * @param {Place} [place]
 * @returns {Node}
 */
export const createNode = (entry, place) => ({ type: entry.id, ...defaultsOf(entry.fields, place) });

/**
 * A copy of valid blocks in which no optional field is missing, and those that do not matter hold their default, so that
 * whoever reads them need not care.
 * @param {Node[]} blocks
 * @param {Place} [place]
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
      const isGiven = Object.hasOwn(record, field.name) && matters(field, record);
      const value = isGiven ? record[field.name] : defaultOf(field, place);
      return [field.name, completeField(field, value, place)];
    }),
  );

function completeField({ kind, fields }, value, place) {
  if (value === null) return null;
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

const ASKS = { asks: true, slots: ["before", "after"], events: [""] };
const ROLLED = ["maneuver", "strike", "achievement", "boost"];

/** @type {Record<Slot, { id: string, label: string, actionTypes?: string[] }>} */
export const SLOTS = named("Slot", {
  requirements: {},
  /** Cards with a roll. A boost's `before` and `after` run with the action it boosts. */
  before: { actionTypes: ROLLED },
  after: {},
});

/** How the editor begins the cases of an `if`: the first, and those after it. */
export const PHRASES = { branch: `${KEY}Phrase.branch`, nextBranch: `${KEY}Phrase.nextBranch` };

/**
 * Where the effects of a card stand that rolls nothing itself: the GM sees one list, "Effects", and no roll in its name
 * (owner, 2026-12-23). What a power, extra or reaction does runs at once. That of a boost runs before the roll of the action
 * it goes with; one stored with an `after` still runs it, but the editor offers none.
 */
const EFFECT_SLOTS = { power: "after", extra: "after", reaction: "after", boost: "before" };
const { effects: EFFECTS } = named("Slot", { effects: {} });

/** Whether the editor offers this slot on a card. Validation goes by `isOffered`. @param {Slot} id */
export const isSlotShown = (id, { actionType } = {}) =>
  id === "requirements" || id === (EFFECT_SLOTS[actionType] ?? id);

/** A slot as this card calls it. With blocks before and after, each keeps its own name. @param {Slot} id */
export function slotOf(id, script, { actionType } = {}) {
  const isSplit = id === "before" ? script?.after?.length : script?.before?.length;
  return id === EFFECT_SLOTS[actionType] && !isSplit ? { ...SLOTS[id], ...EFFECTS, id, as: EFFECTS.id } : SLOTS[id];
}

/** @type {Record<string, Entry>} */
export const BLOCKS = describe("Block", {
  /* Control flow */
  if: {
    isOneOf: true,
    fields: [
      field("branches", "branches", { fields: [field("test", "test"), field("blocks", "blocks")] }),
      field("blocks", "else", { optional: true, clause: `${KEY}Block.if.else` }),
    ],
  },
  forEachTarget: { loops: true, fields: [field("blocks", "blocks")] },
  forEachUnit: { loops: true, fields: [...units, field("blocks", "blocks")] },
  repeat: { loops: true, slots: ["before", "after"], fields: [field("value", "times"), field("blocks", "blocks")] },
  stop: { fields: [] },
  /** Nobody is there to choose when a card fires by itself. */
  choose: {
    ...ASKS,
    fields: [
      field("text", "text", { optional: true, clause: `${KEY}Block.choose.text` }),
      field("number", "least"),
      field("number", "most"),
      field("branches", "branches", { fields: [field("text", "name", { needed: true }), field("blocks", "blocks")] }),
    ],
  },
  chooseNumber: {
    ...ASKS,
    fields: [
      field("text", "text", { optional: true, clause: `${KEY}Block.choose.text` }),
      field("value", "least", { initial: { type: "number", number: 0 } }),
      field("value", "most"),
    ],
  },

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
      // What a wound takes is in rules/wounds.mjs. A choice keeps what it names; only `everything` keeps the other pools.
      field("choice", "keep", {
        options: options("Keep", ["nothing", "threat", "conditions", "both", "everything"]),
        optional: true,
        when: { pool: ["wounds"], change: ["add", "set"] },
        clause: `${KEY}Block.changePool.keep`,
      }),
    ],
  },
  /** Only what the giver has: owed two and holding one, it hands over one. `changePool` twice would give the full amount. */
  transferPool: {
    slots: ["before", "after"],
    fields: [
      choice("from", FROM),
      choice("to", WHO),
      field("value", "amount"),
      choice(
        "pool",
        STATS.filter(({ id }) => TRANSFERABLE.includes(id)),
      ),
    ],
  },
  addDice: {
    slots: ["before"],
    fields: [field("choice", "what", { options: ROLL_CHANGES, optional: true }), field("value", "amount")],
  },
  rollDice: {
    rolls: true,
    slots: ["before", "after"],
    fields: [field("value", "dice"), field("value", "sides", { initial: { type: "number", number: 6 } })],
  },
  changeCondition: {
    slots: ["before", "after"],
    fields: [
      who,
      choice("change", options("ConditionChange", ["add", "remove"])),
      choice("condition", CONDITION_OPTIONS),
      // Missing means the number the rules give the condition.
      field("value", "strength", {
        optional: true,
        initial: null,
        when: { change: ["add"] },
        clause: `${KEY}Block.changeCondition.strength`,
      }),
      // Missing means until something ends it. Of its bearer's turns, the one in which it is given does not count.
      field("choice", "lasts", {
        options: options("Lasts", ["rounds", "turns"]),
        optional: true,
        initial: null,
        when: { change: ["add"], condition: NOT_BY_ROLL },
        instead: { when: { change: ["add"], condition: BY_ROLL }, text: `${KEY}Block.changeCondition.byRoll` },
        clause: `${KEY}Block.changeCondition.lasts`,
      }),
      field("value", "length", {
        optional: true,
        when: { change: ["add"], condition: NOT_BY_ROLL, lasts: ["rounds", "turns"] },
        clause: `${KEY}Block.changeCondition.length`,
      }),
    ],
  },
  disarmBoost: { slots: ["after"], fields: [who] },
  /**
   * `extra` turns are for this round; the turn in progress goes on. `lost` ones are the next that the unit would have. `more`
   * are actions in the turn in progress, for the unit that has it.
   */
  changeTurns: {
    slots: ["before", "after"],
    fields: [who, choice("change", options("TurnChange", ["extra", "lost", "more"])), field("value", "amount")],
  },
  note: { slots: ["before", "after"], fields: [field("text", "text", { clause: `${KEY}Block.note.text` })] },
});

/** @type {Record<string, Entry>} */
export const VALUES = describe("Value", {
  number: { fields: [field("number", "number")] },
  stat: { fields: [who, choice("stat", STATS)] },
  targetCount: { fields: [] },
  unitCount: { fields: units },
  round: { fields: [] },
  conditionStrength: { fields: [who, choice("condition", CONDITION_OPTIONS)] },
  roll: { slots: ["after"], actionTypes: ROLLED, fields: [choice("result", ROLL_NUMBERS)] },
  rollFaces: {
    slots: ["after"],
    actionTypes: ROLLED,
    fields: [field("value", "face", { initial: { type: "number", number: 6 } })],
  },
  dice: { slots: ["before", "after"], fields: [] },
  eventWounds: { events: CAUSED_TRIGGERS, fields: [] },
  chosen: { slots: ["before", "after"], events: [""], fields: [] },
  math: {
    fields: [
      field("value", "left"),
      choice("operator", options("Math", ["add", "subtract", "multiply"])),
      field("value", "right"),
    ],
  },
  divide: { fields: [field("value", "left"), field("value", "right", { initial: { type: "number", number: 2 } })] },
  pick: {
    fields: [
      choice("operator", options("Pick", ["smaller", "larger"])),
      field("value", "left"),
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
  isOnSide: { fields: [who] },
  threatReads: { fields: [who, choice("readout", READOUTS)] },
  roll: { slots: ["after"], actionTypes: ["strike", "achievement", "boost"], fields: [choice("result", ROLL_RESULTS)] },
  all: { join: `${KEY}Test.all.join`, fields: [field("tests", "tests")] },
  any: { join: `${KEY}Test.any.join`, fields: [field("tests", "tests")] },
  not: { fields: [field("test", "test")] },
});

/** Entries with a name only: a slot is no sentence. */
function named(group, entries) {
  return Object.fromEntries(
    Object.entries(entries).map(([id, entry]) => [id, { id, label: `${KEY}${group}.${id}.label`, ...entry }]),
  );
}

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
 * @typedef {object} Place         What is left out is not checked.
 * @property {Slot} [slot]
 * @property {string} [actionType]
 * @property {string[]} [inside]   Types of the blocks around it.
 * @property {string} [fires]      What sets the card off; "" when it is used by hand.
 *
 * @param {{ slots?: Slot[], actionTypes?: string[], inside?: string, events?: string[] }} item
 * @param {Place} place
 */
export function isOffered({ slots, actionTypes, inside, events }, place) {
  return (
    (!place.slot || !slots || slots.includes(place.slot)) &&
    (!place.actionType || !actionTypes || actionTypes.includes(place.actionType)) &&
    (!place.inside || !inside || place.inside.includes(inside)) &&
    (place.fires === undefined || !events || events.includes(place.fires))
  );
}

/** Which problem it is that an entry is not for what sets the card off: one that is for no such card at all is a choice. */
export const triggerProblem = ({ events }) => (events.some(Boolean) ? "wrongTrigger" : "nobodyChooses");

/** Whether a field means anything, given the others of its node. The editor hides the rest; what they hold is ignored. */
export const matters = ({ when = {} }, node) =>
  Object.entries(when).every(([name, values]) => values.includes(node[name]));
