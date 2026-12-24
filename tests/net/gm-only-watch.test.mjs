import { beforeEach, describe, expect, it, vi } from "vitest";

// The record of what GMs wrote on unlinked tokens, and the question about what is in doubt (WP-022b). Fake documents with the
// hooks in the order in which Foundry's client calls them; the same steps were run on its own classes in Node.

const FLAG = "animaprime-reboot";
const GM = { id: "gm", name: "GM", isGM: true, isActiveGM: true };
const PLAYER = { id: "player", name: "Player", isGM: false };
const script = (amount) => ({ version: 1, requirements: [], before: [], after: [{ amount }] });
const EMPTY = { ...script(0), after: [] };
const settled = () => new Promise((resolve) => setImmediate(resolve));

let hooks;
let watch;
let trust;
let isTrusted;
let scene;
let base;
let shown;
let answer;

const call = (name, ...args) => (hooks[name] ?? []).map((hook) => hook(...args));

class Items extends Map {
  *[Symbol.iterator]() {
    yield* this.values();
  }
}
const readable = (document, id, name) =>
  Object.assign(document, {
    ...{ id, name, pack: null, toAnchor: () => ({ outerHTML: `<a>${name}</a>` }) },
    system: { schema: { fields: { script: { getInitialValue: () => EMPTY } } } },
    async update({ system }) {
      await write(this, system);
    },
  });
function makeCard(actor, id, system, { name = "Card", type = "strike" } = {}) {
  const card = readable({ documentName: "Item", type, actor }, id, name);
  card.uuid = `${actor.uuid}.Item.${id}`;
  card._source = { name, type, system: { cost: 0, raisesFallen: false, script: script(1), ...system } };
  card._stats = { lastModifiedBy: PLAYER.id };
  actor.items.set(id, card);
  if (actor.isToken) actor.token._source.delta.items.push({ _id: id });
  return card;
}
function makeActor(uuid, more) {
  const actor = readable({ documentName: "Actor", type: "adversity", uuid, items: new Items(), ...more }, "a", "Foe");
  actor._source = { name: "Foe", type: "adversity", items: [], system: { enableEdit: false, category: "common" } };
  return actor;
}
/** A token with an actor of its own, and with a card of its own that is still like that of the world actor. */
function makeToken(id, holder = scene) {
  const token = {
    id,
    name: `Foe ${id}`,
    actorLink: false,
    baseActor: base,
    parent: holder,
    _source: { delta: { items: [] } },
  };
  token.actor = makeActor(`Scene.${holder.id}.Token.${id}.Actor.a`, { isToken: true, token });
  makeCard(token.actor, "card");
  holder.tokens.push(token);
  return token;
}
function makeScene(id) {
  const made = { id, name: id, tokens: [], flags: {}, owners: ["gm"], writes: [] };
  made.testUserPermission = (user) => made.owners.includes(user.id);
  made.update = async (update) => {
    made.writes.push(update);
    for (const [path, value] of Object.entries(update)) {
      const [, , , token, place] = path.split(".");
      const { approved = {} } = (made.flags[FLAG] ??= {});
      made.flags[FLAG].approved = approved;
      if (!place) delete approved[token];
      else (approved[token] ??= {})[place] = { ...approved[token][place], ...JSON.parse(JSON.stringify(value)) };
    }
  };
  globalThis.game.scenes.contents.push(made);
  return made;
}

/** An update as Foundry does it, by this GM or, without the hooks before it, by somebody else. */
async function write(document, system, user = GM) {
  const options = {};
  if (user === GM) call(`preUpdate${document.documentName}`, document, { system }, options, user.id);
  Object.assign(document._source.system, structuredClone(system));
  call(`update${document.documentName}`, document, { system }, options, user.id);
  await settled();
}
const doubted = (document) => trust.inDoubt(document).join();
const cardOf = (token) => token.actor.items.get("card");

