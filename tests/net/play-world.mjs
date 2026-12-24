/**
 * A running fight of fake documents, to play cards in. Requests go the whole way: askGM, the queue, the real handlers of
 * cards, checks and fights, the real gate, applyChanges. Foundry is replaced by documents of plain data. Call `setUp` before
 * each test: it begins a fight, and the hero, a linked character with two tokens, has the turn.
 */
import fs from "node:fs";
import { expect, vi } from "vitest";
import { CONDITIONS } from "../../src/rules/conditions.mjs";
import * as t from "../scripting/helpers.mjs";
import { applyUpdate, operators } from "./operators.mjs";

export const written = [];
class BaseCombat {
  prepareDerivedData() {}
}
class ActiveEffect {
  static registry = { refresh: async () => {} };
  static implementation = ActiveEffect;
}
const Base = class {};
const fields = new Proxy({}, { get: () => Base });
const readPath = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
const json = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const readFile = (path) => JSON.parse(fs.readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const en = readFile("lang/en.json");
const { documentTypes } = readFile("system.json");
const say = (key, data = {}) => {
  const words = readPath(en, key);
  if (!words) throw new Error(`No text ${key}`);
  return words.replace(/\{(\w+)\}/g, (_match, name) => String(data[name]));
};

export let documents;
/** What the next dice show; 5 when there is nothing left. */
export const faces = [];
export const warnings = [];
let asker;
let count = 0;
export const newId = () => String((count += 1)).padStart(16, "0");

vi.stubGlobal("foundry", {
  abstract: { TypeDataModel: Base },
  data: { fields, operators },
  documents: { Combat: BaseCombat, Combatant: Base, Actor: Base, Item: Base, ActiveEffect },
});
const COMBAT = await import("../../src/documents/combat.mjs");

export const GM = { id: "gm", name: "GM", isGM: true, viewedScene: "s" };
export const PLAYER = { id: "player", name: "Player", isGM: false, viewedScene: "s" };
export const OTHER = { id: "other", name: "Other", isGM: false, viewedScene: "s" };

/** A document as the server keeps it: what is written comes out as new objects. */
export const asDocument = (documentName, uuid, data) => {
  const document = Object.assign(data, { documentName, uuid, id: uuid.split(".").at(-1), pack: null });
  document.constructor = Cleaning;
  document.parent ??= null;
  if (!("_source" in document)) Object.defineProperty(document, "_source", { get: () => document });
  document.testUserPermission ??= (user) =>
    user.isGM || (document.owners ?? document.parent?.owners ?? []).includes(user.id);
  document.updateSource = (update) =>
    Object.fromEntries(
      Object.entries(update).filter(([path, value]) => json(readPath(document, path)) !== json(value)),
    );
  documents.set(uuid, document);
  return document;
};
/** The keys that `keyed` fields of src/data/combat-models.mjs take. */
const KEYS = { dice: /^[a-zA-Z0-9]{16}$/, states: /^\d{1,4}$/ };
/** As Foundry does: what the model does not have is left out. Here only fights and actors have all their fields. */
class Cleaning {
  static cleanData(update, _options, { model }) {
    const isKnown = (path) => {
      const keys = path.split(".");
      const last = keys.pop();
      if (model.documentName === "Combat" && keys.length === 2) return KEYS[keys[1]]?.test(last) ?? true;
      if (!["Combat", "Actor"].includes(model.documentName)) return true;
      return last in (keys.length ? readPath(model, keys.join(".")) : model);
    };
    return Object.fromEntries(Object.entries(update).filter(([path]) => isKnown(path)));
  }
}

const applyTo = (document, update) => applyUpdate(document, update, json);

const POOLS = { strikeDice: 5, chargeDice: 6, threatDice: 0, edgeDice: 0, guardDice: 0, reroll: 0 };
/** Of an actor that copies were made from, `originals` are their cards as they were on it. */
function cardsOf() {
  const cards = [];
  const originals = new Map();
  const get = (id) => cards.find((card) => card.id === id) ?? originals.get(id);
  return Object.assign(cards, { originals, get });
}
export function addActor(id, type, { uuid = `Actor.${id}`, owners = [], system, ...more } = {}) {
  const actor = asDocument("Actor", uuid, {
    ...{ name: id, type, owners, isToken: false, items: cardsOf(), effects: [] },
    prototypeToken: { disposition: type === "character" ? 1 : -1, actorLink: true },
    system: {
      ...{ ...POOLS, health: { value: 0, max: 3 }, counter: { value: 0 }, defense: 1, powerScale: 0 },
      ...(type === "character" && { actionDice: 2, actionDiceMax: 2 }),
      ...system,
      get isDefeated() {
        return this.health.value >= this.health.max;
      },
    },
    hasPlayerOwner: owners.length > 0,
    get appliedEffects() {
      return this.effects;
    },
    get statuses() {
      return new Set(this.effects.flatMap(({ statuses }) => [...statuses]));
    },
    ...more,
  });
  actor.getDependentTokens = () => scene.tokens.filter((token) => token.actor === actor);
  return actor;
}

/** Players see it, but it is not theirs. */
const seen = (user, level) => user.isGM || level !== "OWNER";
export const scene = { id: "s", name: "Scene", active: true, tokens: [], flags: {}, testUserPermission: seen };
export function addToken(id, actor) {
  const token = asDocument("Token", `Scene.s.Token.${id}`, {
    ...{ name: `${actor.name} ${id}`, hidden: false, disposition: actor.prototypeToken.disposition },
    ...{ actor, baseActor: actor, parent: scene, owners: actor.owners },
  });
  scene.tokens.push(token);
  return token;
}
function addCopy(id, base) {
  const token = addToken(id, base);
  token.actor = addActor(base.name, base.type, {
    ...{ uuid: `${token.uuid}.Actor.${base.id}`, isToken: true, token, parent: token, owners: base.owners },
  });
  return token;
}

const ROLLS = {
  strike: { roll: "2d", parsedRoll: { dice: 2, modifier: 0 }, sdl: 3, targets: 2, damage: "physical" },
  achievement: { roll: "2d", parsedRoll: { dice: 2, modifier: 0 }, sdl: 3 },
  maneuver: {
    ...{ roll: "3d", parsedRoll: { dice: 3, modifier: 0 }, basicManeuver: true },
    gainTable: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 2 },
  },
};
export function addItem(actor, name, type, { slots, actionTypes = [], ...system } = {}) {
  const item = asDocument("Item", `${actor.uuid}.Item.${name.replaceAll(" ", "")}`, {
    ...{ name, type, img: "i.webp", parent: actor, actor, isAction: true },
    system: {
      ...{ cost: 0, useLimit: { times: null, per: "fight" }, ...ROLLS[type], script: t.script(slots) },
      ...(type === "boost" && { actionTypes: new Set(actionTypes) }),
      ...system,
      get hasScripts() {
        return Object.values(this.script).some((blocks) => blocks.length > 0);
      },
    },
  });
  actor.items.push(item);
  if (actor.isToken)
    actor.token.baseActor.items.originals.set(item.id, { type, _source: { system: json(item.system) } });
  return item;
}

