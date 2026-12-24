/**
 * Turns one stored document of the old system into one of the new. No files here: the document goes in as Foundry stores
 * it, and what a GM has to know about it goes to `notes`. Converting a converted document changes nothing.
 *
 * Only what belongs to the old system is touched. Foundry's own fields keep the shape of their version, because
 * Foundry 14 updates them when it opens the world, and tells by `_stats` which ones still need it.
 */
import { isBackground } from "../../src/apps/unit-parts.mjs";
import { ACTION_TYPES, PASSIONS, RETIRED_ACTOR_TYPES, SYSTEM_ID } from "../../src/config/constants.mjs";
import { CONDITIONS } from "../../src/rules/conditions.mjs";
import { dispositionOf, sideOf } from "../../src/rules/sides.mjs";
import { convertLegacyScripts } from "../../src/scripting/convert.mjs";
import { giveDelta } from "./deltas.mjs";
import { fit, mergeFields } from "./models.mjs";
import { OLD_SYSTEM, mapTexts } from "./references.mjs";

/** What is stored inside what, wherever the old system has a say in it. */
const EMBEDDED = {
  adventures: ["actors", "items", "scenes", "combats", "macros", "journal", "tables", "folders"],
  actors: ["items", "effects"],
  items: ["effects"],
  scenes: ["tokens"],
  tokens: ["delta"],
  delta: ["items", "effects"],
  combats: ["combatants"],
};

/** What the old system wrote into the flags of a message or fight, under no name of its own. */
const LOOSE_FLAGS = {
  messages: [
    ...["sourceItem", "resultData", "additionalData", "enableReroll", "commit", "rollsId", "actorId", "tokenId"],
    ...["dialogOptions", "itemTarget", "ownerTokenId", "reroll", "rerollConfig", "cancelled", "previousApps"],
  ],
  combats: ["actionBoost"],
};

/** Among the numbers and texts: copies of what is stored elsewhere, and values nothing ever read. */
const LEFTOVERS = ["name", "img", "id", "type", "cancelled"];

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** Nothing was filled in. The old system stored "-" in empty texts. */
const isEmpty = (value) => ["", "-", null, undefined].includes(value);
const isBlank = (value) => isEmpty(typeof value === "string" ? value.trim() : value);
/** Nothing is lost with it. */
const isNothing = (value) =>
  isEmpty(value) ||
  [0, "0", false].includes(value) ||
  (typeof value === "object" && Object.values(value).every(isNothing));

/**
 * @typedef {object} Context
 * @property {Awaited<ReturnType<import("./models.mjs").loadModels>>} models
 * @property {import("./references.mjs").References} references
 * @property {import("./notes.mjs").Notes} notes
 * @property {(id: string) => object|undefined} findActor  An actor of the world or its compendiums.
 * @property {object[]} basicCards  Those the new system ships.
 * @property {Map<string, string>} passions  From `passionsByName`.
 */

/** Answer of a converter: the document goes. It has made a note of it. */
const DROP = Symbol("drop");

/**
 * @param {string} collection  Where it is stored, as Foundry names it: "actors", "items", "delta", …
 * @param {object} source      Not changed.
 * @param {{ collection: string, doc: object }[]} parents  From the outside in.
 * @param {Context} context
 * @returns {object|null}  null when it has no place in the new system
 */
export function convertDocument(collection, source, parents, context) {
  const { references, notes } = context;
  const { _stats, ...content } = structuredClone(source);
  // First, because the hidden data of old chat cards is full of addresses, and all of it goes.
  forEachPart(collection, content, parents, (name, part, around) => dropFlags(name, part, placeIn(name, part, around)));

  const { where } = placeIn(collection, source, parents);
  const count = (kind, address) => (address ? notes.add(kind, { where, address }) : notes.count(kind));
  const doc = mapTexts(content, (text) => references.rewrite(text, count));
  if (_stats) doc._stats = mapTexts(_stats, (text) => references.rewrite(text));
  if (collection !== "messages") noteRemoteFiles(doc, where, context);

  function placeIn(name, part, around) {
    return { where: placeOf([...around, { collection: name, doc: part }]), parents: around, context };
  }
  const convert = (name, part, around) => CONVERTERS[name]?.(part, placeIn(name, part, around));
  return forEachPart(collection, doc, parents, convert) === DROP ? null : doc;
}

