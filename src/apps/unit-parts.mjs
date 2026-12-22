/**
 * What the parts of a unit's sheet show, as plain data: one function for each template of templates/sheets. No Foundry and
 * no DOM in here; words come through `say(key, data)`.
 *
 * @typedef {(key: string, data?: object) => string} Say
 *
 * @typedef {object} SheetView  What a sheet is drawn from.
 * @property {string} name
 * @property {string} img
 * @property {object} system    Of the actor, with its effects.
 * @property {object} stored    The same as it is stored. The rules spend and change what is stored, so pools show that.
 * @property {object[]} items   In their order.
 * @property {number} defense   With conditions.
 * @property {boolean} isFallen
 * @property {Record<string, true|number>} conditions
 * @property {{ id: string, icon: string }[]} allConditions  Icons as paths.
 * @property {(item: object) => { key: string, data?: object }|null} refusalOf  Why a card cannot be used now.
 * @property {Set<string>} asking       Ids of the items whose roll is being asked for.
 * @property {boolean} isOwner          Uses cards and rolls. The sheet switches the buttons off for everybody else.
 * @property {boolean} mayChange        Uses − and +, and edits: the GM, or an owner while the padlock is open.
 * @property {boolean} isEditing        Fields, pencils and bins are there.
 * @property {boolean} isGM
 * @property {boolean} isChoosingConditions  The GM has opened the list.
 */
import { conditionChip, countChip, actionCard, poolCounter, woundTrack } from "./components.mjs";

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
  woundsMax: { path: "health.max", isSetup: true },
  defense: { path: "defense", isSetup: true },
  scale: { path: "powerScale", isSetup: true, least: -Infinity },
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

/** @param {SheetView} view */
export function headerPart({ name, system, stored, isGM, mayChange, isEditing }, say) {
  const { powerScale } = system;
  const signed = powerScale > 0 ? `+${powerScale}` : `−${-powerScale}`;
  const { enableEdit: isOpen } = stored;
  return {
    name,
    hasOrigin: "race" in stored,
    race: stored.race,
    profession: stored.profession,
    isEditing,
    scale: powerScale ? say(`${KEY}Scale`, { scale: signed }) : "",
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
export const passionPart = ({ stored, isEditing }) => ({ passion: stored.passion, isEditing });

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
    .map((item) => ({ ...rated(item), isAsking: asking.has(item.id) })),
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

export const rollsPart = (_view, say) => ({
  buttons: [
    { action: "rollUntrained", label: say(`${KEY}Untrained`) },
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
  const { stored, conditions, allConditions, mayChange, isEditing, isGM, isChoosingConditions } = view;
  const known = allConditions.filter(({ id }) => id in conditions);
  const { name: counterName } = stored.counter;

  const counts = Object.entries(COUNTS)
    .map(([kind, { path, isSetup, least = 0 }]) => ({ kind, value: read(stored, path), isSetup, least }))
    // An ally has no focus.
    .filter(({ value }) => value !== undefined)
    .filter(({ kind, value, isSetup }) => isEditing || (!isSetup && (value || (kind === "counter" && counterName))))
    .map(({ kind, value, isSetup, least }) => {
      const name = kind === "counter" ? counterName : isSetup ? say(`${KEY}Setup.${kind}`) : undefined;
      const chip = countChip({ kind, value, name, canEdit: mayChange }, say);
      if (chip.less) chip.less.isDisabled = value <= least;
      return chip;
    });
  return {
    isShown: isEditing || counts.length > 0 || known.length > 0,
    conditions: known.map(({ id, icon }) => conditionChip({ id, strength: conditions[id], icon }, say)),
    counts,
    counterName: isEditing && isGM ? { value: counterName } : null,
    // Only the GM gives and takes conditions by hand.
    isGM,
    choice: isChoosingConditions
      ? allConditions.map(({ id, icon }) => ({
          id,
          isOn: id in conditions,
          chip: conditionChip({ id, strength: conditions[id], icon }, say),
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
export function cardsPart(list, { items, refusalOf, isOwner, mayChange, isEditing }, say) {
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
    restore: isEditing && list === "basic" ? { action: "restoreBasics", label: say(`${KEY}Restore.Button`) } : null,
  };
}

/** The two lists of cards. Which one is open is no content, see draw-changes.mjs. */
export const tabsPart = (_view, say) => ["own", "basic"].map((id) => ({ id, label: say(`${KEY}Tab.${id}`) }));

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
