/**
 * A world of fake actors, tokens and cards for the queries about actors. A request goes the whole way: askGM, the queue,
 * the handler, applyChanges. Only Foundry is replaced. What it really does was seen with its own client classes in Node
 * (WP-017) and is for the steps in Foundry.
 */
import fs from "node:fs";
import { vi } from "vitest";
import { ACTION_TYPES, SYSTEM_ID } from "../../src/config/constants.mjs";

const read = (path) => JSON.parse(fs.readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const TEXTS = read("lang/en.json");
const getProperty = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
const text = (key) => getProperty(TEXTS, key) ?? key;
/** What Foundry itself calls things, in English. */
export const CORE_TEXTS = { DOCUMENT: { CopyOf: "{name} (Copy)" } };
const json = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

class ForcedDeletion {}
class ForcedReplacement {
  static create = (value) => Object.assign(new this(), { value });
}

export const GM = { id: "gm", name: "GM", isGM: true };
export const PLAYER = { id: "player", name: "Player", isGM: false };

/** @type {{ asker: object, requests: object[][], documents: Map<string, object>, beforeCards: () => void }} */
export const world = {};

class FakeDocument {
  static cleanData = (update) => update;

  constructor(documentName, uuid, data) {
    Object.assign(this, { documentName, uuid, id: uuid.split(".").at(-1), pack: null, parent: null }, data);
    this._source ??= this;
    world.documents.set(uuid, this);
  }

  testUserPermission(user) {
    return user.isGM || (this.actor ?? this).owner === user.id;
  }

  updateSource(update) {
    return Object.fromEntries(Object.entries(update).filter(([path, value]) => getProperty(this, path) !== value));
  }

  toObject() {
    return json(this.data);
  }

  apply(update) {
    for (const [path, value] of Object.entries(update)) {
      if (path === "_id") continue;
      const keys = path.split(".");
      const last = keys.pop();
      const holder = keys.length ? getProperty(this, keys.join(".")) : this;
      if (value instanceof ForcedDeletion) delete holder[last];
      else if (value instanceof ForcedReplacement) holder[last] = value.value;
      else holder[last] = value;
    }
  }
}

let count = 0;
export function addItem(actor, data) {
  const id = `item${(count += 1)}`;
  const item = new FakeDocument("Item", `${actor.uuid}.Item.${id}`, {
    ...{ _stats: { compendiumSource: null }, sort: 0, system: {} },
    ...json(data),
    ...{ parent: actor, actor, isAction: ACTION_TYPES.includes(data.type), data },
  });
  actor.items.push(item);
  return item;
}

export function addActor(
  name,
  { type = "character", items = [], uuid = `Actor.${name}`, isNew = false, ...data } = {},
) {
  const actor = new FakeDocument("Actor", uuid, {
    ...{ name, type, isToken: false, token: null, owner: null, system: { enableEdit: false }, items: [] },
    ...{ flags: isNew ? { [SYSTEM_ID]: { isNew } } : {}, prototypeToken: { name } },
    getDependentTokens: ({ concreteOnly } = {}) => {
      const isMeant = (one) => one.documentName === "Token" && one.baseActor === actor;
      return [...world.documents.values()].filter((one) => isMeant(one) && !(concreteOnly && one.isPreview));
    },
    ...data,
  });
  for (const item of items) addItem(actor, item);
  if (!actor.isToken && !actor.pack) globalThis.game.actors.push(actor);
  return actor;
}

/** @param {object} [delta]  What an unlinked token has of its own: `name`, `items`. Its actor has no prototype of its own. */
export function addToken(scene, name, baseActor, { actorLink = true, delta } = {}) {
  const uuid = `Scene.${scene.id}.Token.${name}`;
  const token = new FakeDocument("Token", uuid, { name, parent: scene, baseActor, actorLink, delta });
  if (actorLink) token.actor = baseActor;
  else {
    const { type, prototypeToken } = baseActor;
    const own = { type, prototypeToken, items: delta?.items, isToken: true, token };
    token.actor = addActor(delta?.name ?? baseActor.name, { ...own, uuid: `${uuid}.Actor.${baseActor.id}` });
  }
  scene.tokens.push(token);
  return token;
}

/** The cards of a compendium, in the arbitrary order in which Foundry hands them out. */
function packOf(name) {
  const pack = `${SYSTEM_ID}.${name}`;
  const files = fs.readdirSync(new URL(`../../packs-src/${name}`, import.meta.url));
  const cards = files.map((file) => {
    const data = read(`packs-src/${name}/${file}`);
    const uuid = `Compendium.${pack}.Item.${data._id}`;
    return { ...data, uuid, pack, isAction: true, toObject: () => json(data) };
  });
  const getDocuments = async () => {
    world.beforeCards();
    return cards.toReversed();
  };
  return [pack, { cards, getDocuments }];
}

function run({ action, documentName, parent, updates, ids, data }) {
  if (action === "create") return data.map((one) => addItem(parent, one)).toReversed();
  if (action === "delete") {
    parent.items = parent.items.filter(({ id }) => !ids.includes(id));
    return ids;
  }
  return updates.map((update) => {
    const isMeant = (one) => one.documentName === documentName && (one.parent ?? null) === parent;
    const found = [...world.documents.values()].find((one) => isMeant(one) && one.id === update._id && !one.isToken);
    found.apply(update);
    return found;
  });
}

/** Call before each test, with the handlers to register. */
export function setUpWorld() {
  Object.assign(world, { asker: GM, requests: [], documents: new Map(), beforeCards: () => {} });
  const query = (user) => async (name, data) =>
    json((await globalThis.CONFIG.queries[name](json(data), { user: user() })) ?? null);
  const gm = { ...GM, isActiveGM: true, query: query(() => GM), hasPermission: () => true };
  vi.stubGlobal("CONFIG", { queries: {} });
  vi.stubGlobal("game", {
    user: gm,
    users: { activeGM: { query: query(() => world.asker) } },
    i18n: { localize: text, format: text, translations: CORE_TEXTS, _fallback: {} },
    actors: [],
    model: { Actor: { npc: {} } },
    scenes: { contents: [] },
    combats: { contents: [] },
    messages: [],
    packs: new Map([packOf("basic-actions"), packOf("basic-vehicle-actions")]),
  });
  vi.stubGlobal("foundry", {
    documents: {
      modifyBatch: async (operations) => {
        world.requests.push(operations);
        return operations.map(run);
      },
    },
    data: { operators: { ForcedDeletion, ForcedReplacement } },
    utils: {
      // Answers are remembered by request id for as long as the module lives, so across tests.
      randomID: () => crypto.randomUUID().replaceAll("-", "").slice(0, 16),
      fromUuidSync: (uuid) => world.documents.get(uuid) ?? null,
      hasProperty: (object, path) => path in object,
      isEmpty: (object) => !Object.keys(object).length,
      deepClone: json,
      getDocumentClass: () => class {},
      getProperty,
    },
  });
}

export function addScene(id) {
  const scene = { id, tokens: [] };
  globalThis.game.scenes.contents.push(scene);
  return scene;
}

export { text };