/**
 * Visits a document and, after it, those inside it. In a database most have records of their own instead, and the outer one
 * holds their ids.
 * @returns {unknown} What the visit of the document itself returned.
 */
function forEachPart(collection, doc, parents, visit) {
  const result = visit(collection, doc, parents);
  const inside = [...parents, { collection, doc }];
  for (const name of EMBEDDED[collection] ?? [])
    for (const part of [doc[name]].flat()) if (isObject(part)) forEachPart(name, part, inside, visit);
  return result;
}

/**
 * How a GM finds a document again. The changes of a token are the token's.
 * @param {{ collection: string, doc: object }[]} chain
 */
export const placeOf = (chain) =>
  chain
    .filter(({ collection }) => collection !== "delta")
    .map(({ doc }) => doc.name || doc.label || doc.key || `(${doc._id})`);

const CONVERTERS = {
  actors: convertActor,
  items: convertItem,
  effects: convertEffect,
  tokens: convertToken,
  delta: convertDelta,
  combats: convertCombat,
  messages: convertMessage,
  macros: checkMacro,
  settings: convertSetting,
  folders: convertFolder,
};

/**
 * The colour of a folder, without the two digits for how transparent it is that some worlds have. Foundry 14 takes only
 * "#rrggbb": of others it makes another colour or none, and one such folder in a compendium keeps every page from loading.
 */
function convertFolder(doc) {
  if (typeof doc.color === "string") doc.color = /^#[0-9a-f]{6}(?=([0-9a-f]{2})?$)/i.exec(doc.color)?.[0] ?? null;
}

/* -------------------------------------------- */
/*  Flags                                       */
/* -------------------------------------------- */

function dropFlags(collection, doc, { where, context: { notes } }) {
  if (!isObject(doc.flags)) return;
  const { flags } = doc;
  for (const flag of LOOSE_FLAGS[collection] ?? []) {
    if (!(flag in flags)) continue;
    delete flags[flag];
    notes.count("looseFlags");
  }
  if (OLD_SYSTEM in flags) {
    if (!isNothing(flags[OLD_SYSTEM])) notes.add("flags", { where, value: flags[OLD_SYSTEM] });
    delete flags[OLD_SYSTEM];
  }
  if (flags.core?.sheetClass?.startsWith?.(`${OLD_SYSTEM}.`)) {
    delete flags.core.sheetClass;
    notes.count("sheetChoices");
  }
}

/* -------------------------------------------- */
/*  Actors and tokens                           */
/* -------------------------------------------- */

function convertActor(doc, place) {
  const { models, notes } = place.context;
  const model = models.actors[doc.type];
  if (!model) return notes.add("unknownType", { where: place.where, type: doc.type });
  if (isObject(doc.system)) doc.system = convertUnit(doc.system, model.fields, [model], place);
  if (doc.type === "goal") notes.count("goals");
  if (isObject(doc.prototypeToken)) checkSide(doc.type, doc.prototypeToken, "prototype", place);
  if (RETIRED_ACTOR_TYPES.includes(doc.type)) doc.type = "npc";
}

/** Before the maximum of the focus dice had its present place it was in here. */
function oldFocusMaximum(path, was, system, { where, context: { notes } }) {
  if (path !== "dice.actionDiceMax" || system.actionDiceMax === undefined) return false;
  const [older, used] = [Number(was), system.actionDiceMax];
  if (older !== used) notes.add("focusMaximum", { where, was, is: used });
  return true;
}

/** As somebody may have typed a name: without regard to capitals, accents and hyphens. */
const plain = (text) =>
  String(text)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean)
    .join(" ");

/**
 * The ids of the passions by their names.
 * @param {object[]} languages  The texts of the system, from lang/.
 * @returns {Map<string, string>}
 */
export const passionsByName = (languages) =>
  new Map(
    PASSIONS.flatMap((id) =>
      [id, ...languages.map((texts) => texts.ANIMAPRIME.Passion[id].Name)].map((name) => [plain(name), id]),
    ),
  );

