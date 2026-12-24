import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askGM, registerQueries, startAnswering } from "../../src/net/queries.mjs";
import { changeSide } from "../../src/net/sides.mjs";

// The query goes the whole way: askGM, the queue, the handler, applyChanges. Only Foundry is replaced, by documents that
// hold a disposition and a server that writes it. That Foundry does the same is for rows I1 to I3 of
// work/smoke-checklist.md.

const en = JSON.parse(fs.readFileSync(new URL("../../lang/en.json", import.meta.url), "utf8"));

const GM = { id: "gm", name: "GM", isGM: true };
/** Owns everything below, as far as Foundry is concerned. */
const PLAYER = { id: "player", name: "Player", isGM: false };

let documents;
let asker;
/** Documents a module's hook refuses to change. */
let vetoed;
let requests;

const readPath = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);

class FakeDocument {
  static cleanData = (update) => update;

  constructor(documentName, uuid, data) {
    Object.assign(this, { documentName, uuid, id: uuid.split(".").at(-1), parent: null, pack: null, ...data });
    documents.set(uuid, this);
  }

  testUserPermission = () => true;

  updateSource(update) {
    return Object.fromEntries(Object.entries(update).filter(([path, value]) => readPath(this, path) !== value));
  }

  apply(update) {
    for (const [path, value] of Object.entries(update)) {
      if (path === "_id") continue;
      const keys = path.split(".");
      const last = keys.pop();
      (keys.length ? readPath(this, keys.join(".")) : this)[last] = value;
    }
  }
}

function addActor(id, type, { uuid = `Actor.${id}`, ...data } = {}) {
  const getDependentTokens = () => [...documents.values()].filter((d) => d.actorLink && d.baseActor === actor);
  const actor = new FakeDocument("Actor", uuid, {
    type,
    isToken: false,
    prototypeToken: { disposition: -1 },
    getDependentTokens,
    ...data,
  });
  return actor;
}

function addToken(scene, id, baseActor, { actorLink = true, held } = {}) {
  const token = new FakeDocument("Token", `Scene.${scene.id}.Token.${id}`, { parent: scene, baseActor, actorLink });
  token.disposition = -1;
  // An active effect on the token has the last word.
  if (held !== undefined) Object.defineProperty(token, "disposition", { get: () => held, set() {} });
  token.actor = actorLink
    ? baseActor
    : addActor(baseActor.id, baseActor.type, {
        uuid: `${token.uuid}.Actor.${baseActor.id}`,
        isToken: true,
        token,
        getDependentTokens: () => [token],
      });
  return token;
}

/** Leaves out what a hook vetoes and says nothing, as Foundry does. */
async function modifyBatch(operations) {
  requests += 1;
  return operations.map(({ documentName, parent, updates }) =>
    updates.flatMap((update) => {
      const written = [...documents.values()].find(
        (d) => d.documentName === documentName && d.parent === parent && d.id === update._id && !d.isToken && !d.pack,
      );
      if (vetoed.includes(written)) return [];
      written.apply(update);
      return [written];
    }),
  );
}

const copy = (value) => JSON.parse(JSON.stringify(value));
const ask = (actor, side) => askGM("changeSide", { actor, side });
const dispositions = (...tokens) => tokens.map((token) => token.disposition);

