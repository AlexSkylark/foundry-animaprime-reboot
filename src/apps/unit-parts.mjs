/**
 * What the parts of a unit's sheet show, as plain data: one function for each template of templates/sheets. No Foundry and
 * no DOM in here; words come through `say(key, data)`.
 *
 * @typedef {(key: string, data?: object) => string} Say
 *
 * @typedef {object} SheetView  What a sheet is drawn from.
 * @property {string} name
 * @property {string} img
 * @property {string} type      Of the actor.
 * @property {object} system    Of the actor, with its effects.
 * @property {object} stored    The same as it is stored. The rules spend and change what is stored, so pools show that.
 * @property {object[]} items   In their order.
 * @property {number} defense   With conditions.
 * @property {boolean} isFallen
 * @property {Record<string, true|number>} conditions
 * @property {Record<string, import("./lasting.mjs").Time>} times  Of the conditions that end by themselves.
 * @property {{ id: string, icon: string }[]} allConditions  Icons as paths.
 * @property {(item: object) => { key: string, data?: object }|null} refusalOf  Why a card cannot be used now.
 * @property {Set<string>} asking       Ids of the items whose roll is being asked for.
 * @property {boolean} isOwner          Uses cards and rolls. The sheet switches the buttons off for everybody else.
 * @property {boolean} mayChange        Uses − and +, and edits: the GM, or an owner while the padlock is open.
 * @property {boolean} isEditing        Fields, pencils and bins are there.
 * @property {boolean} isGM
 * @property {boolean} isChoosingConditions  The GM has opened the list.
 * @property {import("../rules/sides.mjs").Side|null} side  Null while its tokens disagree.
 * @property {boolean} isInPack         In a compendium: on no side, and without a client that could restore its cards.
 * @property {boolean} [isSecret]       The reader may not know its numbers. Only in the reduced window.
 */
import { ADVERSITY_CATEGORIES, PASSIONS } from "../config/constants.mjs";
import {
  conditionChip,
  countChip,
  actionCard,
  poolCounter,
  signedScale,
  traitLevel,
  woundTrack,
} from "./components.mjs";

const KEY = "ANIMAPRIME.Sheet.";

/** Where the numbers are that − and + change, below `system`, and the field with their maximum. */
export const POOLS = {
  focus: { path: "actionDice", max: "actionDiceMax" },
  strike: { path: "strikeDice" },
  charge: { path: "chargeDice", max: "chargeDiceMax" },
  threat: { path: "threatDice" },
  rerolls: { path: "reroll" },
};

/** The numbers with a chip. Those with `isSetup` are what a unit is made of, and show only while it is edited. */
export const COUNTS = {
  edge: { path: "edgeDice" },
  guard: { path: "guardDice" },
  counter: { path: "counter.value" },
  focusMax: { path: "actionDiceMax", isSetup: true },
  chargeMax: { path: "chargeDiceMax", isSetup: true },
  woundsMax: { path: "health.max", isSetup: true },
  defense: { path: "defense", isSetup: true },
  scale: { path: "powerScale", isSetup: true, least: -Infinity },
  // Also in play when it is not the usual one. Foundry takes it from a GM only (system.json).
  turns: { path: "turns", isGMOnly: true, least: 1 },
};

/** Follows a path like "counter.value". */
export const read = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);

/** A number after one press of − or +. Above its maximum it can only go down. */
export function stepped(value, by, { least = 0, most = Infinity } = {}) {
  if (by > 0) return value >= most ? value : value + 1;
  return Math.max(least, value - 1);
}

/** @param {SheetView} view */
export function portraitPart({ name, img, system, stored, defense, isFallen, mayChange, isEditing }, say) {
  const track = woundTrack({ wounds: stored.health.value, max: system.health.max, defense, canEdit: mayChange }, say);
  if (isFallen) Object.assign(track, { isDefeated: true, defeated: say("ANIMAPRIME.Component.Defeated") });
  return { portrait: { name, img, track }, isEditing };
}

/** "Scale +1", and nothing for the ordinary one. */
export function scaleText({ powerScale }, say) {
  const scale = signedScale(powerScale);
  return scale && say(`${KEY}Scale`, { scale });
}

/**
 * The side of a unit or a goal: in words, or for the GM as the choice between both.
 * @param {{ side: import("../rules/sides.mjs").Side|null, isGM: boolean, isInPack: boolean }} view
 */