/** The numbers and texts of an actor, or those an unlinked token has of its own. */
function convertUnit(raw, fields, migrating, place) {
  const { where } = place;
  const { notes, passions } = place.context;
  const passionOf = (text) => passions.get(plain(text));
  const { passion, background } = raw;

  const id = fields.passion && passionOf(passion);
  const system = id ? { ...raw, passion: id } : raw;
  const isSame = { passion: (was, is) => passionOf(was) === is };
  const after = convertSystem(system, fields, migrating, place, { raw, isSame, explain: oldFocusMaximum });

  if (id && id !== passion) notes.count("passions");
  if (fields.passion && !id && !isBlank(passion)) notes.add("otherPassion", { where, was: passion });
  if (fields.background && !isBackground(String(background))) notes.add("longBackground", { where, was: background });
  return after;
}

/** The changes of an unlinked token hold only the fields that differ from its actor. */
function convertDelta(doc, place) {
  const { models, findActor } = place.context;
  if (!isObject(doc.system)) return;
  const model = models.actors[findActor(place.parents.at(-1)?.doc.actorId)?.type];
  const [fields, migrating] = model
    ? [model.fields, [model]]
    : [mergeFields(models.actors), Object.values(models.actors)];
  doc.system = convertUnit(doc.system, fields, migrating, place);
}

function convertToken(doc, place) {
  const { findActor, notes } = place.context;
  if (!doc.actorId) return;
  // In a database it is a record of its own: giveDeltas.
  if (place.parents[0]?.collection === "adventures") giveDelta(doc, notes);
  const actor = findActor(doc.actorId);
  if (actor) checkSide(actor.type, doc, "token", place);
  else notes.add("tokenWithoutActor", { where: place.where });
}

/** The old system took the side from the type in a fight. Now the token says it, for all but characters (Q34). */
function checkSide(type, token, kind, { where, context: { notes } }) {
  if (!RETIRED_ACTOR_TYPES.includes(type)) return;
  const [was, is] = [sideOf(type, undefined), sideOf(type, token.disposition)];
  // An NPC is with the players only when its token says so (ADR-0011).
  if (is === "friendly") token.disposition = dispositionOf(is);
  if (was !== is) notes.add(kind === "token" ? "sideOfToken" : "sideOfPrototype", { where, side: is });
}

/* -------------------------------------------- */
/*  Cards                                       */
/* -------------------------------------------- */

function convertItem(doc, place) {
  // Of a card taken from an unlinked token only this mark is left.
  if (doc._tombstone) return;
  const { models, notes } = place.context;
  const { where } = place;
  const model = models.items[doc.type];
  if (!model) return notes.add("unknownType", { where, type: doc.type });
  // Blocks are of the new system, so a card that has them was converted already.
  const { script, ...raw } = isObject(doc.system) ? doc.system : {};
  const system = { ...raw };
  if (doc.type === "boost") system.actionTypes = readBoosted(raw.actionTypes, place);
  doc.system = convertSystem(system, model.fields, [model], place, { raw, isSame: SAME[doc.type] });
  if (doc.type === "boost" && !("actionTypes" in raw)) delete doc.system.actionTypes;
  if (!ACTION_TYPES.includes(doc.type)) return;
  markBasicManeuver(doc, place);
  if (script) doc.system.script = script;
  else convertScripts(doc, place);
}

/** When the new value of a field says what the old one did, although it looks different. */
const wordOf = (was) => String(was).trim().toLowerCase();
const SAME = {
  strike: {
    targets: (was) => wordOf(was) === "all",
    range: (was) => ["short", "long"].includes(was) || /^\d+$/.test(wordOf(was)),
  },
  maneuver: Object.fromEntries(
    [1, 2, 3, 4, 5, 6].map((face) => [`gain.r${face}`, (was, is) => wordOf(was) === "fail" && is === 0]),
  ),
};

/**
 * The actions a boost may help, as text in the old system. It knew them in lower case only, and text without any allowed
 * nothing, which cannot be stored now: an empty list means every action. So the author's words are read more kindly, and
 * the GM is told.
 */