beforeEach(async () => {
  hooks = {};
  shown = [];
  answer = async () => null;
  vi.stubGlobal("Hooks", {
    on: (name, hook) => (hooks[name] ??= []).push(hook),
    callAll: (name, ...args) => call(name, ...args),
  });
  vi.stubGlobal("game", {
    user: GM,
    users: Object.assign([GM, PLAYER], { get: (id) => [GM, PLAYER].find((user) => user.id === id) }),
    scenes: { contents: [] },
    i18n: { localize: (key, data) => [key, ...Object.values(data ?? {})].join("|") },
    system: {
      documentTypes: {
        Item: { strike: { gmOnlyFields: ["raisesFallen", "script"] }, skill: {} },
        Actor: { adversity: { gmOnlyFields: ["enableEdit", "category"] } },
      },
    },
  });
  vi.stubGlobal("ui", { notifications: { warn: (text, { format }) => shown.push([text, format.name]) } });
  vi.stubGlobal("foundry", {
    applications: { api: { DialogV2: { wait: (options) => (shown.push(options), answer()) } } },
    data: { operators: { ForcedDeletion: class {} } },
    utils: {
      deepClone: structuredClone,
      escapeHTML: (text) => text.replaceAll("<", "&lt;"),
      fromUuidSync: (uuid) =>
        globalThis.game.scenes.contents
          .flatMap(({ tokens }) => tokens.flatMap(({ actor }) => [actor, ...actor.items]))
          .find((one) => one.uuid === uuid) ?? null,
    },
  });
  vi.resetModules();
  trust = await import("../../src/documents/trust.mjs");
  ({ isTrusted } = await import("../../src/net/gm-only.mjs"));
  watch = await import("../../src/net/gm-only-watch.mjs");
  scene = makeScene("s");
  base = makeActor("Actor.a", { isToken: false });
  makeCard(base, "card");
  watch.watchGMOnly();
});

describe("what a GM writes on a token", () => {
  let token;
  let card;
  beforeEach(() => {
    token = makeToken("t1");
    card = cardOf(token);
  });

  it("is good at once, and only as it was written", async () => {
    await write(card, { script: script(5) });
    expect(doubted(card)).toBe("");
    await write(card, { script: script(6) }, PLAYER);
    expect(doubted(card)).toBe("script");
  });

  it("is not written down when nothing in it is only for a GM", async () => {
    await write(card, { cost: 3 });
    await write(token.actor, { strikeDice: 3 });
    expect(scene.writes).toEqual([]);
    const options = {};
    call("preUpdateItem", card, { system: { cost: 4 } }, options, GM.id);
    expect(options).toEqual({});
  });

  it("nor when it came from somebody else, who may say that it did not", async () => {
    const options = { [`${FLAG}Before`]: { [card.uuid]: { doubted: [] } } };
    Object.assign(card._source.system, { script: script(9) });
    call("updateItem", card, { system: { script: script(9) } }, options, PLAYER.id);
    await settled();
    expect([scene.writes, doubted(card)]).toEqual([[], "script"]);
  });

  it("does not cover what a player wrote", async () => {
    await write(card, { script: script(9), raisesFallen: true }, PLAYER);
    await write(card, { cost: 1 });
    expect(doubted(card)).toBe("raisesFallen,script");
    // The GM changes one part of the script; another may still be the player's.
    await write(card, { script: { ...script(9), before: [{}] } });
    await write(card, { raisesFallen: true });
    expect(doubted(card)).toBe("script");
  });

  it("takes an older approval back with it, which a player could go back to", async () => {
    await write(card, { script: script(5) });
    await write(card, { script: script(9) }, PLAYER);
    await write(card, { script: script(1) });
    await write(card, { script: script(5) }, PLAYER);
    expect(doubted(card)).toBe("script");
  });

  it("holds for the actor of the token as well", async () => {
    await write(token.actor, { enableEdit: true });
    expect(doubted(token.actor)).toBe("");
    await write(makeToken("t2").actor, { enableEdit: true }, PLAYER);
    expect(doubted(scene.tokens[1].actor)).toBe("enableEdit");
  });

  it("holds for the category of a unit, after a reload and on a copy of the token", async () => {
    await write(token.actor, { category: "boss" });
    vi.resetModules();
    trust = await import("../../src/documents/trust.mjs");
    expect([doubted(token.actor), trust.trustedValue(token.actor, "category")]).toEqual(["", "boss"]);
    const copy = makeToken("t2");
    copy.actor._source.system.category = "boss";
    expect(trust.trustedValue(copy.actor, "category")).toBe("common");
    call("createToken", copy, {}, GM.id);
    await settled();
    expect(trust.trustedValue(copy.actor, "category")).toBe("boss");
    await write(token.actor, { category: "subBoss" }, PLAYER);
    expect(trust.trustedValue(token.actor, "category")).toBe("common");
  });

  it("is good when it is a new card; one of a player is not", async () => {
    const own = makeCard(token.actor, "own", { script: script(4), raisesFallen: undefined });
    call("createItem", own, {}, PLAYER.id);
    await settled();
    expect(doubted(own)).toBe("script");
    call("createItem", own, {}, GM.id);
    await settled();
    expect(doubted(own)).toBe("");
    expect(scene.writes).toHaveLength(1);
    call("createItem", makeCard(token.actor, "plain", { script: EMPTY, raisesFallen: undefined }), {}, GM.id);
    expect(scene.writes).toHaveLength(1);
  });

  it("is only asked about when it could not be written down", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    scene.update = async () => {
      throw new Error("No");
    };
    await write(card, { script: script(5) });
    expect([warn.mock.calls.length, doubted(card)]).toEqual([1, "script"]);
    warn.mockRestore();
  });
});

