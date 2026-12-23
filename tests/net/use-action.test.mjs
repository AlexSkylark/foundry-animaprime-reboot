import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as t from "../scripting/helpers.mjs";

// The query goes the whole way: askGM, the queue, the handler, applyChanges. Only Foundry is replaced: by documents that
// hold plain data and a server that writes it. What the numbers must be is in action-logic.test.mjs; here it is who may
// ask, what is found, and that one request is one write. That Foundry does the same is for the rows of WP-014 in
// work/smoke-checklist.md.

class AnyField {}
class TypeDataModel {}
const fields = new Proxy({}, { get: () => AnyField });
vi.stubGlobal("foundry", { abstract: { TypeDataModel }, data: { fields } });

const en = JSON.parse(fs.readFileSync(new URL("../../lang/en.json", import.meta.url), "utf8"));
const TEXTS = en.ANIMAPRIME;

const GM = { id: "gm", name: "GM", isGM: true };
const PLAYER = { id: "player", name: "Player", isGM: false };
const OTHER = { id: "other", name: "Other", isGM: false };
const SECOND_GM = { id: "gm2", name: "Assistant", isGM: true };

let documents;
/** By id. The one named "scene" is active. */
let scenes;
let asker;
/** One entry for each write to the server. */
let writes;
let faces;
let warnings;

const readPath = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
const copy = (value) => JSON.parse(JSON.stringify(value));

class FakeDocument {
  static cleanData = (update) => update;

  constructor(documentName, uuid, data) {
    Object.assign(this, { documentName, uuid, id: uuid.split(".").at(-1), parent: null, pack: null, ...data });
    documents.set(uuid, this);
  }

  get _source() {
    return this;
  }

  /** Items go by their actor. */
  testUserPermission(user) {
    return user.isGM || (this.owners ?? this.parent?.owners ?? []).includes(user.id);
  }

  updateSource(update) {
    return Object.fromEntries(
      Object.entries(update).filter(([path, value]) => JSON.stringify(readPath(this, path)) !== JSON.stringify(value)),
    );
  }

  apply(update) {
    for (const [path, value] of Object.entries(update)) {
      if (path === "_id") continue;
      const keys = path.split(".");
      const last = keys.pop();
      const target = keys.length ? readPath(this, keys.join(".")) : this;
      target[last] = target[last] instanceof Set ? new Set(value) : value;
    }
  }
}

const COUNTS = { strikeDice: 5, chargeDice: 4, threatDice: 0, edgeDice: 0, guardDice: 0, reroll: 0 };

function actorData(type, system) {
  const own = type === "goal" ? { progressDice: 0, completed: false, completions: 0, difficulty: 5 } : COUNTS;
  return {
    ...{ type, isToken: false, items: [], effects: [] },
    prototypeToken: { disposition: type === "character" ? 1 : -1, actorLink: true },
    system: { ...own, health: { value: 0, max: 3 }, counter: { value: 0 }, defense: 1, powerScale: 0, ...system },
    /** Effects that come with an item. */
    transferred: [],
    get appliedEffects() {
      return [...this.effects, ...this.transferred].filter(({ active }) => active);
    },
    get statuses() {
      return new Set(this.appliedEffects.flatMap((effect) => [...effect.statuses]));
    },
  };
}

function addActor(id, type, { owners = [], system, uuid = `Actor.${id}`, ...data } = {}) {
  const actor = new FakeDocument("Actor", uuid, { name: id, owners });
  Object.defineProperties(actor, Object.getOwnPropertyDescriptors(actorData(type, system)));
  return Object.assign(actor, data);
}

/** A scene with those who may see it. */
class FakeScene {
  constructor(id, viewers = []) {
    Object.assign(this, { id, viewers, active: id === "scene", tokens: [] });
  }

  testUserPermission(user, level) {
    return user.isGM || (level === "LIMITED" && this.viewers.includes(user.id));
  }
}

function addToken(id, actor, { hidden = false, disposition = actor.prototypeToken.disposition, on = "scene" } = {}) {
  const scene = (scenes[on] ??= new FakeScene(on));
  const token = new FakeDocument("Token", `Scene.${on}.Token.${id}`, {
    ...{ name: `${actor.name} (${id})`, hidden, disposition, actor, baseActor: actor, parent: scene },
    owners: actor.owners,
  });
  scene.tokens.push(token);
  actor.getDependentTokens = () =>
    [...documents.values()].filter((one) => one.documentName === "Token" && one.actor === actor);
  return token;
}

/** An unlinked token, with an actor of its own. */
function addCopy(id, base, options) {
  const token = addToken(id, base, options);
  const { owners, type } = base;
  token.actor = addActor(base.id, type, {
    uuid: `${token.uuid}.Actor.${base.id}`,
    isToken: true,
    token,
    parent: token,
    owners,
  });
  return token;
}

function addItem(actor, id, type, system = {}) {
  const item = new FakeDocument("Item", `${actor.uuid}.Item.${id}`, { name: id, img: "i.webp", type, parent: actor });
  item.system = { cost: 0, ...system };
  item.isAction = type !== "skill" && type !== "resistance";
  actor.items.push(item);
  return item;
}

const addStrike = (actor, system) =>
  addItem(actor, "slash", "strike", {
    ...{ roll: "2d", parsedRoll: { dice: 2, modifier: 0 }, sdl: 3, targets: 2, damage: "physical", ...system },
  });
const addManeuver = (actor, system) =>
  addItem(actor, "move", "maneuver", {
    ...{ roll: "3d", parsedRoll: { dice: 3, modifier: 0 }, gainTable: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 2 } },
    ...{ basicManeuver: true, ...system },
  });

function addEffect(actor, id, statuses, { active = true } = {}) {
  const effect = new FakeDocument("ActiveEffect", `${actor.uuid}.ActiveEffect.${id}`, {
    parent: actor,
    active,
    flags: {},
  });
  effect.statuses = new Set(statuses);
  actor.effects.push(effect);
  return effect;
}

/** A card with a script. `slots` is what each does. */
function addScript(item, slots) {
  Object.assign(item.system, { script: t.script(slots), hasScripts: true });
  return item;
}

/** A running fight of these tokens, each with a combatant of its own. */
function addFight(tokens, { round = 1 } = {}) {
  const fight = new FakeDocument("Combat", `Combat.${newId()}`, {});
  fight.combatants = tokens.map((token) => {
    const data = { token, tokenId: token.id, actor: token.actor, parent: fight, defeated: false };
    return new FakeDocument("Combatant", `${fight.uuid}.Combatant.${token.id}`, data);
  });
  const members = [...new Set(tokens.map(({ actor }) => actor.uuid))];
  fight.system = {
    hasBegun: true,
    members,
    round,
    uses: [],
    boosts: [],
    actions: [],
    log: [],
    dice: [],
    turn: { acting: null, joined: [] },
  };
  // As AnimaPrimeCombat has it.
  fight.turnOf = () => fight.system.turn.acting && { unit: fight.system.turn.acting, mark: "this turn" };
  globalThis.game.combats.contents.push(fight);
  return fight;
}

class FakeMessage extends FakeDocument {
  constructor(data) {
    super("ChatMessage", `ChatMessage.${data._id}`, {});
    const author = [GM, PLAYER, OTHER].find(({ id }) => id === data.author);
    const system = { rerolls: 0, ...copy(data.system) };
    Object.defineProperty(system, "toObject", { value: () => copy(system) });
    Object.assign(this, { timestamp: Date.now(), whisper: [], blind: false }, data, { author, system });
  }
}

/** Writes all, as the server does. */
async function modifyBatch(operations) {
  writes.push(operations);
  return operations.map(({ action, documentName, parent, updates, data, ids, keepId }) => {
    if (documentName === "ActiveEffect" && action === "create")
      return data.map(({ statuses, ...source }) => Object.assign(addEffect(parent, newId(), statuses), source));
    // Without `keepId` the server gives an id of its own.
    if (action === "create")
      return data.map((source) => new FakeMessage(keepId ? source : { ...source, _id: newId() }));
    if (action === "delete") {
      const gone = parent.effects.filter(({ id }) => ids.includes(id));
      parent.effects = parent.effects.filter((effect) => !gone.includes(effect));
      return gone;
    }
    return updates.map((update) => {
      const all = [...documents.values()];
      const written = all.find((d) => d.documentName === documentName && d.parent === parent && d.id === update._id);
      written.apply(update);
      return written;
    });
  });
}

const config = () => ({
  ...{ queries: {}, sounds: { dice: "dice.wav" }, specialStatusEffects: { DEFEATED: "dead" } },
  statusEffects: Object.fromEntries(
    ["shielded", "marked", "hexed", "burning", "bleeding", "poisoned"].map((id) => [
      id,
      { name: `ANIMAPRIME.Condition.${id}`, img: `${id}.svg` },
    ]),
  ),
});