export function addEffect(actor, id, strength, _id = newId()) {
  const flags = strength ? { "animaprime-reboot": { strength } } : {};
  return bring(actor, { _id, name: id, statuses: [id], flags });
}
/** @param {object} source  As the server keeps it. */
export function addEffectFrom(actor, source) {
  const effect = asDocument("ActiveEffect", `${actor.uuid}.ActiveEffect.${source._id}`, {
    ...{ ...source, parent: actor, active: !source.disabled, statuses: new Set(source.statuses) },
    toObject: () => ({ ...json(source), statuses: [...effect.statuses], flags: json(effect.flags), _stats: {} }),
  });
  actor.effects.push(effect);
  return effect;
}

export function addFight(id, tokens) {
  const combatants = tokens.map((token) => ({ tokenId: token.id, token, actor: token.actor }));
  for (const [i, one] of combatants.entries())
    Object.assign(one, { id: `${id}${i}`, hidden: false, defeated: false, isDefeated: false });
  Object.defineProperty(combatants, "contents", { get: () => [...combatants] });
  const fight = asDocument("Combat", `Combat.${id}`, Object.assign(new COMBAT.AnimaPrimeCombat(), { combatants }));
  Object.assign(fight, {
    system: {
      ...{
        round: 0,
        uses: [],
        actions: [],
        boosts: [],
        once: [],
        states: {},
        cards: [],
        dice: {},
        step: "",
        members: [],
        tokens: [],
        entered: [],
      },
      turn: { side: "friendly", acting: null, acted: [], joined: [], extra: [], lost: [], more: [] },
      get hasBegun() {
        return this.round > 0;
      },
    },
    ...{ round: 0, turn: null },
  });
  for (const one of combatants) asDocument("Combatant", `${fight.uuid}.Combatant.${one.id}`, one).parent = fight;
  globalThis.game.combats.contents.push(fight);
  return fight;
}

/** The copies of an actor that unlinked tokens stand for. */
const copiesOf = (actor) =>
  scene.tokens.filter((token) => token.baseActor === actor && token.actor !== actor).map((token) => token.actor);
