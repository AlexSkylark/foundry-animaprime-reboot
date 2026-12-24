import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { debounce } from "./debounce.mjs";
import { sayIn } from "./language.mjs";

// Shortcuts and the row of basic actions without a page: what becomes a shortcut, what a click does, and who sees which
// row when. Foundry's classes are replaced by the little they do for that.

class FakeApplication {
  options = this.constructor.DEFAULT_OPTIONS;
  id = this.options.id;
  element = null;
  /** What each drawing got, only when it was drawn again. */
  drawn = [];
  async render() {
    const options = { parts: ["row"], isFirstRender: !this.element };
    const context = await this._prepareContext(options);
    await this._preRender(context, options);
    this.element ??= {};
    if (options.parts.length) this.drawn.push(await this._preparePartContext("row", context, options));
    return this;
  }
  async _prepareContext() {
    return {};
  }
  async _preRender() {}
}

const hooks = {};
const run = (event, ...data) => (hooks[event] ?? []).map((fn) => fn(...data));
const on = (event, fn) => (hooks[event] ??= []).push(fn);
const documents = new Map();
const create = vi.fn(async (data) => ({ id: "made", ...data }));
vi.stubGlobal("Hooks", { on, once: on });
vi.stubGlobal("CONFIG", { ui: { chat: { CHAT_COMMANDS: {} } }, specialStatusEffects: { DEFEATED: "dead" } });
vi.stubGlobal("foundry", {
  abstract: { TypeDataModel: class {} },
  data: { fields: new Proxy({}, { get: () => class {} }) },
  applications: {
    api: {
      ApplicationV2: FakeApplication,
      DocumentSheetV2: class {},
      HandlebarsApplicationMixin: (Base) => class extends Base {},
    },
  },
  documents: { Macro: { implementation: { create } } },
  utils: {
    debounce,
    getProperty: (object, path) => path.split(".").reduce((value, key) => value?.[key], object),
    escapeHTML: (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;"),
    fromUuidSync(uuid) {
      if (uuid.startsWith("Compendium")) throw new Error("not synchronously");
      return documents.get(uuid) ?? null;
    },
  },
});

const openWindow = vi.fn();
const loadWindow = vi.fn();
vi.doMock("../../src/apps/windows.mjs", () => ({ loadWindow, openWindow }));
const { connectHotbar } = await import("../../src/apps/hotbar.mjs");
const module = await import("../../src/apps/hotbar-row.mjs");
const { SYSTEM_ID } = await import("../../src/config/constants.mjs");
connectHotbar();
const { card: command } = globalThis.CONFIG.ui.chat.CHAT_COMMANDS;

const useItem = vi.fn();
const warn = vi.fn();
const ada = { id: "ada", isGM: false, active: true };
const bob = { id: "bob", isGM: false, active: true };
const gm = { id: "gm", isGM: true, active: true };
let fights;
/** What this user is told, in English. */
const told = () => warn.mock.calls.map(([text]) => text);

function addActor(name, { owners = [], items = [], type = "character" } = {}) {
  const actor = { name, type, uuid: `Actor.${name}`, documentName: "Actor", apps: {}, statuses: new Set() };
  const isOwnedBy = (user) => user.isGM || owners.includes(user.id);
  const system = { chargeDice: 1, strikeDice: 0, health: { value: 0, max: 3 }, isDefeated: false };
  Object.assign(actor, {
    ...{ system, _source: { system }, appliedEffects: [], prototypeToken: { disposition: 1, actorLink: true } },
    testUserPermission: isOwnedBy,
    getDependentTokens: () => [],
    items: Object.assign(new Map(), { filter: () => [] }),
  });
  Object.defineProperty(actor, "isOwner", { get: () => isOwnedBy(globalThis.game.user) });
  actor.items.contents = items.map((data, i) => {
    const item = { id: `${name}${i}`, documentName: "Item", type: "strike", img: "a.webp", sort: i, actor, ...data };
    item.uuid = `${actor.uuid}.Item.${item.id}`;
    item.isAction = !["skill", "resistance"].includes(item.type);
    const useLimit = { times: null, per: "fight" };
    item.system = { basic: true, cost: 0, description: "", useLimit, ...data.system };
    Object.defineProperty(item, "isOwner", { get: () => actor.isOwner });
    actor.items.set(item.id, item);
    documents.set(item.uuid, item);
    return item;
  });
  documents.set(actor.uuid, actor);
  return actor;
}

const unitOf = (actor) => ({ id: actor.uuid, actor, token: null, side: "friendly", role: "fighter" });
function addFight(actor) {
  const members = actor ? [actor.uuid] : [];
  const turn = { acting: members[0] ?? null, acted: [...members], joined: [] };
  const system = { hasBegun: true, round: 1, turn, uses: [], actions: [], boosts: [], once: [], members };
  const fight = { system, combatants: [], actingUnit: actor && unitOf(actor) };
  fights.push(fight);
  return fight;
}

beforeEach(() => {
  documents.clear();
  fights = [];
  for (const mock of [useItem, warn, create, loadWindow, openWindow]) mock.mockReset();
  create.mockImplementation(async (data) => ({ id: "made", ...data }));
  loadWindow.mockResolvedValue(module);
  openWindow.mockResolvedValue(module);
  vi.stubGlobal("ui", { notifications: { warn }, combat: null, hotbar: {} });
  vi.stubGlobal("game", {
    user: { ...ada, assignHotbarMacro: vi.fn() },
    users: [ada, bob, gm],
    macros: [],
    combats: { contents: fights, some: (test) => fights.some(test), viewed: null },
    i18n: { localize: sayIn("en") },
    tooltip: { deactivate() {} },
    [SYSTEM_ID]: { useItem },
  });
});
afterAll(() => {
  vi.doUnmock("../../src/apps/windows.mjs");
  vi.unstubAllGlobals();
});

const drop = (data) => run("hotbarDrop", {}, data, "3").at(-1);
const settled = () => new Promise((resolve) => setTimeout(resolve));

describe("a card dropped on the bar", () => {
  it("becomes a macro that needs no right to run scripts, in the slot", async () => {
    const [item] = addActor("Hero", { owners: ["ada"], items: [{ name: "Kick", img: "kick.webp" }] }).items.contents;
    expect(drop({ type: "Item", uuid: item.uuid })).toBe(false);
    await settled();
    const macro = { name: "Kick", img: "kick.webp", type: "chat", command: `/card ${item.uuid}` };
    expect(create).toHaveBeenCalledExactlyOnceWith(macro);
    expect(globalThis.game.user.assignHotbarMacro).toHaveBeenCalledWith(expect.objectContaining(macro), "3");
  });

  it("takes the macro this user already has, with the card's new name", async () => {
    const [item] = addActor("Hero", { owners: ["ada"], items: [{ name: "High kick" }] }).items.contents;
    const macro = { type: "chat", command: `/card ${item.uuid}`, update: vi.fn() };
    const [others, own] = [
      { ...macro, isAuthor: false },
      { ...macro, isAuthor: true },
    ];
    globalThis.game.macros.push(others, own);
    await module.addShortcut(item, "5");
    expect(create).not.toHaveBeenCalled();
    expect(own.update).toHaveBeenCalledWith({ name: "High kick", img: "a.webp" });
    expect(globalThis.game.user.assignHotbarMacro).toHaveBeenCalledWith(own, "5");
  });

  it("takes the focus from the sheet, so that the number keys work at once", async () => {
    const [item] = addActor("Hero", { owners: ["ada"], items: [{ name: "Kick" }] }).items.contents;
    const activeElement = { blur: vi.fn() };
    globalThis.ui.hotbar.element = { ownerDocument: { activeElement } };
    await module.addShortcut(item, "3");
    expect(activeElement.blur).toHaveBeenCalledOnce();
  });

  it("is refused in words when there is nothing to use, or it is somebody else's", async () => {
    const data = { items: [{ name: "Fire", type: "resistance" }] };
    const [own] = addActor("Hero", { owners: ["ada"], ...data }).items.contents;
    const [other] = addActor("Other", { items: [{ name: "Bite" }] }).items.contents;
    for (const { uuid } of [own, other]) expect(drop({ type: "Item", uuid })).toBe(false);
    await settled();
    expect(told()).toEqual([expect.stringContaining("resistance"), expect.stringContaining("Bite")]);
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    ["an item of the sidebar", { type: "Item", uuid: "Item.loose" }],
    ["an item of an actor in a compendium", { type: "Item", uuid: "Compendium.a.b.Actor.c.Item.d" }],
    ["an actor", { type: "Actor", uuid: "Actor.Hero" }],
    ["something else", {}],
  ])("leaves %s to Foundry", (_what, data) => {
    documents.set("Item.loose", { documentName: "Item", actor: null });
    expect(drop(data)).toBe(true);
    expect(openWindow).not.toHaveBeenCalled();
  });
});

describe("a click on a shortcut", () => {
  const click = async (text) => {
    expect(command.fn("card", text.match(command.rgx))).toBe(false);
    await settled();
  };

  it("uses the card, once at a time", async () => {
    const [item] = addActor("Hero", { owners: ["ada"], items: [{ name: "Kick" }] }).items.contents;
    let finish;
    useItem.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    await click(`/card ${item.uuid}`);
    await click(`/card ${item.uuid}`);
    expect(useItem).toHaveBeenCalledExactlyOnceWith(item, undefined);
    finish();
    await settled();
    await click(`/card ${item.uuid}`);
    expect(useItem).toHaveBeenCalledTimes(2);
  });

  it("says so when the card is gone or no longer this user's", async () => {
    const [item] = addActor("Other", { items: [{ name: "Bite" }] }).items.contents;
    await click("/card Actor.gone.Item.gone");
    await click("/card Compendium.a.b.Actor.c.Item.d");
    await click(`/card ${item.uuid}`);
    expect(told()).toEqual([
      expect.stringContaining("no longer exists"),
      expect.stringContaining("no longer exists"),
      expect.stringContaining("no longer use"),
    ]);
    expect(useItem).not.toHaveBeenCalled();
  });
});

describe("the rows of actions", () => {
  const cards = [
    { name: "Second", sort: 20 },
    { name: "Own", system: { basic: false } },
    { name: "Driving", type: "skill" },
    { name: "First", sort: 10, system: { description: "<i>Hits</i>" } },
    { name: "Dear", sort: 30, system: { cost: 3 } },
  ];
  let row;
  /** The basic row is the lower one. */
  const basic = () => row.drawn.at(-1).rows.at(-1);
  const names = () => (basic()?.cards ?? []).map(({ label }) => label);
  const start = async (user = ada) => {
    Object.assign(globalThis.game.user, user);
    row = new module.HotbarRow();
    await row.start();
  };

  it("has the basic cards of the acting unit in their order, and why one cannot be used", async () => {
    addFight(addActor("Hero", { owners: ["ada"], items: cards }));
    await start();
    expect(names()).toEqual(["First", "Second", expect.stringMatching(/^Dear\. Not enough charge/)]);
    expect(basic().label).toContain("Hero");
    expect(basic().cards.map(({ isUsable }) => isUsable)).toEqual([true, true, false]);
    expect(basic().cards[0].tip).toContain("&lt;i>Hits");
  });

  it("has the unit's own cards above them, and no row without a card", async () => {
    addFight(
      addActor("Hero", { owners: ["ada"], items: [...cards, { name: "Early", sort: -1, system: { basic: false } }] }),
    );
    await start();
    const { rows } = row.drawn[0];
    expect(rows.map(({ label }) => label)).toEqual(["Own actions of Hero", "Basic actions of Hero"]);
    expect(rows[0].cards.map(({ label }) => label)).toEqual(["Early", "Own"]);
  });

  it("has no row without a card", async () => {
    addFight(addActor("Plain", { owners: ["ada"], items: [cards[1]] }));
    await start();
    expect(row.drawn[0].rows.map(({ label }) => label)).toEqual(["Own actions of Plain"]);
  });

  it("is there only while this user's unit has the turn", async () => {
    const [hero, other] = [
      addActor("Hero", { owners: ["ada"], items: cards }),
      addActor("Other", { owners: ["bob"], items: cards }),
    ];
    const fight = addFight(null);
    await start();
    expect(names()).toEqual([]);
    for (const [actor, count] of [
      [hero, 3],
      [other, 0],
      [hero, 3],
      [null, 0],
    ]) {
      Object.assign(fight, { actingUnit: actor && unitOf(actor) });
      if (actor) fight.system.members = [actor.uuid];
      run("updateCombat", fight);
      await settled();
      expect(names()).toHaveLength(count);
    }
  });

  it("goes to the GM while no owner is connected", async () => {
    addFight(addActor("Hero", { owners: ["bob"], items: cards }));
    await start(gm);
    expect(names()).toEqual([]);
    globalThis.game.users = [ada, { ...bob, active: false }, gm];
    run("userConnected");
    await settled();
    expect(names()).toHaveLength(3);
  });

  it("hears of the acting unit and of nobody else, and draws only what is new", async () => {
    const hero = addActor("Hero", { owners: ["ada"], items: cards });
    const other = addActor("Other", { owners: ["ada"], items: cards });
    const fight = addFight(hero);
    await start();
    expect([hero.apps, other.apps].map((apps) => Object.values(apps))).toEqual([[row], []]);
    hero.items.contents[2].name = "Renamed, but not shown";
    await row.render();
    expect(row.drawn).toHaveLength(1);
    hero.system.chargeDice = 3;
    await row.render();
    expect(names()[2]).toBe("Dear");
    fight.actingUnit = unitOf(other);
    fight.system.members = [other.uuid];
    await row.render();
    expect([hero.apps, other.apps].map((apps) => Object.values(apps))).toEqual([[], [row]]);
  });

  it("goes on after its actor closed all its windows", async () => {
    const fight = addFight(addActor("Hero", { owners: ["ada"], items: cards }));
    await start();
    fight.actingUnit = null;
    await row.close();
    expect(names()).toEqual([]);
  });

  it("uses a card with the token that has the turn", async () => {
    const hero = addActor("Hero", { owners: ["ada"], items: cards });
    const token = { name: "Hero's token" };
    addFight(hero).actingUnit = { ...unitOf(hero), token };
    await start();
    row.element = { ownerDocument: {} };
    const target = { closest: () => ({ dataset: { itemId: "Hero0" } }), ownerDocument: {} };
    await row.options.actions.useCard.call(row, {}, target);
    expect(useItem).toHaveBeenCalledWith(hero.items.get("Hero0"), { token });
  });

  it("is loaded when there is a fight, at the start or later", async () => {
    run("ready");
    expect(openWindow).not.toHaveBeenCalled();
    addFight(null);
    openWindow.mockResolvedValue(null);
    // The first try fails in silence.
    loadWindow.mockRejectedValue(new Error("too slow"));
    run("ready");
    await settled();
    expect(openWindow).toHaveBeenCalledWith("hotbar-row");
  });
});