let channel;
/** The GM's page after a reload: every module anew, with nothing it knew. */
async function reloadGM(gates) {
  vi.resetModules();
  channel = await import("../../src/net/queries.mjs");
  const { actionQueries } = await import("../../src/net/use-action.mjs");
  const { checkQueries } = await import("../../src/net/checks.mjs");
  vi.stubGlobal("CONFIG", config());
  // Nobody has a turn here, so there is none to write a use down for.
  const all = { recordUse: () => [], ...gates };
  channel.registerQueries({ ...actionQueries(all), ...checkQueries });
  await channel.startAnswering();
}

let lastId = 0;
const newId = () => String((lastId += 1)).padStart(16, "0");
const ask = (name, data, id = newId()) => channel.askGM(name, data, { id });
const messages = () => [...documents.values()].filter(({ documentName }) => documentName === "ChatMessage");
const message = ({ message: uuid }) => documents.get(uuid);

let hero;
let heroToken;
let foe;
let foeToken;

beforeEach(async () => {
  documents = new Map();
  scenes = {};
  asker = PLAYER;
  for (const user of [GM, PLAYER, OTHER]) user.viewedScene = "scene";
  writes = [];
  warnings = [];
  faces = [];
  const query = (user) => async (name, data) =>
    copy((await globalThis.CONFIG.queries[name](copy(data), { user: user() })) ?? null);
  const gm = { ...GM, isActiveGM: true, query: query(() => GM), hasPermission: () => true };
  const localize = (key, data = {}) =>
    (readPath(en, key) ?? key).replace(/\{(\w+)\}/g, (_match, name) => String(data[name]));
  vi.stubGlobal("game", {
    user: gm,
    users: Object.assign([GM, PLAYER, SECOND_GM], { activeGM: { query: query(() => asker) } }),
    i18n: { localize, format: localize },
    messages: {
      get: (id) => documents.get(`ChatMessage.${id}`),
      map: (change) => messages().map(change),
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
  class ChatMessage {
    static getSpeaker = ({ token }) => ({ token: token.id, alias: token.name });
  }
  vi.stubGlobal("foundry", {
    ...{ abstract: { TypeDataModel }, data: { fields } },
    dice: { terms: { Die } },
    documents: { modifyBatch, ChatMessage },
    utils: {
      randomID: newId,
      fromUuidSync: (uuid) => documents.get(uuid) ?? null,
      getProperty: readPath,
      hasProperty: (object, path) => path in object,
      isEmpty: (object) => !Object.keys(object).length,
      deepClone: copy,
      getDocumentClass: () => class {},
    },
  });
  await reloadGM();

  hero = addActor("hero", "character", { owners: ["player"], system: { actionDice: 2 } });
  heroToken = addToken("h1", hero);
  foe = addActor("foe", "adversity");
  foeToken = addToken("f1", foe);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const strikeAt = (item, ...targets) => ({
  ...{ unit: heroToken.uuid, item: item.uuid },
  targets: targets.map((token) => ({ unit: token.uuid, strikeDice: 1 })),
});

async function expectRefusal(request, text) {
  await expect(request).rejects.toMatchObject({ code: "refused", message: text });
  expect(writes).toEqual([]);
}

describe("using a card", () => {
  it("writes the card and one update for each being in one go, for a player and for a GM", async () => {
    const slash = addStrike(hero, { cost: 1 });
    foe.system.defense = 0;
    addEffect(foe, "shield", ["shielded"]);
    addEffect(foe, "worn", ["shielded"], { active: false });
    foe.transferred.push({ active: true, flags: {}, statuses: new Set(["marked"]) });
    addEffect(foe, "odd", ["prone", "burning"]);
    const answer = await ask("useAction", strikeAt(slash, foeToken));
    expect(answer).toMatchObject({ state: "committed", notices: [] });
    expect(writes).toHaveLength(1);
    const [operations] = writes;
    expect(operations.map(({ action, documentName }) => `${action} ${documentName}`)).toEqual([
      ...["update Actor", "update ActiveEffect", "delete ActiveEffect", "create ChatMessage"],
    ]);
    expect(operations[0].updates).toEqual([
      { _id: "hero", "system.strikeDice": 4, "system.chargeDice": 3 },
      { _id: "foe", "system.strikeDice": 0, "system.health.value": 1 },
    ]);
    expect(foe.effects.map(({ id, statuses }) => [id, [...statuses]])).toEqual([
      ["worn", ["shielded"]],
      ["odd", ["prone"]],
    ]);
    expect(message(answer)).toMatchObject({
      ...{ type: "strike", author: GM, sound: "dice.wav", speaker: { token: "h1", alias: "hero (h1)" } },
      system: { user: "player", unit: heroToken.uuid, item: slash.uuid, name: "slash", boost: null },
    });

    asker = GM;
    await ask("useAction", strikeAt(slash, foeToken));
    expect(writes).toHaveLength(2);
    expect(warnings).toEqual([]);
    expect(foe.system.health.value).toBe(2);
  });

  it("does it once, however often the request comes, also after the GM's client has forgotten it", async () => {
    const slash = addStrike(hero);
    const id = newId();
    const answer = await ask("useAction", strikeAt(slash, foeToken), id);
    expect(await ask("useAction", strikeAt(slash, foeToken), id)).toEqual(answer);
    await reloadGM();
    expect(await ask("useAction", strikeAt(slash, foeToken), id)).toEqual(answer);
    expect(writes).toHaveLength(1);
    expect(messages()).toHaveLength(1);
  });

  it("does not take somebody else's message for the answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const slash = addStrike(hero);
    const system = { user: "player", unit: heroToken.uuid, state: "committed" };
    const forged = new FakeMessage({ _id: newId(), author: "player", type: "strike", system });
    const foreign = new FakeMessage({
      _id: newId(),
      author: "gm",
      type: "strike",
      system: { ...system, user: "other" },
    });
    for (const { _id } of [forged, foreign]) {
      await expect(ask("useAction", strikeAt(slash, foeToken), _id)).rejects.toMatchObject({ code: "failed" });
    }
    expect(writes).toEqual([]);
  });

  it("counts two tokens of one being as one target, and two copies as two", async () => {
    const slash = addStrike(hero);
    await ask("useAction", strikeAt(slash, foeToken, addToken("f2", foe)));
    expect(foe.system.health.value).toBe(1);
    expect(hero.system.strikeDice).toBe(4);
    const [a, b] = ["g1", "g2"].map((id) => addCopy(id, foe));
    const answer = await ask("useAction", strikeAt(slash, a, b));
    expect([a, b, { actor: foe }].map(({ actor }) => actor.system.health.value)).toEqual([1, 1, 1]);
    expect(message(answer).system.targets.map(({ unit }) => unit)).toEqual([a.uuid, b.uuid]);
    expect(message(answer).system.targets[0]).not.toHaveProperty("actor");
  });

  it("lets a being strike itself, and act without a token", async () => {
    const slash = addStrike(hero);
    const answer = await ask("useAction", { ...strikeAt(slash, heroToken), unit: hero.uuid });
    expect(writes[0][0].updates).toEqual([{ _id: "hero", "system.strikeDice": 0, "system.health.value": 1 }]);
    expect(message(answer)).toMatchObject({ speaker: { alias: "hero" }, system: { unit: hero.uuid } });
  });

  it("ends supported with the roll, and leaves what an item gives", async () => {
    addEffect(hero, "help", ["supported"]);
    addEffect(hero, "both", ["supported", "marked"]);
    await ask("useAction", { unit: heroToken.uuid, item: addManeuver(hero).uuid });
    expect(hero.effects.map(({ id, statuses }) => [id, [...statuses]])).toEqual([["both", ["marked"]]]);
    expect(writes).toHaveLength(1);
  });

  it("posts an action without a roll in silence", async () => {
    const answer = await ask("useAction", { unit: heroToken.uuid, item: addItem(hero, "focus", "power").uuid });
    expect(message(answer)).toMatchObject({ type: "action", sound: null, system: { actionType: "power" } });
  });

  it("tells the GM when dice were left out", async () => {
    foe.system.threatDice = 300;
    await ask("useAction", strikeAt(addStrike(hero), foeToken));
    expect(warnings).toEqual([expect.stringContaining("hero (h1): 103 dice")]);
  });

  it("asks whether the unit may act", async () => {
    const key = "ANIMAPRIME.Refusal.NoAction";
    const slash = addStrike(hero);
    await reloadGM({ mayActNow: ({ id }, item) => (id === hero.uuid && item === slash ? { key } : null) });
    await expectRefusal(ask("useAction", strikeAt(slash, foeToken)), TEXTS.Refusal.NoAction);
  });

  it("writes down that a limited card was used, in the same go", async () => {
    const fight = new FakeDocument("Combat", "Combat.fight", { uses: 0 });
    await reloadGM({ recordUse: ({ id }, item) => [{ document: fight, update: { uses: `${id} ${item.id}` } }] });
    await ask("useAction", strikeAt(addStrike(hero), foeToken));
    expect(fight.uses).toBe("Actor.hero slash");
    expect(writes).toHaveLength(1);
  });
});

describe("who is shown a card", () => {
  const GMS = ["gm", "gm2"];
  it.each([
    [undefined, [], false],
    ["public", [], false],
    ["ic", [], false],
    ["gm", [...GMS, "player"], false],
    ["blind", GMS, true],
    ["self", ["player"], false],
    ["ofSomeModule", [...GMS, "player"], false],
    [{ public: true }, [...GMS, "player"], false],
  ])("with the chat set to %s", async (mode, whisper, blind) => {
    const requests = [
      ["useAction", { ...strikeAt(addStrike(hero), foeToken), mode }],
      ["useAction", { unit: heroToken.uuid, item: addItem(hero, "focus", "power").uuid, mode }],
      ["checkSkill", { unit: heroToken.uuid, item: null, difficulty: 3, mode }],
    ];
    for (const [name, data] of requests) {
      const answer = await ask(name, data);
      expect(message(answer)).toMatchObject({ whisper, blind, author: GM, system: { user: "player" } });
      expect(answer.notices).toEqual(blind ? [{ key: "ANIMAPRIME.Action.Blind" }] : []);
    }
    // What it does is the same.
    expect(foe.system.health.value).toBe(1);
  });

  it("names a GM once, and tells them nothing of a blind card, for they see it", async () => {
    asker = GM;
    const data = { unit: heroToken.uuid, item: null, difficulty: 3 };
    expect(message(await ask("checkSkill", { ...data, mode: "gm" })).whisper).toEqual(GMS);
    expect((await ask("checkSkill", { ...data, mode: "blind" })).notices).toEqual([]);
  });

  it("stays as it was through reroll and commit, which are for those who see the roll", async () => {
    hero.system.reroll = 3;
    const data = { ...strikeAt(addStrike(hero), foeToken), mode: "gm" };
    const secret = await ask("useAction", data);
    await ask("rerollCard", { message: secret.message, rerolls: 0 });
    await ask("commitCard", { message: secret.message, rerolls: 1 });
    expect(message(secret)).toMatchObject({ whisper: [...GMS, "player"], system: { state: "committed" } });

    const own = await ask("useAction", { ...data, mode: "self" });
    asker = GM;
    expect(await ask("commitCard", { message: own.message, rerolls: 0 })).toMatchObject({ state: "committed" });
    asker = PLAYER;
    const blind = await ask("useAction", { ...data, mode: "blind" });
    expect(blind.state).toBe("pending");
    writes = [];
    for (const name of ["rerollCard", "commitCard"]) {
      await expectRefusal(ask(name, { message: blind.message, rerolls: 0 }), TEXTS.Query.NotFound);
    }
    asker = GM;
    expect(await ask("rerollCard", { message: blind.message, rerolls: 0 })).toMatchObject({ state: "pending" });
    expect(await ask("commitCard", { message: blind.message, rerolls: 1 })).toMatchObject({ state: "committed" });
    expect(message(blind)).toMatchObject({ whisper: GMS, blind: true });
  });
});

describe("refusing to use a card", () => {
  let slash;
  beforeEach(() => (slash = addStrike(hero)));

  it("for a unit that is not the player's", async () => {
    asker = OTHER;
    await expectRefusal(ask("useAction", strikeAt(slash, foeToken)), TEXTS.Query.NotOwner);
    await expectRefusal(ask("checkSkill", { unit: heroToken.uuid, item: null, difficulty: 3 }), TEXTS.Query.NotOwner);
  });

  it("of somebody else, a copy of the same actor included", async () => {
    const theirs = addStrike(foe);
    await expectRefusal(ask("useAction", strikeAt(theirs, foeToken)), TEXTS.Refusal.NotItsCard);
    asker = GM;
    const [a, b] = ["g1", "g2"].map((id) => addCopy(id, foe));
    const card = addStrike(a.actor);
    const request = { ...strikeAt(card, heroToken), unit: b.uuid };
    await expectRefusal(ask("useAction", request), TEXTS.Refusal.NotItsCard);
  });

  it("at who is knocked out, by a mark or by wounds, unless the card can bring them back", async () => {
    const second = addToken("f2", addActor("second", "adversity"));
    addEffect(foe, "mark", ["dead"]);
    const request = { ...strikeAt(slash, second), targets: [{ unit: second.uuid }, { unit: foeToken.uuid }] };
    await expectRefusal(ask("useAction", request), TEXTS.Target.fallen);
    foe.effects = [];
    foe.system.isDefeated = true;
    await expectRefusal(ask("useAction", request), TEXTS.Target.fallen);
    slash.system.raisesFallen = true;
    const answer = await ask("useAction", request);
    expect(message(answer).system.raisesFallen).toBe(true);
  });

  it("at what is hidden from a player, without saying that it is there", async () => {
    foeToken.hidden = true;
    await expectRefusal(ask("useAction", strikeAt(slash, foeToken)), TEXTS.Query.NotFound);
    asker = GM;
    await expect(ask("useAction", strikeAt(slash, foeToken))).resolves.toBeTruthy();
  });

  describe("on a scene that is not active", () => {
    let prepared;
    beforeEach(() => (prepared = addToken("f2", foe, { on: "cellar" })));
    const strike = () => ask("useAction", strikeAt(slash, prepared));

    it("unless the player may see it, or was brought there", async () => {
      await expectRefusal(strike(), TEXTS.Query.NotFound);
      // What a page claims to show is not enough.
      PLAYER.viewedScene = "cellar";
      await expectRefusal(strike(), TEXTS.Query.NotFound);
      addToken("h2", hero, { on: "cellar" });
      PLAYER.viewedScene = "scene";
      await expectRefusal(strike(), TEXTS.Query.NotFound);
      PLAYER.viewedScene = "cellar";
      await strike();
      expect(writes).toHaveLength(1);
      prepared.hidden = true;
      writes = [];
      await expectRefusal(strike(), TEXTS.Query.NotFound);
    });

    it("where only a token without an actor stands, which Foundry calls everybody's own", async () => {
      PLAYER.viewedScene = "cellar";
      scenes.cellar.tokens.push({ actor: null, testUserPermission: () => true });
      await expectRefusal(strike(), TEXTS.Query.NotFound);
      expect(writes).toEqual([]);
    });

    it("with the permission of the scene, whatever is in view", async () => {
      scenes.cellar.viewers.push("player");
      await expect(strike()).resolves.toBeTruthy();
    });

    it("does not matter to who aims at the active one", async () => {
      PLAYER.viewedScene = "cellar";
      await expect(ask("useAction", strikeAt(slash, foeToken))).resolves.toBeTruthy();
    });

    it("as a GM", async () => {
      asker = GM;
      await expect(strike()).resolves.toBeTruthy();
    });

    it("together with a target on another scene, for a player", async () => {
      scenes.cellar.viewers.push("player");
      const other = addToken("o1", addActor("other", "adversity"));
      const both = strikeAt(slash, prepared, other);
      await expectRefusal(ask("useAction", both), TEXTS.Query.NotFound);
      asker = GM;
      await expect(ask("useAction", both)).resolves.toBeTruthy();
    });
  });

  it.each([
    ["no request", () => null],
    ["no unit", () => ({ ...strikeAt(slash, foeToken), unit: "Scene.scene.Token.nobody" })],
    ["no item", () => ({ ...strikeAt(slash, foeToken), item: null })],
    ["a trait", () => ({ ...strikeAt(slash, foeToken), item: addItem(hero, "stealth", "skill").uuid })],
    ["targets that are no list", () => ({ ...strikeAt(slash, foeToken), targets: "all" })],
    ["a target that is nobody", () => ({ ...strikeAt(slash, foeToken), targets: [null] })],
    ["an actor as target", () => ({ ...strikeAt(slash, foeToken), targets: [{ unit: "Actor.foe" }] })],
  ])("with %s", async (_what, data) => {
    await expectRefusal(ask("useAction", data()), TEXTS.Query.NotFound);
  });

  it("with more targets than any card records, before looking for them", async () => {
    const targets = Array(101).fill({ unit: "Scene.scene.Token.nobody" });
    const text = "Too many targets: at most 100.";
    await expectRefusal(ask("useAction", { ...strikeAt(slash), targets }), text);
  });

  it("when the rules say no, with the reason", async () => {
    await expectRefusal(ask("useAction", strikeAt(slash)), TEXTS.Target.none);
    slash.system.cost = 9;
    await expectRefusal(
      ask("useAction", strikeAt(slash, foeToken)),
      "Not enough charge dice: this costs 9, and the unit has 4.",
    );
  });

  it("when its roll cannot be read", async () => {
    Object.defineProperty(slash.system, "parsedRoll", {
      get() {
        throw new Error("Invalid roll notation");
      },
    });
    await expectRefusal(ask("useAction", strikeAt(slash, foeToken)), expect.stringContaining("slash"));
  });
});

describe("a card that waits", () => {
  let slash;
  let answer;
  beforeEach(async () => {
    hero.system.reroll = 2;
    foe.system.defense = 2;
    slash = addStrike(hero);
    faces = [1, 1, 1];
    answer = await ask("useAction", strikeAt(slash, foeToken));
    writes = [];
  });
  const reroll = (rerolls, id) => ask("rerollCard", { message: answer.message, rerolls }, id);
  const commit = (rerolls) => ask("commitCard", { message: answer.message, rerolls });

  it("is rolled again for one reroll each time, and ends with the last", async () => {
    expect(answer.state).toBe("pending");
    faces = [3, 1, 1];
    expect(await reroll(0)).toMatchObject({ state: "pending" });
    expect(message(answer).system).toMatchObject({ rerolls: 1, targets: [{ faces: [3, 1, 1] }] });
    expect([hero.system.reroll, foe.system.threatDice]).toEqual([1, 0]);
    expect(await reroll(1)).toMatchObject({ state: "committed" });
    expect([hero.system.reroll, foe.system.health.value]).toEqual([0, 1]);
    expect(writes).toHaveLength(2);
    expect(writes[1].flatMap(({ updates }) => updates.map(({ _id }) => _id)).sort()).toEqual([
      ...[message(answer).id, "foe", "hero"].sort(),
    ]);
  });

  it("is rolled again once when the owner and the GM both ask, or one asks twice", async () => {
    await reroll(0);
    asker = GM;
    expect(await reroll(0)).toMatchObject({ state: "pending" });
    expect(hero.system.reroll).toBe(1);
    expect(writes).toHaveLength(1);
  });

  it("is committed once", async () => {
    faces = [3, 3, 1];
    await reroll(0);
    expect(await commit(1)).toMatchObject({ state: "committed" });
    expect(foe.system.threatDice).toBe(2);
    expect(await commit(1)).toMatchObject({ state: "committed" });
    expect(foe.system.threatDice).toBe(2);
    expect(writes).toHaveLength(2);
  });

  it("ends the conditions of whom it wounds with the commit", async () => {
    addEffect(foe, "burn", ["burning"]);
    foe.system.threatDice = 1;
    faces = [3, 3, 3];
    await reroll(0);
    expect(foe.effects).toHaveLength(1);
    await commit(1);
    expect([foe.effects, foe.system.threatDice]).toEqual([[], 0]);
    expect(writes).toHaveLength(2);
  });

  it("is not committed by who has seen another roll", async () => {
    await reroll(0);
    writes = [];
    await expectRefusal(commit(0), TEXTS.Refusal.RolledAgain);
    await expectRefusal(commit(undefined), TEXTS.Refusal.RolledAgain);
  });

  it("cannot be rolled again once it is committed or cancelled", async () => {
    message(answer).system.state = "cancelled";
    await expectRefusal(reroll(0), TEXTS.Refusal.NotPending);
    await expectRefusal(commit(0), TEXTS.Refusal.NotPending);
    message(answer).system.state = "committed";
    await expectRefusal(reroll(0), TEXTS.Refusal.NotPending);
  });

  it("is for its owner and the GM only, and for the GM alone once its unit is gone", async () => {
    asker = OTHER;
    await expectRefusal(reroll(0), TEXTS.Query.NotOwner);
    await expectRefusal(commit(0), TEXTS.Query.NotOwner);
    asker = PLAYER;
    documents.delete(heroToken.uuid);
    documents.delete(hero.uuid);
    await expectRefusal(commit(0), TEXTS.Refusal.OwnerGone);
    asker = OTHER;
    await expectRefusal(commit(0), TEXTS.Query.NotOwner);
    asker = GM;
    await expectRefusal(reroll(0), TEXTS.Refusal.OwnerGone);
    expect(await commit(0)).toMatchObject({ state: "committed" });
  });

  it("must be written by a GM", async () => {
    const forged = new FakeMessage({
      ...{ _id: newId(), author: "player", type: "strike" },
      system: message(answer).system.toObject(),
    });
    for (const name of ["rerollCard", "commitCard"]) {
      await expectRefusal(ask(name, { message: forged.uuid, rerolls: 0 }), TEXTS.Query.NotFound);
    }
    // A card of a type that never waits does not begin to because it says so.
    const system = { ...message(answer).system.toObject(), targets: [] };
    const other = new FakeMessage({ _id: newId(), author: "gm", type: "action", system });
    await expectRefusal(ask("rerollCard", { message: other.uuid, rerolls: 0 }), TEXTS.Query.NotFound);
    await expectRefusal(ask("commitCard", { message: other.uuid, rerolls: 0 }), TEXTS.Query.NotFound);
    const chat = new FakeMessage({ _id: newId(), author: "gm", type: "base", system: {} });
    await expectRefusal(ask("commitCard", { message: chat.uuid, rerolls: 0 }), TEXTS.Query.NotFound);
    await expectRefusal(ask("commitCard", { message: hero.uuid, rerolls: 0 }), TEXTS.Query.NotFound);
  });

  it("is not rolled again by who names a roll that has not been made", async () => {
    await expectRefusal(reroll(1), TEXTS.Refusal.RolledAgain);
    await expectRefusal(commit(1), TEXTS.Refusal.RolledAgain);
    await reroll(0);
    writes = [];
    await expectRefusal(reroll(2), TEXTS.Refusal.RolledAgain);
    await expectRefusal(reroll(undefined), TEXTS.Refusal.RolledAgain);
  });

  it("goes on for linked actors whose tokens are gone", async () => {
    documents.delete(heroToken.uuid);
    documents.delete(foeToken.uuid);
    faces = [3, 1, 1];
    expect(await reroll(0)).toMatchObject({ state: "pending", notices: [] });
    expect(hero.system.reroll).toBe(1);
    expect(await commit(1)).toMatchObject({ state: "committed", notices: [] });
    expect(foe.system.threatDice).toBe(1);
  });

  it("gives the gain of a maneuver to the character whose token is gone", async () => {
    faces = [5, 5, 6];
    answer = await ask("useAction", { unit: heroToken.uuid, item: addManeuver(hero).uuid });
    documents.delete(heroToken.uuid);
    const { strikeDice } = hero.system;
    expect((await commit(0)).notices).toEqual([]);
    expect(hero.system.strikeDice + hero.system.chargeDice).toBeGreaterThan(strikeDice + 4);
  });

  it("does not take the actor of a copy for the copy", async () => {
    const copied = addCopy("g1", foe);
    faces = [1, 3, 3];
    answer = await ask("useAction", strikeAt(slash, copied));
    documents.delete(copied.uuid);
    documents.delete(copied.actor.uuid);
    expect((await commit(0)).notices).toHaveLength(1);
    expect(foe.system.threatDice).toBe(0);
  });

  it("tells the asker of a target that is gone", async () => {
    documents.delete(foeToken.uuid);
    documents.delete(foe.uuid);
    await expectRefusal(reroll(0), "foe (f1) is no longer there and takes nothing from this roll.");
    expect((await commit(0)).notices).toEqual([{ key: "ANIMAPRIME.Action.UnitGone", data: { name: "foe (f1)" } }]);
    expect(message(answer).system.targets[0]).toMatchObject({ name: "foe (f1)", skipped: "gone" });
  });

  it("gives nothing to who was knocked out meanwhile, and tells the asker", async () => {
    foe.system.health.value = 3;
    foe.system.isDefeated = true;
    const before = copy(foe.system);
    await expectRefusal(reroll(0), "foe (f1) was knocked out in the meantime and takes nothing from this roll.");
    const { notices } = await commit(0);
    expect(notices).toEqual([{ key: "ANIMAPRIME.Action.UnitFallen", data: { name: "foe (f1)" } }]);
    expect(message(answer).system.targets[0].skipped).toBe("fallen");
    expect(copy(foe.system)).toEqual(before);
  });
});

describe("a card with a script", () => {
  const { changeRoll, condition, forEach, forEachUnit, need, never, pool, rollDice, when } = t;
  const note = (text) => ({ type: "note", text });
  const conditionsOf = ({ effects }) => effects.map(({ statuses }) => [...statuses].join());
  /** What a message holds, but for who wrote it. */
  /** Without the time, whose digits may be any. */
  const textOf = (answer) => JSON.stringify({ ...message(answer), author: null, timestamp: null });
  const opening = (request) => ({ ...request, open: true });

  beforeEach(() => {
    // Neither hits, so the roll waits for a reroll.
    foe.system.defense = 9;
    hero.system.reroll = 3;
  });

  describe("that does something before the roll", () => {
    let slash;
    let request;
    beforeEach(() => {
      slash = addScript(addStrike(hero, { cost: 1 }), {
        before: [changeRoll("dice", 2), pool("self", "add", 1, "guard"), rollDice(1, 8), note("Ready")],
        after: [pool("self", "add", 1, "edge")],
      });
      request = strikeAt(slash, foeToken);
      addFight([heroToken, foeToken]);
    });
    const open = (id) => ask("useAction", opening(request), id);
    const roll = (answer, id, by = ask) =>
      by("useAction", { message: answer.message, targets: [{ strikeDice: 1 }] }, id);

    it("is paid and told in the chat, then rolled with the choice, each in one go", async () => {
      faces = [7];
      const answer = await open();
      expect(answer).toMatchObject({ state: "choosing", notices: [] });
      expect(hero.system).toMatchObject({ chargeDice: 3, guardDice: 1, strikeDice: 5 });
      expect(message(answer)).toMatchObject({ type: "strike", sound: null, author: GM });
      expect(message(answer).system).toMatchObject({
        ...{ charge: 1, scripted: true, user: "player", scriptDice: [{ sides: 8, faces: [7] }] },
        notes: [{ text: "Ready", target: null }],
      });
      expect(await roll(answer)).toMatchObject({ state: "pending" });
      expect(writes).toHaveLength(2);
      // Two of the card, one chosen, two of the script.
      expect(message(answer).system.targets[0].faces).toHaveLength(5);
      expect(hero.system).toMatchObject({ chargeDice: 3, guardDice: 1, strikeDice: 4, edgeDice: 0 });
      await ask("commitCard", { message: answer.message, rerolls: 0 });
      expect(hero.system.edgeDice).toBe(1);
      expect(messages()).toHaveLength(1);
    });

    it("is opened once and rolled once, whoever asks again, in this window or after a reload", async () => {
      const [first, second] = [newId(), newId()];
      const answer = await open(first);
      expect(await open(first)).toEqual(answer);
      await reloadGM();
      expect(await ask("useAction", opening(request), first)).toEqual(answer);
      expect(hero.system).toMatchObject({ chargeDice: 3, guardDice: 1 });
      expect(writes).toHaveLength(1);

      const rolled = await roll(answer, second);
      const { faces: seen } = message(answer).system.targets[0];
      expect(await roll(answer, second)).toEqual(rolled);
      await reloadGM();
      // The same request, and one from another window of the same card.
      for (const id of [second, newId()])
        expect(await roll(answer, id)).toMatchObject({ state: "pending", notices: [] });
      expect(message(answer).system.targets[0].faces).toBe(seen);
      expect(hero.system.strikeDice).toBe(4);
      expect(writes).toHaveLength(2);
    });

    it("is rolled once when two ask at the same time", async () => {
      const answer = await open();
      const answers = await Promise.all([roll(answer), roll(answer)]);
      expect(answers.map(({ state }) => state)).toEqual(["pending", "pending"]);
      expect(writes).toHaveLength(2);
      expect(hero.system.strikeDice).toBe(4);
    });

    it("counts as used when it is opened, and not again when it is rolled", async () => {
      const uses = [];
      const fight = new FakeDocument("Combat", "Combat.uses", { uses: 0 });
      const gates = {
        mayActNow: () => (fight.uses ? { key: "ANIMAPRIME.Refusal.NoAction" } : null),
        recordUse: () => [{ document: fight, update: { uses: uses.push(1) } }],
      };
      await reloadGM(gates);
      const answer = await ask("useAction", opening(request));
      expect(fight.uses).toBe(1);
      expect(await roll(answer, newId())).toMatchObject({ state: "pending" });
      expect(uses).toHaveLength(1);
      await expect(ask("useAction", opening(request))).rejects.toMatchObject({ code: "refused" });
    });

    it("waits on when the choice is refused, with nothing changed", async () => {
      const answer = await open();
      writes = [];
      const greedy = { message: answer.message, targets: [{ strikeDice: 9 }] };
      await expectRefusal(ask("useAction", greedy), expect.stringContaining("dice"));
      expect(message(answer).system.state).toBe("choosing");
      expect(await roll(answer)).toMatchObject({ state: "pending" });
    });

    it("is not rolled again, committed or opened by others while it waits", async () => {
      const answer = await open();
      writes = [];
      for (const name of ["rerollCard", "commitCard"])
        await expectRefusal(ask(name, { message: answer.message, rerolls: 0 }), TEXTS.Refusal.NotPending);
      asker = OTHER;
      await expectRefusal(roll(answer), TEXTS.Query.NotOwner);
      asker = GM;
      expect(await roll(answer)).toMatchObject({ state: "pending" });
    });

    it("lets who opened a blind card choose for it, and nothing more", async () => {
      const answer = await ask("useAction", { ...opening(request), mode: "blind" });
      expect(message(answer)).toMatchObject({ whisper: ["gm", "gm2"], blind: true });
      asker = OTHER;
      const wasOwner = hero.owners;
      hero.owners = ["player", "other"];
      await expect(roll(answer)).rejects.toMatchObject({ message: TEXTS.Query.NotFound });
      hero.owners = wasOwner;
      asker = PLAYER;
      expect(await roll(answer)).toMatchObject({ state: "pending" });
      for (const name of ["rerollCard", "commitCard"])
        await expect(ask(name, { message: answer.message, rerolls: 0 })).rejects.toMatchObject({
          message: TEXTS.Query.NotFound,
        });
    });

    it.each([
      ["its item", () => [slash], "CardGone"],
      ["its unit", () => [heroToken, hero], "OwnerGone"],
    ])("can no longer be rolled when %s is gone, and a GM ends it", async (_what, gone, why) => {
      const answer = await open();
      writes = [];
      asker = GM;
      const end = (more) => ask("commitCard", { message: answer.message, rerolls: 0, ...more });
      await expectRefusal(end(), TEXTS.Refusal.NotPending);
      for (const { uuid } of gone()) documents.delete(uuid);
      await expectRefusal(roll(answer), TEXTS.Refusal[why]);
      asker = PLAYER;
      await expect(end()).rejects.toMatchObject({ code: "refused" });
      expect([message(answer).system.state, writes]).toEqual(["choosing", []]);
      asker = GM;
      const before = copy(hero.system);
      expect(await end()).toEqual({ message: answer.message, state: "cancelled", notices: [] });
      // Which the model fills in.
      message(answer).system.targets = [];
      await expect(end()).rejects.toMatchObject({ message: TEXTS.Refusal.NotPending });
      expect([message(answer).system.state, writes.length, copy(hero.system)]).toEqual(["cancelled", 1, before]);
    });

    it("is not opened with what it cannot be used for", async () => {
      slash.system.cost = 9;
      await expectRefusal(open(), expect.stringContaining("9"));
      slash.system.cost = 1;
      await expectRefusal(ask("useAction", opening(strikeAt(slash))), TEXTS.Target.none);
      foeToken.hidden = true;
      await expectRefusal(open(), TEXTS.Query.NotFound);
    });

    it("cannot be rolled at once, as if it did nothing before", async () => {
      await expect(ask("useAction", request)).rejects.toMatchObject({ code: "refused" });
      expect(writes).toEqual([]);
    });
  });

  it("says only that it can be used when it has nothing to do before the roll", async () => {
    const slash = addScript(addStrike(hero, { cost: 1 }), { after: [pool("self", "add", 1, "edge")] });
    const answer = await ask("useAction", opening(strikeAt(slash, foeToken)));
    expect(answer).toEqual({ message: null, state: null, notices: [] });
    expect([writes, messages()]).toEqual([[], []]);
  });

  it("is refused by its requirements in their own words, before and with the choice", async () => {
    const slash = addScript(addStrike(hero, { cost: 1 }), {
      requirements: [{ ...need(never), message: "Not {now}!" }],
    });
    const request = strikeAt(slash, foeToken);
    await expectRefusal(ask("useAction", opening(request)), "Not {now}!");
    await expectRefusal(ask("useAction", request), "Not {now}!");
    expect(warnings).toEqual([]);
  });

  it("does nothing at all when its script is broken, and tells the GM alone why", async () => {
    const slash = addScript(addStrike(hero, { cost: 1 }), { after: [{ type: "explode" }] });
    const text = TEXTS.Refusal.BrokenScript.replace("{name}", "slash");
    for (const data of [opening(strikeAt(slash, foeToken)), strikeAt(slash, foeToken)])
      await expectRefusal(ask("useAction", data), text);
    expect(messages()).toEqual([]);
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain("slash");
    expect(warnings[0]).toContain(TEXTS.Script.Problem.unknownType);
  });

  it("says where a mistake is in the words of the editor, never by names of the code", async () => {
    const text = TEXTS.Refusal.BrokenScript.replace("{name}", "slash");
    const wrong = t.pool("target", "add", 5000, "threat");
    const { Block, Slot } = TEXTS.Script;
    const broken = {
      [`${Slot.before.label}, block 1: ${Block.forEachTarget.label}, block 2: ${Block.addDice.label}`]: {
        before: [forEach({ type: "addDice", amount: t.n(1) }, { type: "addDice", amount: t.n(5000) })],
      },
      // The case of an `if` and its test have a number too, but are no blocks.
      [`${Slot.after.label}, block 2: ${Block.if.label}, block 1: ${Block.changePool.label}`]: {
        after: [{ type: "stop" }, when(t.always, [wrong])],
      },
      [`${Slot.after.label}, block 1: ${Block.if.label})`]: {
        after: [when({ type: "all", tests: [t.always, { type: "gone" }] }, [])],
      },
      [`${Slot.requirements.label}, block 1: ${TEXTS.ScriptEditor.Unknown}`]: { requirements: [{ type: "gone" }] },
      [`(At: ${TEXTS.Item.Tab.script})`]: { sometime: [] },
    };
    for (const [place, slots] of Object.entries(broken)) {
      const item = addScript(addStrike(hero, { cost: 1 }), slots);
      warnings.length = 0;
      await expectRefusal(ask("useAction", opening(strikeAt(item, foeToken))), text);
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toContain(place);
      expect(warnings[0]).not.toMatch(/›|\bblocks\b|\bamount\b|undefined|object/);
      hero.items.splice(hero.items.indexOf(item), 1);
    }
  });

  it("does nothing when what runs scripts cannot be loaded, and tries again the next time", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const slash = addScript(addStrike(hero, { cost: 1 }), { after: [pool("self", "add", 1, "edge")] });
    vi.doMock("../../src/net/scripted-action.mjs", () => {
      throw new Error("No connection");
    });
    try {
      await reloadGM();
      await expectRefusal(ask("useAction", strikeAt(slash, foeToken)), TEXTS.Query.NotLoaded);
      expect([hero.system.chargeDice, messages()]).toEqual([4, []]);
      const plain = addManeuver(hero);
      expect(await ask("useAction", { unit: heroToken.uuid, item: plain.uuid })).toMatchObject({ notices: [] });
    } finally {
      vi.doUnmock("../../src/net/scripted-action.mjs");
    }
    await reloadGM();
    expect(await ask("useAction", strikeAt(slash, foeToken))).toMatchObject({ state: "pending" });
  });

  it("does its part after the roll once, with the faces of the last one, also after a reload", async () => {
    const slash = addScript(addStrike(hero), {
      after: [pool("self", "add", { type: "roll", result: "successes" }, "guard")],
    });
    faces = [1, 1, 1];
    const { message: card } = await ask("useAction", strikeAt(slash, foeToken));
    expect(hero.system.guardDice).toBe(0);
    faces = [3, 3, 1];
    await ask("rerollCard", { message: card, rerolls: 0 });
    expect(hero.system.guardDice).toBe(0);
    await reloadGM();
    const id = newId();
    await ask("commitCard", { message: card, rerolls: 1 }, id);
    expect(hero.system.guardDice).toBe(2);
    await ask("commitCard", { message: card, rerolls: 1 }, id);
    await reloadGM();
    await ask("commitCard", { message: card, rerolls: 1 }, id);
    await ask("commitCard", { message: card, rerolls: 1 });
    expect(hero.system.guardDice).toBe(2);
  });

  it("commits what was rolled when its script went meanwhile, and tells the asker", async () => {
    const slash = addScript(addStrike(hero), { after: [pool("self", "add", 5, "guard")] });
    const { message: card } = await ask("useAction", strikeAt(slash, foeToken));
    documents.delete(slash.uuid);
    expect(await ask("commitCard", { message: card, rerolls: 0 })).toMatchObject({
      ...{ state: "committed", notices: [{ key: "ANIMAPRIME.Action.ScriptLeftOut", data: { name: "slash" } }] },
    });
    expect(hero.system.guardDice).toBe(0);
  });

  describe("and conditions", () => {
    const power = (...after) => addScript(addItem(hero, "focus", "power", { targets: 5 }), { after });
    const use = (item, ...targets) =>
      ask("useAction", { unit: heroToken.uuid, item: item.uuid, targets: targets.map(({ uuid }) => ({ unit: uuid })) });

    it("gives them as effects like those of Foundry's menu, and takes them, in the write of the card", async () => {
      addEffect(hero, "burn", ["burning"]);
      const item = power(
        condition("self", "add", "shielded"),
        condition("self", "remove", "burning"),
        forEach(condition("target", "add", "hexed", t.n(4))),
      );
      await use(item, foeToken);
      expect(writes).toHaveLength(1);
      expect(conditionsOf(hero)).toEqual(["shielded"]);
      expect(conditionsOf(foe)).toEqual(["hexed"]);
      expect(hero.effects[0]).toMatchObject({ name: TEXTS.Condition.shielded, img: "shielded.svg", showIcon: 2 });
      expect(hero.effects[0].flags).toEqual({});
      expect(foe.effects[0].flags).toEqual({ "animaprime-reboot": { strength: 4 } });
      // Another strength takes the place of the one it had.
      await use(power(forEach(condition("target", "add", "hexed", t.n(2)))), foeToken);
      expect(foe.effects.map(({ flags }) => flags["animaprime-reboot"].strength)).toEqual([2]);
    });

    it("gives one to a being with two tokens once, and to each of two copies its own", async () => {
      const item = power(forEach(condition("target", "add", "marked"), pool("target", "add", 1, "threat")));
      await use(item, foeToken, addToken("f2", foe));
      expect([conditionsOf(foe), foe.system.threatDice]).toEqual([["marked"], 1]);
      const [a, b] = ["g1", "g2"].map((id) => addCopy(id, foe));
      await use(item, a, b);
      for (const { actor } of [a, b]) expect([conditionsOf(actor), actor.system.threatDice]).toEqual([["marked"], 1]);
      expect([conditionsOf(foe), foe.system.threatDice]).toEqual([["marked"], 1]);
      await use(item, foeToken);
      // It has the condition already.
      expect([conditionsOf(foe), foe.system.threatDice]).toEqual([["marked"], 2]);
    });

    it("reaches everybody in the fight, each once, and nobody outside it", async () => {
      const stranger = addActor("stranger", "adversity");
      addToken("s1", stranger);
      foeToken.hidden = true;
      const goalToken = addToken("g1", addActor("gate", "goal"));
      addFight([heroToken, foeToken, addToken("f2", foe), goalToken], { round: 3 });
      const counted = pool("self", "add", t.unitCount("everyone"), "edge");
      await use(power(forEachUnit("everyone", pool("unit", "add", t.roundNumber, "guard")), counted));
      expect([hero, foe, stranger].map(({ system }) => system.guardDice)).toEqual([3, 3, 0]);
      expect(hero.system.edgeDice).toBe(2);
    });

    it("says nothing of a hidden unit on the card or to the player, and names it to the GM", async () => {
      foe.name = foeToken.name = "Secret";
      foeToken.hidden = true;
      foe.system.defense = 77;
      addFight([heroToken, foeToken]);
      // The foe has no focus.
      const answer = await use(power(forEachUnit("everyone", pool("unit", "add", 1, "focus"))));
      expect(answer.notices).toEqual([]);
      expect(textOf(answer)).not.toMatch(/Secret|77/);
      expect(hero.system.actionDice).toBe(3);
      expect(warnings).toEqual([expect.stringContaining("Secret")]);
    });

    it("raises who is knocked out, and takes the GM's marks from them in the same write", async () => {
      foe.system.health.value = 3;
      addEffect(foe, "mark", ["dead"]);
      const fight = addFight([heroToken, foeToken, addToken("o1", addActor("other", "adversity"))]);
      for (const other of fight.combatants.slice(1)) other.defeated = true;
      const item = power(forEach(pool("target", "remove", 2, "wounds")));
      item.system.raisesFallen = true;
      await use(item, foeToken);
      expect(writes).toHaveLength(1);
      expect([foe.system.health.value, conditionsOf(foe)]).toEqual([1, []]);
      expect(fight.combatants.map(({ defeated }) => defeated)).toEqual([false, false, true]);
    });

    it("does not raise without the word of the card", async () => {
      foe.system.isDefeated = true;
      foe.system.health.value = 3;
      const item = power(forEach(when(t.always, [pool("target", "remove", 1, "wounds")])));
      await expectRefusal(use(item, foeToken), TEXTS.Target.fallen);
    });
  });
});

describe("a condition for a time", () => {
  const { condition } = t;
  const brand = (who, change, lasts, length) =>
    addScript(addItem(hero, `${lasts}${length}`, "power"), {
      after: [{ ...condition(who, change, "hexed"), lasts, length: t.n(length) }],
    });
  const use = (item) => ask("useAction", { unit: heroToken.uuid, item: item.uuid, targets: [{ unit: foeToken.uuid }] });
  const flagsOf = (actor) => actor.effects.map(({ flags }) => flags["animaprime-reboot"]);

  it("is written with it, and does not count the turn it is given in", async () => {
    addFight([heroToken, foeToken]).system.turn.acting = hero.uuid;
    await use(brand("target", "add", "turns", 1));
    await use(brand("self", "add", "turns", 2));
    expect(flagsOf(foe)).toEqual([{ lasts: { turns: 1 } }]);
    expect(flagsOf(hero)).toEqual([{ lasts: { turns: 2, last: "this turn" } }]);
  });

  it("is replaced by a longer one, and stays with a shorter", async () => {
    await use(brand("target", "add", "rounds", 2));
    const [effect] = foe.effects;
    await use(brand("target", "add", "rounds", 1));
    expect(foe.effects).toEqual([effect]);
    await use(brand("target", "add", "rounds", 4));
    expect(flagsOf(foe)).toEqual([{ lasts: { rounds: 4 } }]);
    // Without an end from another card.
    await use(addScript(addItem(hero, "endless", "power"), { after: [condition("target", "add", "hexed")] }));
    expect(flagsOf(foe)).toEqual([undefined]);
    await use(brand("target", "add", "rounds", 9));
    expect(flagsOf(foe)).toEqual([undefined]);
  });

  it.each(["burning", "bleeding", "poisoned"])("%s has none, whatever the card or the effect holds", async (id) => {
    addFight([heroToken, foeToken]);
    const old = addEffect(hero, "old", [id]);
    old.flags = { "animaprime-reboot": { lasts: { rounds: 1 } } };
    const both = ["self", "target"].map((who) => ({ ...condition(who, "add", id), lasts: "rounds", length: t.n(4) }));
    await use(addScript(addItem(hero, "burn", "power"), { after: both }));
    expect(flagsOf(foe)).toEqual([undefined]);
    // It is there already, without an end: nothing changes.
    expect(hero.effects).toEqual([old]);
  });

  describe("with another strength", () => {
    const hex = (strength, more) => ({ ...condition("target", "add", "hexed"), strength: t.n(strength), ...more });
    let more;
    const give = (strength, length) =>
      use(
        addScript(addItem(hero, `hex${strength}for${length}`, "power"), {
          after: [hex(strength, length && { lasts: "turns", length: t.n(length) }), ...more],
        }),
      );

    describe.each([
      ["alone", false],
      // Then all that was worked out goes through another ledger once more.
      ["with a wound, beside a card that could fire", true],
    ])("%s", (_how, isFollowed) => {
      beforeEach(() => {
        addFight([heroToken, foeToken]);
        more = isFollowed ? [{ ...t.pool("self", "add", 1, "wounds"), keep: "everything" }] : [];
        if (isFollowed) addScript(addItem(foe, "rest", "reaction", { fires: "roundEnd" }), { after: [] });
      });

      it.each([
        ["keeps the longer time when it becomes stronger", [2, 3], [4, 1], { strength: 4, lasts: { turns: 3 } }],
        ["keeps the longer time beside the strength it has", [4, 3], [2, 1], { strength: 2, lasts: { turns: 3 } }],
        ["takes a longer time", [2, 1], [4, 3], { strength: 4, lasts: { turns: 3 } }],
        ["takes a longer time, the strength as it was", [2, 1], [2, 3], { strength: 2, lasts: { turns: 3 } }],
        ["stays without an end", [2], [4, 1], { strength: 4 }],
        ["has no end any more", [2, 3], [4], { strength: 4 }],
      ])("%s", async (_what, first, second, expected) => {
        await give(...first);
        await give(...second);
        expect(flagsOf(foe)).toEqual([expected]);
      });
    });
  });
});

describe("a card that fires by itself", () => {
  const { pool, need, compare, eventWounds, n } = t;
  let slash;
  let fight;
  let hide;
  /** A reaction of the foe that gives who strikes it threat. */
  const addPassive = (actor, fires, slots, system = {}) =>
    addScript(addItem(actor, fires, "reaction", { fires, useLimit: { times: null, per: "fight" }, ...system }), slots);
  const threat = (actor) => actor.system.threatDice;
  const fired = () => messages().filter(({ system }) => system.fired);

  beforeEach(() => {
    foe.system.defense = 9;
    slash = addStrike(hero);
    fight = addFight([heroToken, foeToken]);
    hide = addPassive(foe, "struck", {
      requirements: [need(compare(eventWounds, "equal", n(0)))],
      after: [pool("cause", "add", 1, "threat")],
    });
  });

  it("does so in the write of the card that set it off, after it in the chat, and once for each request", async () => {
    faces = [1, 1, 1];
    const id = newId();
    const { message: uuid } = await ask("useAction", strikeAt(slash, foeToken), id);
    expect(writes).toHaveLength(1);
    expect(threat(hero)).toBe(1);
    const [card] = fired();
    expect(card).toMatchObject({ type: "action", author: { id: "gm" }, whisper: [], blind: false });
    expect(card.system).toMatchObject({
      ...{ fired: "struck", state: "committed", actionType: "reaction", user: "player", unit: foeToken.uuid },
      ...{ item: hide.uuid, charge: 0, targets: [{ unit: heroToken.uuid }] },
    });
    expect(card.timestamp).toBeGreaterThan(documents.get(uuid).timestamp);
    // Again, and once more after the GM's page was loaded anew.
    await ask("useAction", strikeAt(slash, foeToken), id);
    await reloadGM();
    await ask("useAction", strikeAt(slash, foeToken), id);
    expect([threat(hero), fired().length, writes.length]).toEqual([1, 1, 1]);
  });

  it("waits for the commit of a roll that may be rolled again, also with a new page", async () => {
    hero.system.reroll = 1;
    faces = [1, 1, 1];
    const { message: uuid } = await ask("useAction", strikeAt(slash, foeToken));
    expect(fired()).toEqual([]);
    await reloadGM();
    await ask("commitCard", { message: uuid, rerolls: 0 });
    await ask("commitCard", { message: uuid, rerolls: 0 });
    expect([threat(hero), fired().length, writes.length]).toEqual([1, 1, 2]);
  });

  it("does so after the wounds, on what they have left", async () => {
    foe.system.defense = 1;
    foe.system.strikeDice = 5;
    addEffect(foe, "burn", ["burning"]);
    addPassive(foe, "wounded", {
      after: [
        pool("self", "add", 2, "strike"),
        pool("cause", "add", eventWounds, "threat"),
        t.condition("self", "add", "marked"),
      ],
    });
    await ask("useAction", strikeAt(slash, foeToken));
    expect(foe.system.strikeDice).toBe(2);
    expect(threat(hero)).toBe(foe.system.health.value);
    expect(foe.effects.map(({ statuses }) => [...statuses])).toEqual([["marked"]]);
    expect(fired().map(({ system }) => system.fired)).toEqual(["wounded"]);
    expect(writes).toHaveLength(1);
  });

  it("counts as no wound of a strike what a miss did by its script", async () => {
    addScript(slash, { after: [{ ...pool("target", "add", 1, "wounds"), keep: "everything" }] });
    addPassive(foe, "wounded", { after: [pool("self", "add", 1, "guard")] });
    faces = [1, 1, 1];
    await ask("useAction", strikeAt(slash, foeToken));
    expect(foe.system.health.value).toBe(1);
    // It was missed and it was wounded.
    expect(fired().map(({ system }) => system.fired)).toEqual(["struck", "wounded"]);
  });

  it("comes in the chat after the one before it, dated today, and after all that is there", async () => {
    addPassive(hero, "roundEnd", { after: [] });
    addScript(addItem(foe, "second", "reaction", { fires: "struck", useLimit: { times: null, per: "fight" } }), {
      after: [pool("self", "add", 1, "guard")],
    });
    const timeOf = ({ timestamp }) => timestamp;
    const before = Date.now() + 500;
    documents.set("ChatMessage.old", new FakeMessage({ _id: "old", type: "action", timestamp: before, system: {} }));
    faces = [1, 1, 1];
    const { message: uuid } = await ask("useAction", strikeAt(slash, foeToken));
    expect([documents.get(uuid), ...fired()].map(timeOf)).toEqual([before + 1, before + 2, before + 3]);
  });

  it("is seen by who sees what set it off, but of a unit that players do not see by the GMs alone", async () => {
    faces = [1, 1, 1];
    await ask("useAction", { ...strikeAt(slash, foeToken), mode: "gm" });
    expect(fired()[0].whisper).toEqual(["gm", "gm2", "player"]);
    asker = GM;
    foeToken.hidden = true;
    faces = [1, 1, 1];
    await ask("useAction", strikeAt(slash, foeToken));
    expect(fired()[1]).toMatchObject({ whisper: ["gm", "gm2"], speaker: { alias: "" } });
  });

  it("counts its uses in the same write, next to those of the card itself", async () => {
    hide.system.useLimit = { times: 1, per: "round" };
    const use = { item: slash.uuid, round: 1, turn: hero.uuid };
    await reloadGM({ recordUse: () => [{ document: fight, update: { "system.uses": [use] } }] });
    faces = [1, 1, 1];
    await ask("useAction", strikeAt(slash, foeToken));
    expect(fight.system.uses).toEqual([use, { item: hide.uuid, round: 1, turn: "none" }]);
    await reloadGM();
    faces = [1, 1, 1];
    await ask("useAction", strikeAt(slash, foeToken));
    expect([threat(hero), writes.length]).toEqual([1, 2]);
    fight.system.round = 2;
    faces = [1, 1, 1];
    await ask("useAction", strikeAt(slash, foeToken));
    expect(threat(hero)).toBe(2);
  });

  it.each([
    ["is gone", () => fight.combatants.pop()],
    ["is in no fight", () => (fight.system.members = [hero.uuid])],
    ["was knocked out", () => foe.effects.push({ active: true, flags: {}, statuses: new Set(["dead"]) })],
    ["joined in this round", () => fight.system.turn.joined.push(foe.uuid)],
    ["is in a fight that has not begun", () => (fight.system.hasBegun = false)],
  ])("does nothing when its unit %s", async (_why, change) => {
    change();
    slash.system.raisesFallen = true;
    faces = [1, 1, 1];
    await ask("useAction", strikeAt(slash, foeToken));
    expect([threat(hero), fired()]).toEqual([0, []]);
  });

  it("is not set off by what does no harm", async () => {
    addPassive(hero, "struck", { after: [pool("self", "add", 1, "threat")] });
    await ask("useAction", { unit: heroToken.uuid, item: addManeuver(hero).uuid });
    await ask("checkSkill", { unit: heroToken.uuid, item: null, difficulty: 3, help: false });
    expect(fired()).toEqual([]);
  });

  it("stops everything when it cannot be loaded, and nothing is spent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.doMock("../../src/net/aftermath.mjs", () => {
      throw new Error("No connection");
    });
    try {
      await reloadGM();
      await expectRefusal(ask("useAction", strikeAt(slash, foeToken)), TEXTS.Query.NotLoaded);
    } finally {
      vi.doUnmock("../../src/net/aftermath.mjs");
    }
    faces = [1, 1, 1];
    await reloadGM();
    await ask("useAction", strikeAt(slash, foeToken));
    expect(threat(hero)).toBe(1);
  });
});

