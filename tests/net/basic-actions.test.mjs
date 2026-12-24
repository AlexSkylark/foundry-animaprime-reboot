import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_ID } from "../../src/config/constants.mjs";
import { needsSettling, restoreBasics, settleActor } from "../../src/net/basic-actions.mjs";
import { askGM, registerQueries, startAnswering } from "../../src/net/queries.mjs";
import { addActor, addItem, addScene, addToken, GM, PLAYER, setUpWorld, text, world } from "./actor-helpers.mjs";

const BASICS = [
  ...["Basic Maneuver", "Basic Attack", "Confront Challenge", "Focus Mind"],
  ...["Movement", "Power Strike", "Tactical Assist"],
];
const VEHICLE_BASICS = [
  ...["Offensive Maneuvers", "Ramming", "Perform Task"],
  ...["Defensive Maneuvers", "Supercharge Engine", "Attack Support"],
];

const maneuver = (name, system) => ({
  name,
  type: "maneuver",
  system: { basic: true, basicManeuver: false, ...system },
});
const claw = { name: "Claw", type: "power", system: { basic: false } };
const trait = { name: "Agile", type: "skill", system: { rating: 3 } };

const inOrder = ({ items }) => items.toSorted((a, b) => a.sort - b.sort).map(({ name }) => name);
const marked = ({ items }) => items.filter(({ system }) => system.basicManeuver).map(({ name }) => name);
const isNew = ({ flags }) => flags[SYSTEM_ID]?.isNew;
const settle = (actor) => askGM("settleActor", { actor: actor.uuid });
const restore = (actor, replace) => askGM("restoreBasics", { actor: actor.uuid, replace });

beforeEach(async () => {
  setUpWorld();
  registerQueries({ settleActor, restoreBasics });
  await startAnswering();
});
afterEach(() => vi.unstubAllGlobals());

async function expectRefusal(request, key) {
  await expect(request).rejects.toMatchObject({ code: "refused", message: text(key) });
  expect(world.requests).toEqual([]);
}

describe("an actor of a type that became the NPC (ADR-0011)", () => {
  const open = { name: "x", disposition: 0 };

  it("is one, with all it has, on the side it was", async () => {
    const scene = addScene("s");
    const system = { enableEdit: true, defense: 4 };
    const friend = addActor("friend", { type: "ally", system, items: [claw, trait], prototypeToken: { ...open } });
    const tokens = [0, -1, 1, -2].map((disposition, i) => {
      const token = addToken(scene, `t${i}`, friend, { actorLink: i < 2 });
      return Object.assign(token, { disposition });
    });
    expect(needsSettling(friend)).toBe(true);
    await settle(friend);
    expect([friend.type, friend.system, friend.items.map(({ name }) => name)]).toEqual([
      ...["npc", system],
      ["Claw", "Agile"],
    ]);
    expect([friend.prototypeToken.disposition, ...tokens.map(({ disposition }) => disposition)]).toEqual([
      1, 1, -1, 1, 1,
    ]);
    expect(world.requests).toHaveLength(1);
    expect(needsSettling(friend)).toBe(false);
  });

  it("stays neutral where it was one of the adversaries: it still counts as such", async () => {
    const foe = addActor("foe", { type: "adversity", prototypeToken: { ...open } });
    await settle(foe);
    expect([foe.type, foe.prototypeToken.disposition]).toEqual(["npc", 0]);
  });

  it("is left alone by a server that does not know the new type yet, and as a copy", () => {
    const foe = addActor("foe", { type: "adversity" });
    expect(needsSettling(addToken(addScene("s"), "a", foe, { actorLink: false, delta: { items: [] } }).actor)).toBe(
      false,
    );
    globalThis.game.model.Actor = {};
    expect(needsSettling(foe)).toBe(false);
  });
});