export function sidePart({ side, isGM, isInPack }, say) {
  if (!isGM || isInPack) return { text: side ? say(`${KEY}Side.Of.${side}`) : "" };
  const options = ["friendly", "hostile"].map((value) => ({
    value,
    label: say(`${KEY}Side.${value}`),
    isPressed: value === side,
  }));
  return {
    choice: { action: "changeSide", label: say(`${KEY}Side.Label`), options },
    hint: side ? "" : say(`${KEY}Side.Undecided`),
  };
}

/** The category of an adversity: the GM's alone, by name or, while the sheet is edited, as a choice. */
function categoryPart({ type, stored, isGM, isEditing }, say) {
  if (type !== "adversity" || !isGM) return null;
  const options = ADVERSITY_CATEGORIES.map((value) => ({
    ...{ value, label: say(`ANIMAPRIME.Cost.Category.${value}`), isChosen: value === stored.category },
  }));
  return { name: options.find(({ isChosen }) => isChosen)?.label, options: isEditing ? options : [] };
}

/** @param {SheetView} view */
export function headerPart(view, say) {
  const { name, type, system, stored, isGM, mayChange, isEditing } = view;
  const { enableEdit: isOpen } = stored;
  const isCharacter = type === "character";
  return {
    name,
    hasOrigin: isCharacter,
    kind: isCharacter ? "" : say(`TYPES.Actor.${type}`),
    // Characters never change sides.
    side: isCharacter ? null : sidePart(view, say),
    category: categoryPart(view, say),
    race: stored.race,
    profession: stored.profession,
    isEditing,
    scale: scaleText(system, say),
    lock: {
      isOpen,
      isGM,
      label: say(`${KEY}Lock.${isGM ? (isOpen ? "Close" : "Open") : isOpen ? "IsOpen" : "IsClosed"}`),
    },
    // While the padlock is open the fields are there anyway.
    pencil: mayChange && !isOpen ? { isPressed: isEditing } : null,
  };
}

/** @param {SheetView} view */
export function passionPart({ stored: { passion }, isEditing }, say) {
  const word = (id, key) => say(`ANIMAPRIME.Passion.${id}.${key}`);
  const isListed = PASSIONS.includes(passion);
  const name = isListed ? word(passion, "Name") : passion;
  const listed = PASSIONS.map((id) => ({ value: id, label: word(id, "Name") }));
  const options = [
    { value: "", label: say(`${KEY}None`) },
    // Of an old sheet. It is there until another one is chosen.
    ...(passion && !isListed ? [{ value: passion, label: passion }] : []),
    ...listed.sort((a, b) => a.label.localeCompare(b.label)),
  ].map((option) => ({ ...option, isChosen: option.value === passion }));
  return {
    passion: name,
    about: isListed
      ? {
          label: say("ANIMAPRIME.Passion.About", { passion: name }),
          description: word(passion, "Description"),
          trigger: say("ANIMAPRIME.Passion.Trigger", { trigger: word(passion, "Trigger") }),
        }
      : null,
    options: isEditing ? options : [],
    isEditing,
  };
}

/** Whether it is short enough for a background: two words. */
export const isBackground = (text) => text.trim().split(/\s+/).length <= 2;

/** @param {SheetView} view */
export function backgroundPart({ stored, isEditing }) {
  const traits = Object.entries(stored.traits).map(([id, { name }]) => ({ id, name }));
  return { background: stored.background, traits: isEditing ? traits : traits.filter(({ name }) => name), isEditing };
}

const rated = ({ id, name, system }) => ({ id, name, rating: system.rating });

/** @param {SheetView} view */
export const traitsPart = ({ items, isEditing, asking }) => ({
  traits: items
    .filter(({ type }) => type === "skill")
    .map((item) => ({ ...rated(item), level: traitLevel(item.system.rating), isAsking: asking.has(item.id) })),
  isEditing,
});

/** Beyond this a name does not fit into half of the width, with its rating. */
const LONGEST_IN_HALF = 14;

/** @param {SheetView} view */
export const resistancesPart = ({ items, isEditing }) => ({
  resistances: items
    .filter(({ type }) => type === "resistance")
    .map((item) => ({ ...rated(item), isLong: item.name.length > LONGEST_IN_HALF })),
  isEditing,
});

/** A vehicle has no traits, so it makes no check without one either. */
export const rollsPart = ({ type }, say) => ({
  buttons: [
    ...(type === "vehicle" ? [] : [{ action: "rollUntrained", label: say(`${KEY}Untrained`) }]),
    { action: "rollLuck", label: say(`${KEY}Luck`), isMain: true },
  ],
});

/** @param {SheetView} view */
export function poolPart(pool, { stored, mayChange }, say) {
  const { path, max } = POOLS[pool];
  return poolCounter({ pool, value: stored[path], max: stored[max] ?? null, canEdit: mayChange }, say);
}