/** An effect comes on an actor, and on the copies that inherit it: not on one that has it, or had it and lost it. */
function bring(actor, source) {
  actor.lost?.delete(source._id);
  for (const copy of copiesOf(actor))
    if (!copy.lost?.has(source._id) && !copy.effects.some(({ id }) => id === source._id))
      addEffectFrom(copy, source).isInherited = true;
  return addEffectFrom(actor, source);
}
/** It goes, for the copies too that have it from the actor alone. Not when it is not there any more. */
function drop(actor, ids) {
  if (!ids.every((id) => actor.effects.some((effect) => effect.id === id))) throw new Error("No such effect");
  actor.effects = actor.effects.filter(({ id }) => !ids.includes(id));
  if (actor.isToken) {
    const isAbove = (id) => actor.token.baseActor.effects.some((effect) => effect.id === id);
    actor.lost = new Set([...(actor.lost ?? []), ...ids.filter(isAbove)]);
  }
  for (const copy of copiesOf(actor))
    copy.effects = copy.effects.filter(({ id, isInherited }) => !(isInherited && ids.includes(id)));
}

/** The server refuses a whole batch when one of its documents is there already, also when the batch deletes that one. */
function refuseTwice({ action, documentName, parent, data, keepId }) {
  if (action !== "create" || (documentName === "ActiveEffect" && !keepId)) return;
  const ids = data.map(({ _id }) => _id).filter(Boolean);
  const isThere = (id) =>
    documentName === "ActiveEffect"
      ? parent.effects.some((effect) => effect.id === id)
      : documents.has(`${documentName}.${id}`);
  const twice = ids.find((id, i) => isThere(id) || ids.indexOf(id) !== i);
  if (twice) throw new Error(`The _id [${twice}] already exists within the parent collection`);
}

/** Each part is looked at before anything is written, and once more as its turn comes: then what came before is written. */
async function modifyBatch(operations) {
  operations.forEach(refuseTwice);
  written.push(operations);
  return operations.map(({ action, documentName, parent, updates, data, ids, keepId }) => {
    if (action === "create")
      return data.map((source) => {
        if (documentName === "ActiveEffect") {
          // Without `keepId` the server gives ids of its own.
          const _id = (keepId && source._id) || newId();
          refuseTwice({ action, documentName, parent, data: [{ _id }], keepId: true });
          return bring(parent, { flags: {}, ...json(source), _id });
        }
        const { _id, author, ...message } = source;
        // What the model of a strike has from the start.
        const system = { rerolls: 0, ...(message.type === "strike" && { targets: [] }), ...json(message.system) };
        Object.defineProperty(system, "toObject", { value: () => json(system) });
        const user = [GM, PLAYER, OTHER].find(({ id }) => id === author);
        const known = { timestamp: Date.now(), ...message, author: user, system, owners: [] };
        return asDocument("ChatMessage", `ChatMessage.${_id}`, known);
      });
    if (action === "delete") {
      if (documentName === "Combat")
        globalThis.game.combats.contents = globalThis.game.combats.contents.filter(({ id }) => !ids.includes(id));
      else drop(parent, ids);
      return ids;
    }
    return updates.map((update) => {
      if (Object.keys(update).length < 2) throw new Error("An update of nothing");
      const isMeant = (one) => one.documentName === documentName && (one.parent ?? null) === parent;
      const found = [...documents.values()].find((one) => isMeant(one) && one.id === update._id);
      applyTo(found, update);
      // Whatever is changed on a copy is its own from then on.
      delete found.isInherited;
      return found;
    });
  });
}

let channel;
/** The GM's page as it is after a reload: every module anew, with nothing it knew. */
export async function loadGM() {
  vi.resetModules();
  channel = await import("../../src/net/queries.mjs");
  const { actionQueries } = await import("../../src/net/use-action.mjs");
  const { fightQueries } = await import("../../src/net/fight.mjs");
  const { checkQueries } = await import("../../src/net/checks.mjs");
  const { mayActNow } = await import("../../src/net/turn-gate.mjs");
  vi.stubGlobal("CONFIG", {
    ...{ queries: {}, sounds: {}, specialStatusEffects: { DEFEATED: "dead" } },
    statusEffects: Object.fromEntries(
      CONDITIONS.map(({ id }) => [id, { name: `ANIMAPRIME.Condition.${id}`, img: "" }]),
    ),
  });
  channel.registerQueries({ ...actionQueries({ mayActNow }), ...fightQueries, ...checkQueries });
  await channel.startAnswering();
}