describe("a new actor", () => {
  it.each([
    ["character", BASICS],
    ["npc", BASICS],
    ["vehicle", VEHICLE_BASICS],
  ])("%s: gets its basic cards in order, one of them marked, in one write", async (type, names) => {
    const actor = addActor("x", { type, isNew: true });
    expect(needsSettling(actor)).toBe(true);
    await settle(actor);
    expect(inOrder(actor)).toEqual(names);
    expect(marked(actor)).toEqual([names[0]]);
    expect(new Set(actor.items.map(({ sort }) => sort)).size).toBe(names.length);
    expect(world.requests).toHaveLength(1);
    expect(needsSettling(actor)).toBe(false);
  });

  it("knows where its cards came from, and takes nothing else of the compendium along", async () => {
    const actor = addActor("x", { isNew: true });
    await settle(actor);
    for (const { data } of actor.items) {
      expect(data._stats).toEqual({ compendiumSource: expect.stringMatching(/^Compendium\.animaprime-reboot\./) });
      expect(Object.keys(data)).not.toEqual(
        expect.arrayContaining([expect.stringMatching(/^(_id|ownership|folder)$/)]),
      );
    }
  });

  it("gets them once, however often and by how many windows it is asked", async () => {
    const actor = addActor("x", { isNew: true });
    await Promise.all([settle(actor), settle(actor), settle(actor)]);
    await settle(actor);
    expect(actor.items).toHaveLength(7);
    expect(world.requests).toHaveLength(1);
  });

  it("gets none when it has cards by then, only loses the mark", async () => {
    const actor = addActor("x", { isNew: true, items: [trait] });
    world.beforeCards = () => actor.items.length === 1 && addItem(actor, claw);
    await settle(actor);
    expect(inOrder(actor)).toEqual(["Agile", "Claw"]);
    expect(isNew(actor)).toBeUndefined();
  });

  it("gets them next to its traits", async () => {
    const actor = addActor("x", { isNew: true, items: [trait] });
    await settle(actor);
    expect(actor.items).toHaveLength(8);
  });

  it("gets none without the mark: a GM may have taken them all away", async () => {
    const actor = addActor("x");
    expect(needsSettling(actor)).toBe(false);
    await settle(actor);
    expect(world.requests).toEqual([]);
  });

  it("that is a goal only loses the mark", async () => {
    const goal = addActor("x", { type: "goal", isNew: true });
    await settle(goal);
    expect([goal.items, isNew(goal)]).toEqual([[], undefined]);
    expect(world.requests).toMatchObject([[{ action: "update" }]]);
  });

  it("that is deleted while the cards are read is refused, and nothing is written", async () => {
    const actor = addActor("x", { isNew: true });
    world.beforeCards = () => world.documents.delete(actor.uuid);
    await expectRefusal(settle(actor), "ANIMAPRIME.Query.NotFound");
  });

  it("does not hold up the requests of others when the compendium does not answer, and gets its cards later", async () => {
    vi.useFakeTimers();
    const silence = Promise.withResolvers();
    try {
      const actor = addActor("x", { isNew: true });
      const pack = globalThis.game.packs.get(`${SYSTEM_ID}.basic-actions`);
      const { getDocuments } = pack;
      pack.getDocuments = () => silence.promise;
      const failed = vi.fn();
      const [first, second] = [settle(actor).catch(failed), settle(addActor("g", { type: "goal", isNew: true }))];
      await vi.advanceTimersByTimeAsync(5_500);
      expect(failed).toHaveBeenCalledOnce();
      await Promise.all([first, second]);
      expect([actor.items, isNew(actor)]).toEqual([[], true]);

      pack.getDocuments = getDocuments;
      await settle(actor);
      expect(inOrder(actor)).toEqual(BASICS);
    } finally {
      // Else a failure here would hold up all the tests after it.
      silence.resolve([]);
      await vi.runOnlyPendingTimersAsync();
      vi.useRealTimers();
    }
  });

  it("gets only basic cards that Foundry can read, should a GM have changed the compendium", async () => {
    const { cards } = globalThis.game.packs.get(`${SYSTEM_ID}.basic-actions`);
    cards.find(({ name }) => name === "Movement").invalid = true;
    cards.find(({ name }) => name === "Focus Mind").system.basic = false;
    const actor = addActor("x", { isNew: true });
    await settle(actor);
    expect(inOrder(actor)).toEqual(BASICS.filter((name) => !["Movement", "Focus Mind"].includes(name)));
  });
});