describe("a skill check", () => {
  it("posts a card and changes nobody", async () => {
    const stealth = addItem(hero, "stealth", "skill", { rating: 3 });
    faces = [6, 6, 6, 1];
    const answer = await ask("checkSkill", { unit: heroToken.uuid, item: stealth.uuid, difficulty: 4, help: true });
    expect(message(answer)).toMatchObject({
      type: "skill",
      system: { outcome: "critical", help: true, user: "player" },
    });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toHaveLength(1);
  });

  it("works without a trait, and is not made with a card", async () => {
    const data = { unit: heroToken.uuid, item: null, difficulty: 3, help: false };
    expect(message(await ask("checkSkill", data)).system.faces).toHaveLength(2);
    writes = [];
    await expectRefusal(ask("checkSkill", { ...data, item: addStrike(hero).uuid }), TEXTS.Query.NotFound);
  });
});

describe("a luck roll", () => {
  const roll = (data) => ask("rollLuck", { unit: heroToken.uuid, ...data });

  it("posts one die and changes nobody, rerolls or not, as visible as the chat is set", async () => {
    hero.system.reroll = 2;
    faces = [4];
    const answer = await roll({ mode: "gm" });
    expect(answer).toMatchObject({ state: "committed", notices: [] });
    expect(message(answer)).toMatchObject({
      ...{ type: "luck", sound: "dice.wav", whisper: ["gm", "gm2", "player"], speaker: { alias: "hero (h1)" } },
      system: { face: 4, outcome: "positive", user: "player", unit: heroToken.uuid },
    });
    expect(writes).toEqual([[expect.objectContaining({ action: "create" })]]);
    writes = [];
    await expectRefusal(ask("rerollCard", { message: answer.message, rerolls: 0 }), TEXTS.Query.NotFound);
  });

  it("is made once for a request, and only for a unit of one's own", async () => {
    const id = newId();
    const data = { unit: heroToken.uuid };
    const answer = await ask("rollLuck", data, id);
    await reloadGM();
    expect(await ask("rollLuck", data, id)).toEqual(answer);
    expect(writes).toHaveLength(1);
    writes = [];
    await expectRefusal(roll({ unit: foeToken.uuid }), TEXTS.Query.NotOwner);
    await expectRefusal(roll({ unit: "Scene.scene.Token.nobody" }), TEXTS.Query.NotFound);
    await expectRefusal(ask("rollLuck", null), TEXTS.Query.NotFound);
  });
});