export const ask = (name, data, { as = PLAYER, id = newId() } = {}) => {
  asker = as;
  return channel.askGM(name, data, { id });
};
export async function expectRefusal(request, key, data) {
  const before = written.length;
  await expect(request).rejects.toMatchObject({ code: "refused", message: say(`ANIMAPRIME.${key}`, data) });
  expect(written).toHaveLength(before);
}

export let hero;
export let mate;
export let foe;
export let tokens;
export let fight;
export let slash;
export let power;

export async function setUp() {
  table.hasOneAction = false;
  documents = new Map();
  scene.tokens = [];
  written.length = 0;
  faces.length = 0;
  warnings.length = 0;
  const query = (user) => async (name, data) =>
    json((await globalThis.CONFIG.queries[name](json(data), { user: user() })) ?? null);
  vi.stubGlobal("game", {
    system: { documentTypes },
    user: { ...GM, isActiveGM: true, hasPermission: () => true, query: query(() => GM) },
    users: Object.assign([GM, PLAYER, OTHER], { activeGM: { query: query(() => asker) } }),
    i18n: { localize: say, format: say },
    messages: {
      get: (id) => documents.get(`ChatMessage.${id}`),
      map: (change) => [...documents.values()].filter((one) => one.documentName === "ChatMessage").map(change),
      filter: (test) => [...documents.values()].filter((one) => one.documentName === "ChatMessage" && test(one)),
    },
    combats: { contents: [] },
    // As in Foundry: since the start of the world. The time of day is in messages and in what users did last.
    time: { serverTime: 1000 },
  });
  vi.stubGlobal("ui", { notifications: { warn: (text) => warnings.push(text) } });
  vi.stubGlobal("CONST", { ACTIVE_EFFECT_SHOW_ICON: { ALWAYS: 2 } });
  class Die {
    randomFace = () => faces.shift() ?? 5;
  }
  Object.assign(globalThis.foundry, {
    dice: { terms: { Die } },
    utils: {
      randomID: newId,
      fromUuidSync: (uuid) => documents.get(uuid) ?? null,
      getProperty: readPath,
      setProperty: (object, path, value) => applyTo(object, { [path]: new operators.ForcedReplacement(value) }),
      hasProperty: (object, path) => path in object,
      isEmpty: (object) => !Object.keys(object).length,
      deepClone: json,
      getDocumentClass: () => class {},
    },
  });
  Object.assign(globalThis.foundry.documents, {
    modifyBatch,
    ChatMessage: { getSpeaker: ({ token }) => ({ token: token.id }) },
  });
  await loadGM();

  hero = addActor("hero", "character", { owners: ["player"] });
  mate = addActor("mate", "character", { owners: ["other"] });
  foe = addActor("foe", "adversity");
  tokens = { h1: addToken("h1", hero), h2: addToken("h2", hero), m1: addToken("m1", mate) };
  Object.assign(tokens, { a1: addCopy("a1", foe), a2: addCopy("a2", foe) });
  fight = addFight("f", Object.values(tokens));
  await ask("startFight", { combat: fight.uuid, step: "" }, { as: GM });
  hero.system.strikeDice = 5;
  for (const { actor } of Object.values(tokens)) actor.system.chargeDice = 6;
  await take(tokens.h1);
  slash = addItem(hero, "Slash", "strike");
  power = addItem(hero, "Power Strike", "boost", {
    ...{ cost: 2, actionTypes: ["strike"] },
    slots: { before: [t.forEach(t.changeRoll("dice", 2))] },
  });
  written.length = 0;
}

export const take = (token, of = fight) =>
  ask("takeTurn", { combatant: of.combatants.find((one) => one.token === token).uuid }, { as: GM });
export const step = (name, of = fight, as = GM) => ask(name, { combat: of.uuid, step: of.system.step }, { as });
/** Whether a turn has one action only (Q65). Most tests are about something else and use several cards in one. */
export const table = { hasOneAction: false };
export const use = (item, { unit = tokens.h1, targets = [], as = PLAYER, id, ...more } = {}) => {
  if (!table.hasOneAction) for (const { system } of globalThis.game.combats.contents) system.actions = [];
  return ask(
    "useAction",
    {
      ...{ unit: unit.uuid, item: item.uuid, ...more },
      targets: targets.map((token) => ({ unit: token.uuid })),
    },
    { as, id },
  );
};
export const cardOf = ({ message }) => documents.get(message);
/** Uses a card as the player's page does: opened first when a script has something to do before the roll. */
export async function play(item, { targets = [], ...more } = {}) {
  const opened = await use(item, { targets, open: true, ...more });
  if (!opened.message) return use(item, { targets, ...more });
  return ask("useAction", { message: opened.message, targets: targets.map(() => ({})) }, { as: more.as });
}