describe("the mark of the basic maneuver", () => {
  it("is put on a copy that lacks it, by its name or by where it came from", async () => {
    const source = "Compendium.animaprime-reboot.basic-actions.Item.dxIZ0ggAkWeYkKNA";
    const renamed = { ...maneuver("Manobra"), _stats: { compendiumSource: source } };
    const actor = addActor("x", { items: [maneuver("Basic Maneuver"), renamed, claw] });
    expect(needsSettling(actor)).toBe(true);
    await settle(actor);
    expect(marked(actor)).toEqual(["Basic Maneuver", "Manobra"]);
    expect(actor.items).toHaveLength(3);
    expect(world.requests).toHaveLength(1);
    expect(needsSettling(actor)).toBe(false);
  });

  it.each([
    ["another maneuver", maneuver("Swift Dance")],
    ["a card of that name that is not basic", maneuver("Basic Maneuver", { basic: false })],
    ["a card of that name that is no maneuver", { ...claw, name: "Basic Maneuver", system: { basic: true } }],
    ["the basic maneuver of vehicles", maneuver("Offensive Maneuvers")],
  ])("is not put on %s", async (_what, item) => {
    const actor = addActor("x", { items: [item] });
    await settle(actor);
    expect(world.requests).toEqual([]);
  });

  it("is not put on copies of another maneuver that a GM has added to the compendium", async () => {
    const { cards } = globalThis.game.packs.get(`${SYSTEM_ID}.basic-actions`);
    cards.push({ ...cards.find(({ type }) => type === "maneuver"), ...maneuver("Dodge"), uuid: "Compendium.dodge" });
    await settle(addActor("x", { items: [maneuver("Dodge")] }));
    expect(world.requests).toEqual([]);
  });

  it("is put on the card of an unlinked copy alone", async () => {
    const goblin = addActor("goblin", { type: "npc", items: [claw] });
    const token = addToken(addScene("s"), "a", goblin, {
      actorLink: false,
      delta: { items: [maneuver("Basic Maneuver")] },
    });
    await settle(token.actor);
    expect([marked(token.actor), marked(goblin)]).toEqual([["Basic Maneuver"], []]);
  });
});