describe("a change of the card on the world actor", () => {
  it("leaves older copies in order, and what was in doubt in doubt", async () => {
    const [older, forged] = ["t1", "t2"].map((id) => cardOf(makeToken(id)));
    await write(forged, { script: script(9) }, PLAYER);
    await write(base.items.get("card"), { script: script(2) });
    expect([doubted(older), doubted(forged), Object.keys(scene.flags[FLAG].approved)]).toEqual(["", "script", ["t1"]]);
  });

  it("so does its deletion", async () => {
    const [older, forged] = ["t1", "t2"].map((id) => cardOf(makeToken(id)));
    for (const card of [older, forged]) delete card._source.system.raisesFallen;
    await write(forged, { script: script(9) }, PLAYER);
    const card = base.items.get("card");
    base.items.delete("card");
    call("deleteItem", card, {}, GM.id);
    await settled();
    expect([doubted(older), doubted(forged)]).toEqual(["", "script"]);
  });

  it("is written down by the active GM alone when somebody deleted it", async () => {
    makeToken("t1");
    globalThis.game.user = { ...GM, isActiveGM: false };
    call("deleteItem", base.items.get("card"), {}, GM.id);
    expect(scene.writes).toEqual([]);
    globalThis.game.user = GM;
    call("deleteItem", base.items.get("card"), {}, PLAYER.id);
    expect(scene.writes).toHaveLength(1);
    // Nor is there anything to keep for others when a token loses its own.
    call("deleteItem", cardOf(scene.tokens[0]), {}, GM.id);
    expect(scene.writes).toHaveLength(1);
  });
});

describe("a copy", () => {
  it("of a token made by a GM keeps what was approved, on another scene too, and nothing else", async () => {
    const good = cardOf(makeToken("t1"));
    await write(good, { script: script(5) });
    const paste = async (id, amount, user) => {
      const token = makeToken(id, second);
      cardOf(token)._source.system.script = script(amount);
      call("createToken", token, {}, user.id);
      await settled();
      return doubted(cardOf(token));
    };
    const second = makeScene("s2");
    expect(await paste("p1", 5, GM)).toBe("");
    expect(await paste("p2", 9, GM)).toBe("script");
    expect(await paste("p3", 5, PLAYER)).toBe("script");
    // What a player could have put on record vouches for nothing.
    scene.owners.push(PLAYER.id);
    second.flags = {};
    expect(await paste("p4", 5, GM)).toBe("script");
  });

  it("of a card in doubt is not made by a GM, alone or in an actor, for it would hide where it came from", async () => {
    const card = cardOf(makeToken("t1"));
    const create = (name, _source) => call(`preCreate${name}`, { documentName: name, _source })[0];
    expect(create("Item", structuredClone(card._source))).toBeUndefined();
    await write(card, { script: script(9) }, PLAYER);
    expect(create("Item", structuredClone(card._source))).toBe(false);
    expect(create("Actor", { name: "Foe", type: "adversity", items: [structuredClone(card._source)] })).toBe(false);
    expect(create("Item", structuredClone(base.items.get("card")._source))).toBeUndefined();
    expect(create("Actor", { name: "Foe", type: "adversity", items: [] })).toBeUndefined();
    expect(shown.some(({ content }) => content)).toBe(true);
    expect(shown.filter(Array.isArray)).toEqual(Array(2).fill(["ANIMAPRIME.GMOnly.NotCopied", "Card"]));
  });
});