function readBoosted(text, { where, context: { notes } }) {
  if (typeof text !== "string") return text ?? [];
  const exact = ACTION_TYPES.filter((type) => text.includes(type));
  const meant = ACTION_TYPES.filter((type) => text.toLowerCase().includes(type));
  const words = text.split(/[\s,;/]+/).filter(Boolean);
  if (words.length !== exact.length || meant.length !== exact.length)
    notes.add(meant.length ? "boostedActions" : "boostsAnything", { where, was: text, is: meant });
  return meant;
}

/** Gives the basic maneuver the mark without which it has no styles (rules-spec §3). */
function markBasicManeuver(doc, { where, context: { notes, basicCards } }) {
  if (doc.type !== "maneuver" || !doc.system.basic || doc.system.basicManeuver) return;
  const card = basicCards.find((one) => isCopyOf(doc, one));
  if (!card?.system.basicManeuver) return notes.add("otherBasicManeuver", { where });
  doc.system.basicManeuver = true;
  notes.count("basicManeuvers");
}

/** Known by where it was taken from, or by its name, as in src/net/basic-actions.mjs. */
export function isCopyOf(item, card) {
  if (item.name === card.name) return true;
  // Foundry 10 left out the "Item" in the middle.
  const origin = item._stats?.compendiumSource ?? item.flags?.core?.sourceId ?? "";
  return origin.startsWith(`Compendium.${SYSTEM_ID}.${card.pack}.`) && origin.endsWith(`.${card._id}`);
}

/** @param {{ pack: string, _id: string }} card */
export const sourceOf = ({ pack, _id }) => `Compendium.${SYSTEM_ID}.${pack}.Item.${_id}`;

/** The old text stays on the card, where it does nothing. */
function convertScripts(doc, { where, context: { notes } }) {
  const { script, unconverted, dropped } = convertLegacyScripts({ type: doc.type, ...doc.system });
  for (const { slot, text } of dropped) notes.add("scriptNeverRan", { where, slot, text });
  if (!script) {
    for (const { slot, text } of unconverted) notes.add("scriptNotRead", { where, slot, text });
    return;
  }
  if (!["requirements", "before", "after"].some((slot) => script[slot].length)) return;
  doc.system.script = script;
  notes.count("scripts");
}

/* -------------------------------------------- */
/*  Fields                                      */
/* -------------------------------------------- */

/**
 * The numbers and texts of an actor or card in their new shape. Every value that is lost or says something else
 * afterwards becomes a note.
 * @param {object} system
 * @param {Record<string, import("./models.mjs").Field>} fields
 * @param {import("./models.mjs").Model[]} migrating
 * @param {object} place
 * @param {object} [options]
 * @param {object} [options.raw]     What was stored, when `system` is not it any more.
 * @param {Record<string, (was: unknown, is: unknown) => boolean>} [options.isSame]
 * @param {typeof oldFocusMaximum} [options.explain]  Notes a lost value itself, and answers true then.
 */
function convertSystem(system, fields, migrating, place, { raw = system, isSame = {}, explain } = {}) {
  const { where } = place;
  const { notes } = place.context;
  const before = structuredClone(raw);
  let migrated = structuredClone(system);
  for (const { migrate } of migrating) migrated = migrate(migrated);
  const after = fit(fields, migrated);

  for (const { path, was, isDeclared, is } of compare(before, after, fields)) {
    if (!isDeclared) {
      if (LEFTOVERS.includes(path)) notes.count("leftovers");
      else if (isNothing(was) || explain?.(path, was, after, place)) continue;
      else if (path === "aditionalEffect" && was === after.additionalEffect) continue;
      else notes.add("lostField", { where, field: path, was });
    } else if (!isEmpty(was) && path !== "actionTypes" && !meansTheSame(was, is) && !isSame[path]?.(was, is))
      notes.add("readAs", { where, field: path, was, is });
  }
  return after;
}

function meansTheSame(was, is) {
  if (typeof is === "number") return typeof was !== "object" && String(was).trim() !== "" && Number(was) === is;
  if (typeof is === "string") return String(was) === is;
  if (typeof is === "boolean") return is === (was === true || was === "true");
  return JSON.stringify(was) === JSON.stringify(is);
}