describe("a unit that players do not see", () => {
  it("is nowhere named in the message, whether it acts or is aimed at", async () => {
    asker = GM;
    foe.name = foeToken.name = "Secret";
    foeToken.hidden = true;
    const claw = addStrike(foe);
    const aimed = await ask("useAction", strikeAt(addStrike(hero), foeToken));
    const acts = await ask("useAction", { unit: foeToken.uuid, item: claw.uuid, targets: [{ unit: heroToken.uuid }] });
    const luck = await ask("rollLuck", { unit: foeToken.uuid });
    for (const answer of [acts, aimed, luck]) {
      const { author, ...data } = message(answer);
      expect(author).toBe(GM);
      expect(JSON.stringify(data)).not.toContain("Secret");
    }
    expect(message(acts).speaker).toEqual({ alias: "" });
    expect(message(aimed).speaker.alias).toBe("hero (h1)");
    expect(message(acts).system.unit).toBe(foeToken.uuid);
  });

  it("is named when it is a character, whom everybody knows", async () => {
    heroToken.hidden = true;
    expect(message(await ask("rollLuck", { unit: heroToken.uuid })).speaker.alias).toBe("hero (h1)");
  });
});

describe("describeBeing", () => {
  it("takes what can be written as it is stored, and what is only read with its effects", async () => {
    const { describeBeing } = await import("../../src/net/beings.mjs");
    const stored = { strikeDice: 1, health: { value: 1, max: 2 }, counter: { value: 3 }, defense: 4, powerScale: 0 };
    const actor = {
      ...{
        type: "adversity",
        name: "foe",
        uuid: "Actor.foe",
        appliedEffects: [],
        statuses: new Set(),
        _source: { system: stored },
      },
      system: {
        ...stored,
        strikeDice: 9,
        health: { value: 9, max: 5 },
        counter: { value: 9 },
        defense: 8,
        powerScale: 1,
      },
      items: [
        { type: "resistance", name: "Fire", system: { rating: 2 } },
        { type: "strike", name: "Fire", system: {} },
      ],
    };
    const token = { uuid: "Token.foe", name: "The foe" };
    const unit = { id: "Actor.foe", actor, token, side: "hostile", role: "adversity" };
    expect(describeBeing({ ...unit, actor: { ...actor, isToken: true } }).actor).toBeNull();
    expect(describeBeing({ ...unit, token: null }).actor).toBeNull();
    expect(describeBeing(unit)).toEqual({
      ...{ actor: "Actor.foe", isHidden: false, isFallen: false },
      ...{ id: "Actor.foe", unit: "Token.foe", name: "The foe", type: "adversity", side: "hostile", role: "adversity" },
      ...{ pools: { strikeDice: 1, wounds: 1, counter: 3 }, conditions: {}, sources: [] },
      ...{ defense: 8, powerScale: 1, maxWounds: 5, resistances: [{ name: "Fire", rating: 2 }] },
    });
  });
});