/**
 * Conditions and counts in play. While the unit is edited also what it is made of, and every count, to raise one from 0.
 * @param {SheetView} view
 */
export function chipsPart(view, say) {
  const { stored, conditions, boosted, times, allConditions, mayChange, isEditing, isGM, isChoosingConditions } = view;
  const isHostileToReader = Boolean(view.isSecret);
  const known = allConditions.filter(({ id }) => id in conditions);
  const { name: counterName } = stored.counter;

  const counts = Object.entries(COUNTS)
    .map(([kind, { path, isSetup, isGMOnly, least = 0 }]) => ({
      ...{ kind, value: read(stored, path), isSetup, isGMOnly, least },
    }))
    // Only characters have focus, only vehicles a maximum of charge.
    .filter(({ value }) => value !== undefined)
    .filter(({ kind, value, isSetup, isGMOnly, least }) => {
      // Even its name alone would tell that an enemy has more than one turn.
      if (isGMOnly) return (isEditing && isGM) || (value !== least && !isHostileToReader);
      return isEditing || (!isSetup && (value || (kind === "counter" && counterName)));
    })
    .map(({ kind, value, isSetup, isGMOnly, least }) => {
      const name = kind === "counter" ? counterName : isSetup ? say(`${KEY}Setup.${kind}`) : undefined;
      const canEdit = mayChange && (isGM || !isGMOnly);
      const chip = countChip({ kind, value, name, canEdit, isHostileToReader }, say);
      if (chip.less) chip.less.isDisabled = value <= least;
      return chip;
    });
  // With the counts: it stands there also while the GM chooses among the conditions.
  if (boosted) counts.push(conditionChip(boosted, say));
  // Only the GM gives and takes conditions by hand, at any time: no padlock and no pencil stands before it.
  const mayChoose = Boolean(isGM && mayChange);
  return {
    isShown: isEditing || mayChoose || counts.length > 0 || known.length > 0,
    conditions: known.map(({ id, icon }) =>
      conditionChip({ id, strength: conditions[id], icon, time: times[id], isHostileToReader }, say),
    ),
    counts,
    counterName: isEditing && isGM ? { value: counterName } : null,
    mayChoose,
    choice:
      mayChoose && isChoosingConditions
        ? allConditions.map(({ id, icon }) => ({
            id,
            isOn: id in conditions,
            chip: conditionChip({ id, strength: conditions[id], icon, time: times[id] }, say),
          }))
        : null,
  };
}

/** The list a card stands in. */
export const listOf = ({ type, system }) => {
  if (type === "skill" || type === "resistance") return type;
  return system.basic ? "basic" : "own";
};

/**
 * @param {"own"|"basic"} list
 * @param {SheetView} view
 */
export function cardsPart(list, { items, refusalOf, isOwner, mayChange, isEditing, isInPack }, say) {
  const cards = items
    .filter((item) => listOf(item) === list)
    .map((item) => {
      const refused = isOwner ? refusalOf(item) : null;
      const card = actionCard(
        {
          ...{ name: item.name, img: item.img, type: item.type, system: item.system },
          isScripted: item.system.hasScripts,
          canOpen: mayChange,
          isUsable: !refused,
          reason: refused ? say(refused.key, refused.data) : "",
          isCostShort: refused?.key === "ANIMAPRIME.Refusal.Charge",
        },
        say,
      );
      return { id: item.id, name: item.name, card };
    });
  return {
    list,
    cards,
    isEditing,
    empty: cards.length ? "" : say(`${KEY}Empty.${list}`),
    restore:
      isEditing && !isInPack && list === "basic"
        ? { action: "restoreBasics", label: say(`${KEY}Restore.Button`) }
        : null,
  };
}

/** The two lists of cards. Which one is open is no content, see draw-changes.mjs. */
export const tabsPart = ({ type }, say) => [
  { id: "own", label: say(`${KEY}Tab.${type === "character" ? "own" : "main"}`) },
  { id: "basic", label: say(`${KEY}Tab.basic`) },
];

/** What draws each part, by its name in the PARTS of a sheet. The layout is not in here: it has no content. */
export const PART_CONTENT = {
  portrait: portraitPart,
  background: backgroundPart,
  traits: traitsPart,
  rolls: rollsPart,
  header: headerPart,
  passion: passionPart,
  resistances: resistancesPart,
  ...Object.fromEntries(Object.keys(POOLS).map((pool) => [pool, (view, say) => poolPart(pool, view, say)])),
  chips: chipsPart,
  tabs: tabsPart,
  own: (view, say) => cardsPart("own", view, say),
  basic: (view, say) => cardsPart("basic", view, say),
};