/** Every value of `before` with the one in its place in `after`. Whatever has no place is one value, as a whole. */
function* compare(before, after, fields, prefix = "") {
  for (const [key, was] of Object.entries(before)) {
    const path = prefix + key;
    const field = Object.hasOwn(fields, key) ? fields[key] : null;
    if (field?.fields && isObject(was)) yield* compare(was, after?.[key] ?? {}, field.fields, `${path}.`);
    else if (field || !isObject(was)) yield { path, was, isDeclared: Boolean(field), is: after?.[key] };
    else for (const [inner, value] of Object.entries(was)) yield { path: `${path}.${inner}`, was: value };
  }
}

/* -------------------------------------------- */
/*  Effects                                     */
/* -------------------------------------------- */

const CONDITION_IDS = new Set(CONDITIONS.map(({ id }) => id));

function convertEffect(doc, { where, context: { notes } }) {
  if (doc._tombstone) return;
  if (!doc.statuses?.length) {
    // The old system went by the name.
    const id = [doc.flags?.core?.statusId, wordOf(doc.name ?? doc.label)].find((one) => CONDITION_IDS.has(one));
    if (id) {
      doc.statuses = [id];
      notes.add("conditionByName", { where });
    }
  }
  if (!doc.statuses?.includes("shielded")) return;
  // The condition gives the defense itself now. Foundry 14 keeps the changes in `system`, and may show them in both places.
  let wasChanged = false;
  for (const holder of [doc, doc.system]) {
    if (!Array.isArray(holder?.changes)) continue;
    const kept = holder.changes.filter(({ key }) => key !== "system.defense" && key !== "data.defense");
    wasChanged ||= kept.length !== holder.changes.length;
    holder.changes = kept;
  }
  if (wasChanged) notes.count("shielded");
}

/* -------------------------------------------- */
/*  Files elsewhere                             */
/* -------------------------------------------- */

/** Files that are on another computer, such as The Forge, and are lost with it. Only whole fields, not links in a text. */
function noteRemoteFiles(doc, where, { notes }) {
  mapTexts(doc, (text) => {
    if (/^https?:\/\/\S+$/.test(text)) notes.add("remoteFile", { where, address: text });
    return text;
  });
}

/* -------------------------------------------- */
/*  The rest                                    */
/* -------------------------------------------- */

/** Who acted is not known in the new way, so a fight that was on starts again, with the same fighters. */
function convertCombat(doc, { context: { notes } }) {
  // Already of the new system.
  if (doc.system?.round !== undefined) return;
  if (doc.round > 0) notes.add("fightReset", { where: [], round: doc.round });
  doc.round = 0;
  doc.turn = null;
}

const DEAD_BUTTON = /<div class="button-roll\b[^"]*"[^>]*>(?:(?!<div\b)[\s\S])*?<\/div>/g;

/** Old cards stay to be read. Their buttons have nothing behind them any more. */
function convertMessage(doc, { context: { notes } }) {
  if (typeof doc.content !== "string") return;
  const content = doc.content.replace(DEAD_BUTTON, "");
  if (content === doc.content) return;
  doc.content = content;
  notes.count("chatButtons");
}

function checkMacro(doc, { where, context: { notes } }) {
  if (doc.type === "script" && doc.command?.trim()) notes.add("macro", { where });
}

function convertSetting(doc, { context: { notes } }) {
  if (doc.key?.startsWith(`${OLD_SYSTEM}.`)) {
    notes.add("setting", { where: [doc.key] });
    return DROP;
  }
  if (doc.key !== "core.sheetClasses" || typeof doc.value !== "string") return;
  const byDocument = parse(doc.value);
  if (!isObject(byDocument)) return;
  // Which sheet opens which type. Those of the old system do not exist any more.
  let isChanged = false;
  for (const sheets of Object.values(byDocument).filter(isObject))
    for (const [type, sheet] of Object.entries(sheets)) {
      if (!String(sheet).startsWith(`${OLD_SYSTEM}.`)) continue;
      delete sheets[type];
      notes.count("sheetChoices");
      isChanged = true;
    }
  if (isChanged) doc.value = JSON.stringify(byDocument);
}

function parse(json) {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}