it("an actor in doubt is not copied by a GM either", async () => {
  const { actor } = makeToken("t1");
  const create = () => call("preCreateActor", { documentName: "Actor", _source: structuredClone(actor._source) })[0];
  expect(create()).toBeUndefined();
  await write(actor, { category: "majorBoss" }, PLAYER);
  expect(create()).toBe(false);
  expect(shown.find(Array.isArray)).toEqual(["ANIMAPRIME.GMOnly.NotCopied", "Foe"]);
  expect(shown.find(({ content }) => content).content).toContain("GMOnly.DecideActor");
  // A GM who makes the same actor by other means has set the value.
  expect(
    call("preCreateActor", {
      documentName: "Actor",
      _source: { ...actor._source, system: { category: "subBoss" } },
    })[0],
  ).toBeUndefined();
});

describe("the GM is asked", () => {
  let card;
  const buttons = () => shown.at(-1).buttons.map(({ action }) => action);
  const meet = async (isAsked = true) => {
    isTrusted(card, { isAsked });
    await settled();
    await settled();
  };
  beforeEach(async () => {
    card = cardOf(makeToken("t1"));
    await write(card, { script: script(9) }, PLAYER);
  });

  it("with what is different, where, and who saved it last, and nothing changes by itself", async () => {
    scene.tokens[0].name = "<b>";
    await meet();
    expect(shown[0].content).toContain("GMOnly.Doubt|Card|&lt;b>|s|ANIMAPRIME.GMOnly.Field.script");
    expect(shown[0].content).toContain("SavedBy|Player");
    expect([buttons(), scene.writes, doubted(card)]).toEqual([["restore", "keep", "later"], [], "script"]);
  });

  it("once at a time, and about a card that fires by itself not again when it was put off", async () => {
    const { promise, resolve } = Promise.withResolvers();
    answer = () => (shown.length > 1 ? "later" : promise);
    await meet();
    await meet();
    expect(shown).toHaveLength(1);
    resolve("later");
    await settled();
    await meet(false);
    expect(shown).toHaveLength(1);
    await meet(true);
    expect(shown).toHaveLength(2);
    // Another value is another question.
    await write(card, { script: script(8) }, PLAYER);
    await meet(false);
    await meet(false);
    expect(shown).toHaveLength(3);
  });

  it("can keep what is there", async () => {
    answer = async () => "keep";
    await meet();
    expect([doubted(card), card._source.system.script]).toEqual(["", script(9)]);
  });

  it("but not what a player put there while the GM looked", async () => {
    answer = async () => {
      await write(card, { script: script(10) }, PLAYER);
      return "keep";
    };
    await meet();
    expect(doubted(card)).toBe("script");
    answer = async () => {
      card._source.system.script.after[0].amount = 11;
      return "keep";
    };
    await meet();
    expect(doubted(card)).toBe("script");
  });

  it("can take what the actor has, or nothing when it has no such card", async () => {
    answer = async () => "restore";
    await meet();
    expect([doubted(card), card._source.system.script]).toEqual(["", script(1)]);
    base.items.delete("card");
    delete card._source.system.raisesFallen;
    await meet();
    expect([doubted(card), card._source.system.script]).toEqual(["", EMPTY]);
  });

  it("cannot keep it where a player could write the record", async () => {
    scene.owners.push(PLAYER.id);
    await meet();
    expect(buttons()).toEqual(["restore", "later"]);
    expect(shown[0].content).toContain("SceneOpen");
  });
});

it("forgets tokens that are gone when the page is loaded, on the active GM's page alone", async () => {
  makeToken("t1");
  for (const id of ["t1", "gone"]) await scene.update({ [`flags.${FLAG}.approved.${id}.card`]: { script: "1" } });
  globalThis.game.user = { ...GM, isActiveGM: false };
  watch.watchGMOnly();
  await settled();
  expect(Object.keys(scene.flags[FLAG].approved)).toEqual(["t1", "gone"]);
  globalThis.game.user = GM;
  watch.watchGMOnly();
  await settled();
  expect(Object.keys(scene.flags[FLAG].approved)).toEqual(["t1"]);
});