let one;
let two;
beforeEach(async () => {
  documents = new Map();
  asker = GM;
  vetoed = [];
  requests = 0;
  [one, two] = [{ id: "s1" }, { id: "s2" }];

  const query = (user) => async (name, data) =>
    copy((await globalThis.CONFIG.queries[name](copy(data), { user: user() })) ?? null);
  const gm = { ...GM, isActiveGM: true, query: query(() => GM), hasPermission: () => true };
  const localize = (key) => readPath(en, key) ?? key;
  vi.stubGlobal("CONFIG", { queries: {} });
  vi.stubGlobal("game", {
    user: gm,
    users: { activeGM: { query: query(() => asker) } },
    i18n: { localize, format: localize },
  });
  vi.stubGlobal("foundry", {
    documents: { modifyBatch },
    utils: {
      // Answers are remembered by request id for as long as the module lives, so across tests.
      randomID: () => crypto.randomUUID().replaceAll("-", "").slice(0, 16),
      fromUuidSync: (uuid) => documents.get(uuid) ?? null,
      hasProperty: (object, path) => path in object,
      isEmpty: (object) => !Object.keys(object).length,
    },
  });
  registerQueries({ changeSide });
  await startAnswering();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("changing sides", () => {
  it.each(["npc", "vehicle", "goal"])(
    "moves a linked %s, there and back, with its prototype and all its tokens, each time in one request",
    async (type) => {
      const actor = addActor("x", type);
      const linked = [addToken(one, "a", actor), addToken(one, "b", actor), addToken(two, "a", actor)];
      const unlinked = addToken(two, "c", actor, { actorLink: false });
      expect(await ask(actor.uuid, "friendly")).toEqual({ side: "friendly" });
      expect([actor.prototypeToken.disposition, ...dispositions(...linked)]).toEqual([1, 1, 1, 1]);
      expect(await ask(actor.uuid, "hostile")).toEqual({ side: "hostile" });
      expect([actor.prototypeToken.disposition, ...dispositions(...linked)]).toEqual([-1, -1, -1, -1]);
      expect(unlinked.disposition).toBe(-1);
      expect(requests).toBe(2);
    },
  );

  it("puts an NPC on no side, where it counts as hostile, and nobody else", async () => {
    const npc = addActor("x", "npc");
    const token = addToken(one, "a", npc);
    expect(await ask(npc.uuid, "neutral")).toEqual({ side: "neutral" });
    expect([npc.prototypeToken.disposition, token.disposition]).toEqual([0, 0]);
    await expect(ask(addActor("van", "vehicle").uuid, "neutral")).rejects.toMatchObject({ code: "refused" });
  });

  it("moves one copy alone, by the uuid of its own actor", async () => {
    const goblin = addActor("goblin", "npc");
    const [a, b] = ["a", "b"].map((id) => addToken(one, id, goblin, { actorLink: false }));
    expect(await ask(a.actor.uuid, "friendly")).toEqual({ side: "friendly" });
    expect([goblin.prototypeToken.disposition, ...dispositions(a, b)]).toEqual([-1, 1, -1]);
  });

  it("settles tokens that disagree", async () => {
    const goal = addActor("ritual", "goal");
    const tokens = [addToken(one, "a", goal), addToken(one, "b", goal)];
    tokens[0].disposition = 1;
    expect(await ask(goal.uuid, "hostile")).toEqual({ side: "hostile" });
    expect(dispositions(...tokens)).toEqual([-1, -1]);
  });

  it("answers with the side it is really on when an active effect holds a token", async () => {
    const vehicle = addActor("van", "vehicle");
    const held = addToken(one, "a", vehicle, { held: -1 });
    expect(await ask(vehicle.uuid, "friendly")).toEqual({ side: "hostile" });
    addToken(one, "b", vehicle).disposition = 1;
    expect(await ask(vehicle.uuid, "friendly")).toEqual({ side: null });
    expect(held.disposition).toBe(-1);
  });

  it("fails when a module vetoes part of it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const vehicle = addActor("van", "vehicle");
    addToken(one, "a", vehicle);
    vetoed = [addToken(two, "b", vehicle)];
    await expect(ask(vehicle.uuid, "friendly")).rejects.toMatchObject({ code: "failed" });
  });
});

describe("refusing to change sides", () => {
  const TEXTS = en.ANIMAPRIME.Query;
  let goblin;
  let token;
  beforeEach(() => {
    goblin = addActor("goblin", "npc");
    token = addToken(one, "a", goblin, { actorLink: false });
  });

  async function expectRefusal(request, message) {
    await expect(request).rejects.toMatchObject({ code: "refused", message });
    expect(requests).toBe(0);
  }

  it("a player, also one who owns the actor, before looking at what they ask", async () => {
    asker = PLAYER;
    await expectRefusal(ask(goblin.uuid, "friendly"), TEXTS.SideNotGM);
    await expectRefusal(ask("Actor.nobody", "sideways"), TEXTS.SideNotGM);
  });

  it.each(["Actor.nobody", "", undefined, null, 5, { uuid: "Actor.goblin" }])("no actor: %j", async (uuid) => {
    await expectRefusal(ask(uuid, "friendly"), TEXTS.NotFound);
  });

  it("no request at all", async () => {
    await expectRefusal(askGM("changeSide", null), TEXTS.NotFound);
  });

  it("another kind of document", async () => {
    await expectRefusal(ask(token.uuid, "friendly"), TEXTS.NotFound);
  });

  it("an actor in a compendium, though the world has one with the same id", async () => {
    const shelved = addActor("goblin", "npc", {
      uuid: "Compendium.world.shelf.Actor.goblin",
      pack: "world.shelf",
    });
    await expectRefusal(ask(shelved.uuid, "friendly"), TEXTS.NotFound);
  });

  it("a copy whose base actor is gone", async () => {
    token.baseActor = null;
    await expectRefusal(ask(token.actor.uuid, "friendly"), TEXTS.NotFound);
  });

  it.each(["secret", "", undefined, null, 1, ["friendly"]])("what is not a side: %j", async (side) => {
    await expectRefusal(ask(goblin.uuid, side), TEXTS.WrongSide);
  });

  it("a hostile character", async () => {
    const hero = addActor("hero", "character", { prototypeToken: { disposition: 1 } });
    await expectRefusal(ask(hero.uuid, "hostile"), TEXTS.WrongSide);
  });
});