describe("restoring the basic cards", () => {
  const old = [
    { ...maneuver("Basic Maneuver", { basicManeuver: true }), sort: 9 },
    { ...claw, sort: 5 },
  ];
  const changed = { name: "My Attack", type: "strike", system: { basic: true }, sort: 2 };
  let actor;
  beforeEach(() => {
    actor = addActor("x", { items: [...old, changed, trait], owner: PLAYER.id });
  });
  const idsOf = ({ replaced }) => replaced.map(({ id }) => id);

  it("says what it would replace, and writes nothing", async () => {
    const answer = await restore(actor);
    expect(answer.replaced.map(({ name }) => name)).toEqual(["My Attack", "Basic Maneuver"]);
    expect(answer.added).toEqual(BASICS.map((name) => ({ name })));
    expect(world.requests).toEqual([]);
  });

  it("replaces them in one write once that is confirmed, and leaves the rest alone", async () => {
    const kept = actor.items.filter(({ name }) => ["Claw", "Agile"].includes(name));
    const answer = await restore(actor);
    expect(await restore(actor, idsOf(answer).toReversed())).toEqual(answer);
    expect(inOrder(actor)).toEqual(["Agile", "Claw", ...BASICS]);
    expect(actor.items).toEqual(expect.arrayContaining(kept));
    expect(marked(actor)).toEqual(["Basic Maneuver"]);
    expect(world.requests).toHaveLength(1);
  });

  it("gives them back to an actor that has none left", async () => {
    const bare = addActor("y", { type: "vehicle", items: [claw] });
    expect(await restore(bare, [])).toMatchObject({ replaced: [] });
    expect(inOrder(bare)).toEqual(["Claw", ...VEHICLE_BASICS]);
  });

  it("does it once: whoever asks again names cards that are gone", async () => {
    const ids = idsOf(await restore(actor));
    await restore(actor, ids);
    await expect(restore(actor, ids)).rejects.toMatchObject({ message: text("ANIMAPRIME.Basics.Changed") });
    expect(world.requests).toHaveLength(1);
  });

  it.each([[[]], [["nobody"]], [null], ["item1"], [{}], [5]])(
    "refuses what is not what was shown: %j",
    async (replace) => {
      await expectRefusal(restore(actor, replace), "ANIMAPRIME.Basics.Changed");
    },
  );

  it("refuses when a basic card was added since", async () => {
    const ids = idsOf(await restore(actor));
    addItem(actor, changed);
    await expectRefusal(restore(actor, ids), "ANIMAPRIME.Basics.Changed");
  });

  it("is for a GM, and for an owner only while the sheet is unlocked", async () => {
    world.asker = PLAYER;
    await expectRefusal(restore(actor), "ANIMAPRIME.Basics.Locked");
    actor.system.enableEdit = true;
    expect(await restore(actor)).toMatchObject({ replaced: [{ name: "My Attack" }, { name: "Basic Maneuver" }] });
    actor.owner = null;
    await expectRefusal(restore(actor), "ANIMAPRIME.Query.NotOwner");
  });

  it("goes by no lock that a player may have opened: on their own token, or with an effect", async () => {
    const { actor: copy } = addToken(addScene("s"), "t", actor, { actorLink: false });
    Object.assign(copy, { owner: PLAYER.id, _source: { system: { enableEdit: false } } });
    Object.assign(globalThis.game, {
      system: { documentTypes: { Actor: { character: { gmOnlyFields: ["enableEdit", "category"] } } } },
    });
    Object.assign(globalThis.game.users, { some: () => false });
    globalThis.game.scenes.contents[0].flags = {};
    vi.stubGlobal("Hooks", { callAll: vi.fn() });

    world.asker = PLAYER;
    copy.system.enableEdit = true;
    await expectRefusal(restore(copy), "ANIMAPRIME.Basics.Locked");
    copy._source.system.enableEdit = true;
    await expectRefusal(restore(copy), "ANIMAPRIME.GMOnly.Refused");
    expect(globalThis.Hooks.callAll).toHaveBeenCalledOnce();
    actor.system.enableEdit = true;
    // In doubt too, but no matter here.
    copy._source.system.category = "boss";
    await expect(restore(copy)).resolves.toMatchObject({ replaced: [] });
    actor.system.enableEdit = false;
    world.asker = GM;
    await expect(restore(copy)).resolves.toMatchObject({ replaced: [] });
  });

  it("refuses while one of them waits for a choice, which nobody could make without it", async () => {
    const [basic, own] = [changed.name, claw.name].map((name) => actor.items.find((item) => item.name === name).uuid);
    const waits = (item, state = "choosing", author = GM) => [{ author, system: { state, item } }];
    for (const messages of [waits(basic), [...waits(own), ...waits(basic)]]) {
      globalThis.game.messages = messages;
      await expectRefusal(restore(actor), "ANIMAPRIME.Basics.Waiting");
    }
    // One of another item, one that is rolled, one a player made up, one without an author and one of another kind.
    const others = [
      waits(own),
      waits(basic, "pending"),
      waits(basic, "choosing", PLAYER),
      waits(basic, "choosing", null),
    ];
    globalThis.game.messages = [...others.flat(), { author: GM }];
    expect(await restore(actor)).toMatchObject({ replaced: [{ name: "My Attack" }, { name: "Basic Maneuver" }] });
  });

  it("refuses a goal, which has none", async () => {
    await expectRefusal(restore(addActor("g", { type: "goal" })), "ANIMAPRIME.Basics.None");
  });
});

describe("refusing what is no actor of the world", () => {
  it.each(["settleActor", "restoreBasics"])("%s", async (query) => {
    const goblin = addActor("goblin", { type: "npc" });
    const token = addToken(addScene("s"), "a", goblin, { actorLink: false });
    addActor("shelved", { uuid: "Compendium.world.shelf.Actor.shelved", pack: "world.shelf", isNew: true });
    for (const actor of ["Actor.nobody", token.uuid, "Compendium.world.shelf.Actor.shelved", 5, null, undefined])
      await expectRefusal(askGM(query, { actor }), "ANIMAPRIME.Query.NotFound");
    await expectRefusal(askGM(query, null), "ANIMAPRIME.Query.NotFound");
    // Foundry keeps the actor of a copy in memory after its base actor is deleted.
    token.actor.flags = { [SYSTEM_ID]: { isNew: true } };
    world.beforeCards = () => (token.baseActor = null);
    await expectRefusal(askGM(query, { actor: token.actor.uuid }), "ANIMAPRIME.Query.NotFound");
    await expectRefusal(askGM(query, { actor: token.actor.uuid }), "ANIMAPRIME.Query.NotFound");
  });

  it("nor one that is not the asker's", async () => {
    world.asker = PLAYER;
    await expectRefusal(settle(addActor("x", { isNew: true })), "ANIMAPRIME.Query.NotOwner");
  });
});
