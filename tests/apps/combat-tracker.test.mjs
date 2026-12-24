import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { debounce } from "./debounce.mjs";
import { lateDialog } from "../late-dialog.mjs";
import { sayIn } from "./language.mjs";

// The tracker without a page: whom it shows to whom, what is drawn again, and what its buttons ask for. The Combat and
// Combatant documents are ours; Foundry's classes below them, and its tracker, are the little they do for that.

class FakeElement {
  children = [];
  dataset = {};
  parent = null;
  constructor(html = "") {
    this.html = html;
  }
  get ownerDocument() {
    return { activeElement: null };
  }
  contains = (other) => other === this;
  querySelector = (selector) => {
    if (selector === '[role="status"]') return status;
    if (selector === ".ap-unit.active") return this.children.flatMap(({ children }) => children).find(isActing);
    return this.children.find(({ dataset }) => selector === `[data-list="${dataset.list}"]`);
  };
  /** The rows of a list stand below its band, in the section around it, if a test has given it one. */
  closest() {
    return this.parent.section;
  }
  getBoundingClientRect() {
    const { children, section } = this.parent;
    if (!section.clientHeight) return { top: 0, bottom: 0 };
    const top = 100 + BAND + children.indexOf(this) * ROW - section.scrollTop;
    return { top, bottom: top + ROW };
  }
  remove() {
    this.parent.children = this.parent.children.filter((one) => one !== this);
    this.parent = null;
  }
  insertBefore(element, next) {
    moves.push(element);
    element.parent?.children.splice(element.parent.children.indexOf(element), 1);
    this.children.splice(next ? this.children.indexOf(next) : this.children.length, 0, element);
    element.parent = this;
  }
  replaceWith(element) {
    if (!this.parent) return;
    this.parent.children[this.parent.children.indexOf(this)] = element;
    Object.assign(element, { parent: this.parent });
    this.parent = null;
  }
}
const ROW = 50;
const BAND = 20;
/** What was put into a list since the last look. */
let moves = [];
const page = new FakeElement();
page.children = ["turns", "friendly", "hostile", "goals"].map((list) =>
  Object.assign(new FakeElement(), { dataset: { list }, parent: page }),
);
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const STYLES = "styles/windows/combat-tracker.css";
const isActing = ({ html }) => JSON.parse(html).isActing;
/** What a screen reader is told, and how often. */
const status = {
  said: [""],
  get textContent() {
    return this.said.at(-1);
  },
  set textContent(text) {
    this.said.push(text);
  },
};

class FakeTracker {
  element = page;
  options = this.constructor.DEFAULT_OPTIONS;
  isPopout = false;
  viewed = null;
  isDrawn = false;
  /** The names of the parts and rows drawn since the last look, and all that went into the page. */
  drawn = [];
  #queue = null;
  /** One after the other, and the first begins at once. */
  async render(options = {}) {
    const work = this.#queue ? this.#queue.then(() => this.#draw(options)) : this.#draw(options);
    const done = work
      .catch(() => {})
      .then(() => {
        if (this.#queue === done) this.#queue = null;
      });
    this.#queue = done;
    return work;
  }
  _configureRenderOptions(options) {
    const asked = "combat" in options ? options.combat : this.viewed;
    this.viewed = asked ?? globalThis.game.combats.contents[0] ?? null;
  }
  async #draw(given) {
    this._configureRenderOptions(given);
    const options = { parts: Object.keys(this.constructor.PARTS), isFirstRender: !this.isDrawn };
    const context = await this._prepareContext(options);
    if (options.isFirstRender) await this._preFirstRender(context, options);
    await this._preRender(context, options);
    const result = await this._renderHTML(context, options);
    this._replaceHTML(result, page, options);
    if (options.isFirstRender) await this._onFirstRender(context, options);
    await this._onRender(context, options);
    this.isDrawn = true;
    return this;
  }
  get combats() {
    return globalThis.game.combats.contents;
  }
  async _prepareContext() {
    return {};
  }
  async _preFirstRender() {}
  async _preRender() {}
  async _onFirstRender() {}
  async _onRender() {}
  _onActivate() {}
  async _renderHTML(context, options) {
    for (const part of options.parts) {
      const content = await this._preparePartContext(part, context, options);
      pageText += JSON.stringify(content);
      drawn.push(part);
    }
  }
  _replaceHTML() {}
  /** Makes the still of a video once. */
  async _getCombatantThumbnail(one) {
    if (!one._videoSrc) return one.img;
    return (one._thumb ??= await makeStill(one._videoSrc));
  }
  _getEntryContextOptions() {
    return ["Update", "Clear", "Reroll", "Remove"].map((name) => ({ label: `COMBATANT.ACTIONS.${name}` }));
  }
  _getCombatContextOptions() {
    return [{ label: "COMBAT.ACTIONS.EditName" }, { label: "COMBAT.InitiativeReset" }];
  }
  _attachFrameListeners() {}
  _onCombatantMouseDown() {
    mouseDown();
  }
  _onPanToCombatant(combatant) {
    pan(combatant);
  }
  hoverCombatant(combatant, isOver) {
    hover(combatant, isOver);
  }
}
let makeStill = async (video) => `still of ${video}`;
const [hover, pan, mouseDown] = [vi.fn(), vi.fn(), vi.fn()];
let drawn = [];
let pageText = "";
const look = () => {
  const seen = { drawn, moves: moves.length };
  drawn = [];
  moves = [];
  return seen;
};

const hooks = {};
const run = (event, ...data) => (hooks[event] ?? []).map((fn) => fn(...data));
vi.stubGlobal("Hooks", { on: (event, fn) => (hooks[event] ??= []).push(fn) });
vi.stubGlobal("CSS", { escape: (text) => text });
vi.stubGlobal("CONST", { DEFAULT_TOKEN: "token.svg" });
vi.stubGlobal("CONFIG", { specialStatusEffects: { DEFEATED: "dead" }, ui: {} });
class Combat {
  activate = vi.fn();
  prepareDerivedData() {}
  _onDelete(_options, userId) {
    const { combat: directory } = globalThis.ui;
    if (directory.viewed === this) directory.render({ combat: null });
    if (userId === globalThis.game.user.id) directory.viewed?.activate();
  }
}
class Combatant {
  get isDefeated() {
    return this.defeated || this.actor.statuses.has("dead");
  }
  get visible() {
    return this.isOwner || !this.hidden;
  }
}
const documents = new Map();
vi.stubGlobal("foundry", {
  abstract: { TypeDataModel: class {} },
  data: { fields: new Proxy({}, { get: () => class {} }) },
  documents: { Combat, Combatant },
  applications: {
    sidebar: { tabs: { CombatTracker: FakeTracker } },
    handlebars: {
      loadTemplates: async () => {},
      async renderTemplate(_path, row) {
        drawn.push(row.name ?? row.divider);
        return JSON.stringify(row);
      },
    },
  },
  utils: {
    debounce,
    fromUuidSync: (uuid) => documents.get(uuid) ?? null,
    parseHTML(html) {
      pageText += html;
      return new FakeElement(html);
    },
  },
});
const [openWindow, loadWindow] = [vi.fn(), vi.fn(async () => {})];
vi.doMock("../../src/apps/windows.mjs", () => ({ loadWindow, openWindow }));
const module = await import("../../src/apps/combat-tracker.mjs");
const { connectTracker } = await import("../../src/apps/tracker.mjs");
const { AnimaPrimeCombat } = await import("../../src/documents/combat.mjs");
const { AnimaPrimeCombatant } = await import("../../src/documents/combatant.mjs");

const GM = { id: "gm", isGM: true, hasPermission: () => true };
const PLAYER = { id: "player", isGM: false, hasPermission: () => true };
const ask = vi.fn(async () => null);
AnimaPrimeCombat.ask = ask;

const scene = { id: "s", tokens: [], isView: true };
function addActor(name, type, { disposition = -1, isOwned = false, statuses = [], ...system } = {}) {
  const goal = { progressDice: 1, difficulty: 4, progressPercent: 25, completions: 0, loomingTurns: 0 };
  const fighter = { health: { value: 1, max: 3 }, threatDice: 77, powerScale: 88, effectiveDefense: 99 };
  const data = { ...(type === "goal" ? goal : fighter), ...system };
  const actor = {
    ...{ name, type, uuid: `Actor.${name}`, isToken: false, prototypeToken: { disposition } },
    ...{
      system: { ...data, _source: data },
      _source: { system: data },
      statuses: new Set(statuses),
      toggleStatusEffect: vi.fn(),
    },
    appliedEffects: statuses.map((status) => ({ statuses: new Set([status]), flags: {} })),
    getDependentTokens: () => scene.tokens.filter((one) => one.actor === actor),
    get isOwner() {
      return globalThis.game.user.isGM || isOwned;
    },
  };
  return actor;
}
function addToken(actor, { name = actor.name, ...more } = {}) {
  const id = `t${scene.tokens.length}`;
  const { disposition } = actor.prototypeToken;
  const token = { id, uuid: `Scene.s.Token.${id}`, name, actor, baseActor: actor, disposition, hidden: false };
  Object.assign(token, { documentName: "Token", parent: scene, ...more });
  // What is stored. A test may give it another picture, as an update does.
  token._source = {
    get texture() {
      return token.texture ?? { src: null };
    },
  };
  scene.tokens.push(token);
  documents.set(token.uuid, token);
  return token;
}
let count = 0;
function addCombatant(fight, token, more) {
  const id = `c${(count += 1)}`;
  const { actor } = token;
  const combatant = Object.assign(new AnimaPrimeCombatant(), {
    ...{ id, uuid: `Combat.${fight.id}.Combatant.${id}`, tokenId: token.id, token, actor, parent: fight },
    ...{ _source: { img: `${actor.name}.webp` }, hidden: false, defeated: false, ...more },
  });
  Object.defineProperty(combatant, "isOwner", { get: () => actor.isOwner });
  fight.combatants.push(combatant);
  return combatant;
}
function addFight(id, tokens = []) {
  const combatants = [];
  Object.defineProperty(combatants, "contents", { get: () => [...combatants] });
  combatants.get = (one) => combatants.find((combatant) => combatant.id === one);
  const turn = { side: "friendly", acting: null, acted: [], joined: [] };
  const system = {
    ...{ round: 0, turn, members: [], step: "now", states: {}, boosts: [] },
    get hasBegun() {
      return this.round > 0;
    },
  };
  const fight = Object.assign(new AnimaPrimeCombat(), {
    ...{ id, uuid: `Combat.${id}`, name: "", combatants, system },
    ...{ updateEmbeddedDocuments: vi.fn(), deleteEmbeddedDocuments: vi.fn() },
  });
  globalThis.game.combats.contents.push(fight);
  for (const token of tokens) addCombatant(fight, token);
  return fight;
}
function begin(fight, turn = {}) {
  fight.system.round = 1;
  fight.system.members = [...new Set(fight.combatants.map(({ actor }) => actor.uuid))];
  Object.assign(fight.system.turn, turn);
}

let hero;
let foe;
let fight;
let tracker;
const { AnimaPrimeCombatTracker } = module;
async function open(viewed = fight, user = PLAYER) {
  globalThis.game.user = user;
  pageText = "";
  tracker = new AnimaPrimeCombatTracker();
  tracker.viewed = viewed;
  globalThis.ui.combat = tracker;
  await tracker.render();
  return tracker;
}
/** As they were drawn, with all that each says of where the unit stands as `states`. */
const rows = (list) =>
  page.querySelector(`[data-list="${list}"]`).children.map(({ html }) => {
    const row = JSON.parse(html);
    const told = [row.spare && { label: row.spare }, row.standing, row.above ?? row.below].filter(Boolean);
    return { ...row, states: told.flatMap(({ label }) => label.split(" · ")) };
  });
const names = (list) => rows(list).map(({ name, divider }) => name ?? divider);
const press = (action, combatant, data, ownerDocument = {}) => {
  const row = { dataset: { combatantId: combatant?.id } };
  const target = { ownerDocument, dataset: { action, ...data }, closest: () => row };
  if ("body" in ownerDocument) ownerDocument.activeElement ??= target;
  return AnimaPrimeCombatTracker.DEFAULT_OPTIONS.actions[action].call(tracker, {}, target);
};

beforeEach(() => {
  documents.clear();
  scene.tokens = [];
  for (const event of Object.keys(hooks)) delete hooks[event];
  for (const list of page.children) Object.assign(list, { children: [], section: undefined });
  for (const mock of [ask, hover, pan, mouseDown, openWindow]) mock.mockClear();
  vi.stubGlobal("ui", {});
  vi.stubGlobal("game", { user: GM, combats: { contents: [] }, i18n: { localize: sayIn("en") } });
  hero = addToken(addActor("Hero", "character", { isOwned: true }));
  foe = addToken(addActor("Foe", "adversity"));
  fight = addFight("f", [hero, foe]);
  look();
});
afterAll(() => {
  vi.doUnmock("../../src/apps/windows.mjs");
  vi.unstubAllGlobals();
});

describe("what a player's page gets", () => {
  it("has of the numbers of an enemy only its power scale (Q46)", async () => {
    begin(fight);
    await open();
    expect(names("hostile")).toEqual(["Foe"]);
    expect(JSON.stringify(rows("hostile"))).not.toMatch(/77|99/);
    expect(rows("hostile")[0].scale).toEqual({ value: "+88", label: "Power scale +88" });
    expect(JSON.stringify(rows("friendly"))).toMatch(/77/);
    await open(fight, GM);
    expect(JSON.stringify(rows("hostile"))).toMatch(/88.*77/);
  });

  it("has nothing of a hidden unit: by its combatant or its token, before the fight, waiting, acting and acted", async () => {
    const unseen = addToken(addActor("Lurker", "adversity"), { hidden: true });
    const covered = addToken(addActor("Shade", "adversity"));
    const goal = addToken(addActor("Trap", "goal"), { hidden: true });
    const [one, two] = [addCombatant(fight, unseen), addCombatant(fight, covered, { hidden: true })];
    const ids = [one.id, two.id, goal.uuid, unseen.uuid];
    const states = [
      {},
      { acted: [hero.actor.uuid], side: "hostile" },
      { acted: [unseen.actor.uuid], acting: unseen.actor.uuid, side: "hostile" },
    ];
    const check = () => {
      expect(pageText).not.toMatch(/Lurker|Shade|Trap/);
      for (const id of ids) expect(pageText).not.toContain(`"${id}"`);
    };
    await open();
    check();
    for (const turn of states) {
      begin(fight, turn);
      await open();
      check();
    }
    expect(pageText).toContain("Waiting for the Gamemaster");
    await open(fight, GM);
    expect(names("turns")).toEqual(["Lurker"]);
    expect(names("hostile")).toEqual(["Foe", "Shade"]);
    expect([...rows("turns"), ...rows("hostile")].map(({ states: words }) => words)).toEqual([
      ["acting", "hidden on the map"],
      [],
      ["hidden"],
    ]);
    expect(names("goals")).toEqual(["Trap"]);
  });

  it("reads and sounds the same, also as it changes, whether an unseen unit has the turn, may take it or nobody can act", async () => {
    const unseen = addToken(addActor("Lurker", "adversity"), { hidden: true });
    addCombatant(fight, unseen);
    const done = [hero.actor.uuid, foe.actor.uuid];
    const texts = [];
    for (const turn of [
      { acted: done, acting: null, side: "hostile" },
      { acted: [...done, unseen.actor.uuid], acting: unseen.actor.uuid, side: "hostile" },
      { acted: [...done, unseen.actor.uuid], acting: null, side: "hostile" },
    ]) {
      // After a choice that the player sees, and with the next one.
      begin(fight, { acted: [foe.actor.uuid], acting: null, side: "friendly" });
      await open();
      status.said = [status.textContent];
      look();
      begin(fight, turn);
      await tracker.render();
      const change = [pageText, look()];
      begin(fight, { acted: [], acting: null, side: "friendly" });
      await tracker.render();
      texts.push(JSON.stringify([change, pageText, look(), status.said]));
      expect(status.said).toEqual(["The main side chooses who acts", "", "The main side chooses who acts"]);
      begin(fight, turn);
      await open();
      texts.push(pageText);
    }
    expect(new Set(texts).size).toBe(2);
  });

  it("has no gap in the queue where an unseen unit had its turn, which the GM sees there", async () => {
    const unseen = addToken(addActor("Lurker", "adversity"), { hidden: true });
    addCombatant(fight, unseen);
    const [one, two, three] = [hero, unseen, foe].map(({ actor }) => actor.uuid);
    const queue = async (acted, reader) => {
      begin(fight, { acted, acting: null, side: "friendly" });
      await open(fight, reader);
      return names("turns");
    };
    expect(await queue([one, two, three], GM)).toEqual(["Hero", "Lurker", "Foe"]);
    expect(await queue([one, two, three])).toEqual(["Hero", "Foe"]);
    const text = pageText;
    await queue([one, three]);
    expect(pageText).toBe(text);
  });

  it("names a unit with a hidden and an open token by the open one", async () => {
    const other = addToken(foe.actor, { name: "Mask", hidden: false });
    foe.hidden = true;
    foe.name = "True name";
    addCombatant(fight, other);
    await open();
    expect(names("hostile")).toEqual(["Mask"]);
    expect(pageText).not.toContain("True name");
  });

  it("knows a goal by the one of its tokens that is not hidden", async () => {
    const gate = addActor("Gate", "goal", { loomingTurns: 2 });
    addToken(gate, { name: "Secret gate", hidden: true });
    addToken(gate);
    await open();
    expect(names("goals")).toEqual(["Gate"]);
    expect(rows("goals")[0]).toMatchObject({
      ...{ countdown: { label: "Rounds left: 2" }, progress: { label: "Progress: 25%" } },
    });
  });

  it("knows a goal by its token on any scene of the fight, and by none on another", async () => {
    const gate = addActor("Gate", "goal");
    addToken(gate, { name: "Secret gate", hidden: true });
    const tower = { id: "tower", tokens: [], isView: false };
    // `addToken` puts everything on the one scene.
    const moved = (token) => {
      scene.tokens.splice(scene.tokens.indexOf(token), 1);
      tower.tokens.push(Object.assign(token, { parent: tower }));
      return token;
    };
    moved(addToken(gate, { name: "Open gate" }));
    await open();
    expect(names("goals")).toEqual([]);
    addCombatant(fight, moved(addToken(addActor("Guard", "adversity"))));
    await open();
    expect(names("goals")).toEqual(["Open gate"]);
    await open(fight, GM);
    expect(names("goals")).toEqual(["Secret gate"]);
  });
});

describe("the rows", () => {
  it("are units: one with two tokens has one, and lights up for both", async () => {
    const second = addCombatant(fight, addToken(hero.actor, { name: "Hero 2" }));
    await open();
    expect(names("friendly")).toEqual(["Hero"]);
    const row = (combatantId) => ({ dataset: { combatantId }, classList: { toggle: vi.fn() } });
    const [turn, own, other] = [fight.combatants[0].id, fight.combatants[0].id, "foe"].map(row);
    tracker.element = { querySelectorAll: () => [turn, own, other] };
    tracker.popout = { rendered: true, hoverCombatant: hover };
    tracker.hoverCombatant(second, true);
    // Its turns in the queue too, and in the window beside the sidebar.
    for (const { classList } of [turn, own]) expect(classList.toggle).toHaveBeenCalledWith("hover", true);
    expect(other.classList.toggle).not.toHaveBeenCalled();
    expect(hover).toHaveBeenCalledWith(second, true);
  });

  it("stand for all combatants of the unit when the GM hides, marks or removes it", async () => {
    const second = addCombatant(fight, addToken(hero.actor));
    await open(fight, GM);
    const [first] = fight.combatants;
    const ids = [first.id, second.id];
    await tracker._onToggleHidden(first);
    expect(fight.updateEmbeddedDocuments).toHaveBeenLastCalledWith(
      "Combatant",
      ids.map((_id) => ({ _id, hidden: true })),
    );
    second.defeated = true;
    await tracker._onToggleDefeatedStatus(first);
    expect(fight.updateEmbeddedDocuments).toHaveBeenLastCalledWith(
      "Combatant",
      ids.map((_id) => ({ _id, defeated: false })),
    );
    expect(hero.actor.toggleStatusEffect).toHaveBeenCalledWith("dead", { overlay: true, active: false });
    const remove = tracker._getEntryContextOptions().at(-1);
    remove.onClick({}, { closest: () => ({ dataset: { combatantId: first.id } }) });
    expect(fight.deleteEmbeddedDocuments).toHaveBeenCalledWith("Combatant", ids);
  });

  it("say where each unit stands", async () => {
    const out = addToken(addActor("Late", "ally", { disposition: 1 }));
    const joined = addToken(addActor("Newcomer", "ally", { disposition: 1 }));
    const fallen = addToken(addActor("Fallen", "character", { isDefeated: true }));
    for (const token of [joined, fallen]) addCombatant(fight, token);
    begin(fight, { acted: [], joined: [joined.actor.uuid] });
    addCombatant(fight, out);
    await open();
    const words = Object.fromEntries(rows("friendly").map(({ name, states }) => [name, states]));
    expect(words).toMatchObject({ Hero: [], Fallen: ["knocked out"], Late: ["takes no part"] });
    expect(words.Newcomer).toEqual(["acts from the next round on"]);
    expect(rows("friendly")[0].take).not.toBeNull();
    begin(fight, { acted: [hero.actor.uuid], acting: null, side: "hostile" });
    await open();
    expect(rows("turns")).toMatchObject([{ name: "Hero", states: ["has acted"] }]);
    // Who falls, or comes too late, without a turn stays where it was.
    expect(names("friendly")).toEqual(["Fallen", "Allies", "Newcomer", "Late"]);
    expect(rows("hostile")[0].states).toEqual(["may act"]);
  });

  it("tell of who has more than one turn", async () => {
    const id = hero.actor.uuid;
    hero.actor._source.system.turns = 2;
    begin(fight, { acted: [id], acting: id });
    await open();
    expect(rows("turns")[0].states).toEqual(["acting", "turns after this one: 1"]);
    begin(fight, { acting: null, side: "hostile" });
    await open();
    expect(names("turns")).toEqual(["Hero"]);
    expect(rows("friendly")[0]).toMatchObject({ states: ["acts again this round"], take: null });
    begin(fight, { acted: [id, foe.actor.uuid], side: "friendly" });
    await open();
    expect(rows("friendly")[0]).toMatchObject({ states: [] });
    expect(rows("friendly")[0].take).not.toBeNull();
    begin(fight, { acted: [id, foe.actor.uuid, id], side: "hostile", extra: [], lost: [id] });
    await open();
    expect(names("turns")).toEqual(["Hero", "Foe", "Hero"]);
    expect(rows("turns").at(-1)).toMatchObject({ states: ["has acted", "turns it will lose: 1"] });
  });

  it("tell of turns and actions that a card gave, of an enemy too", async () => {
    const id = foe.actor.uuid;
    begin(fight, { acted: [id], acting: id, side: "hostile", extra: [id], more: [id] });
    await open();
    expect(rows("turns").at(-1).states).toEqual(["acting", "extra turns: 1", "extra actions this turn: 1"]);
    // It stays in the record of the round, and is over with the turn.
    begin(fight, { acted: [id, id], acting: id });
    await open();
    expect(rows("turns").at(-1).states).toEqual(["acting"]);
  });

  it("do not tell a player that an enemy has more turns by itself", async () => {
    const id = foe.actor.uuid;
    const pageOf = async (turns) => {
      foe.actor.system.turns = turns;
      const pages = [];
      for (const turn of [
        { acted: [] },
        { acted: [id], acting: id },
        { acted: [id], acting: null, side: "friendly" },
      ]) {
        begin(fight, { acting: null, ...turn });
        await open();
        pages.push(pageText);
      }
      return pages;
    };
    expect(await pageOf(3)).toEqual(await pageOf(1));
  });

  it("say how long a condition still lasts, and whether the turn in progress counts", async () => {
    const id = hero.actor.uuid;
    begin(fight, { acted: [id], acting: id });
    const { mark } = fight.turnOf();
    const lasting = (status, lasts) => ({
      statuses: new Set([status]),
      flags: { "animaprime-reboot": { lasts } },
    });
    hero.actor.appliedEffects = [
      lasting("dazed", { turns: 1, last: mark }),
      lasting("hexed", { turns: 1, last: "an earlier one" }),
      lasting("marked", { rounds: 2 }),
    ];
    await open();
    expect(rows("turns")[0].conditions.map(({ name }) => name)).toEqual([
      "Dazed. Turns of its own left after this one: 1",
      "Hexed. Turns of its own left: 1",
      "Marked. Rounds left, this one included: 2",
    ]);
  });

  it("say first that a unit has a boost armed, for as long as it is", async () => {
    const id = hero.actor.uuid;
    begin(fight, { acted: [id], acting: id });
    hero.actor.appliedEffects = [{ statuses: new Set(["supported"]), flags: {} }];
    fight.system.boosts = [{ id: "b1", unit: id }];
    await open();
    const [boosted, supported] = rows("turns")[0].conditions;
    expect([boosted.name, supported.name]).toEqual(["Boosted", "Supported"]);
    expect(boosted.icon).toBe(supported.icon);
    fight.system.boosts = [];
    await tracker.render();
    expect(rows("turns")[0].conditions.map(({ name }) => name)).toEqual(["Supported"]);
  });

  it("do not say that a unit takes no part before the GM's client could let it in", async () => {
    vi.useFakeTimers();
    try {
      begin(fight);
      await open();
      const late = addCombatant(fight, addToken(addActor("Late", "ally", { disposition: 1 })));
      run("createCombatant", late);
      await tracker.render();
      expect(rows("friendly").at(-1)).toMatchObject({ name: "Late", states: [] });
      fight.system.members.push(late.actor.uuid);
      fight.system.turn.joined = [late.actor.uuid];
      await tracker.render();
      expect(rows("friendly").at(-1).states).toEqual(["acts from the next round on"]);

      const refused = addCombatant(fight, addToken(addActor("Refused", "ally", { disposition: 1 })));
      run("createCombatant", refused);
      await tracker.render();
      expect(rows("friendly").at(-1).states).toEqual([]);
      await vi.advanceTimersByTimeAsync(3_000);
      await tracker.render();
      expect(rows("friendly").at(-1)).toMatchObject({ name: "Refused", states: ["takes no part"] });
    } finally {
      vi.useRealTimers();
    }
  });

  it("are there without a fight, and without one that has begun", async () => {
    globalThis.game.combats.contents = [];
    await open(null, GM);
    expect(["turns", "friendly", "hostile", "goals"].flatMap(names)).toEqual([]);
    expect(pageText).toContain("There is no fight.");
    await open(fight, GM);
    expect(pageText).toContain("startCombat");
    expect(rows("friendly")[0]).toMatchObject({ states: [], take: null });
  });
});

describe("drawing again", () => {
  it("draws nothing when nothing shown has changed, and one row for a change of one unit", async () => {
    for (let i = 0; i < 28; i++) addCombatant(fight, addToken(addActor(`Extra ${i}`, "adversity")));
    begin(fight);
    await open();
    expect(rows("hostile")).toHaveLength(29);
    const before = [...page.children[2].children];
    look();

    foe.actor.system.strikeDice = 4;
    await tracker.render();
    // Of an enemy, a player reads the same words for these two numbers.
    foe.actor.system._source.threatDice = 78;
    await tracker.render();
    expect(look()).toEqual({ drawn: [], moves: 0 });

    scene.tokens[10].name = "Renamed";
    await tracker.render();
    expect(look()).toEqual({ drawn: ["Renamed"], moves: 0 });
    const after = page.children[2].children;
    expect(after.filter((element, i) => element !== before[i])).toHaveLength(1);
  });

  it("moves only the unit that joins, leaves or changes side, and draws it again when it is back", async () => {
    begin(fight);
    await open(fight, GM);
    look();
    const third = addToken(addActor("Third", "adversity"));
    const combatant = addCombatant(fight, third);
    await tracker.render();
    expect(look()).toEqual({ drawn: ["Third"], moves: 1 });
    third.disposition = 1;
    await tracker.render();
    expect(names("friendly")).toEqual(["Hero", "Allies", "Third"]);
    expect(names("hostile")).toEqual(["Foe"]);
    look();
    fight.combatants.splice(fight.combatants.indexOf(combatant), 1);
    await tracker.render();
    expect(names("friendly")).toEqual(["Hero"]);
    // Who may go is the same with the ally and without it.
    expect(look()).toEqual({ drawn: [], moves: 0 });
    fight.combatants.push(combatant);
    await tracker.render();
    expect(names("friendly")).toEqual(["Hero", "Allies", "Third"]);
  });

  it("follows what Foundry does not tell its tracker, once for many changes, and not a token that walks", async () => {
    await open();
    const render = vi.spyOn(tracker, "render").mockResolvedValue(tracker);
    run("updateToken", foe, { x: 100, y: 200 });
    run("updateActor", hero.actor, {});
    run("updateScene", {}, { name: "New" });
    await Promise.resolve();
    expect(render).not.toHaveBeenCalled();
    run("updateScene", {}, { flags: { "animaprime-reboot": { approved: {} } } });
    await Promise.resolve();
    expect(render).toHaveBeenCalledOnce();
    render.mockClear();
    run("updateToken", foe, { hidden: true });
    run("updateToken", hero, { name: "New" });
    run("updateActor", addActor("Gate", "goal"), {});
    await Promise.resolve();
    expect(render).toHaveBeenCalledOnce();
  });

  /** As Foundry's: written once, until the document is made ready anew. */
  const keepPictures = () => {
    for (const one of fight.combatants) {
      one._source.img = null;
      one.reset = vi.fn(function () {
        const src = this.token?.texture?.src;
        const isVideo = src?.endsWith(".webm");
        Object.assign(this, { img: isVideo ? undefined : (src ?? this.actor.img), _videoSrc: isVideo ? src : null });
      });
    }
  };

  it("shows the new picture of a token at once, also the still of a video, and that of who has none", async () => {
    keepPictures();
    await open(fight, GM);
    const pictures = () => [...rows("friendly"), ...rows("hostile")].map(({ img }) => img);
    const change = async (event, document, changed) => {
      run(event, Object.assign(document, changed), changed);
      await Promise.resolve();
      await tracker.render();
      return pictures();
    };
    const foes = pictures().slice(1);
    expect(await change("updateToken", hero, { texture: { src: "new.webp" } })).toEqual(["new.webp", ...foes]);
    expect(await change("updateToken", hero, { texture: { src: "a.webm" } })).toEqual(["still of a.webm", ...foes]);
    expect(await change("updateToken", hero, { texture: { src: "b.webm" } })).toEqual(["still of b.webm", ...foes]);
    hero.texture = null;
    expect(await change("updateActor", hero.actor, { img: "face.webp" })).toEqual(["face.webp", ...foes]);
    expect(fight.combatants[1].reset).not.toHaveBeenCalled();
  });

  it("does not go back to the old picture when the fight is read anew while Foundry fades", async () => {
    keepPictures();
    await open(fight, GM);
    // What a combatant takes from the token is the old one for a second.
    hero.texture = { src: "old.webp" };
    Object.defineProperty(hero, "_source", { value: { texture: { src: "new.webp" } } });
    for (const one of fight.combatants) one.reset();
    await tracker.render();
    expect(rows("friendly")[0].img).toBe("new.webp");
    // One that the GM gave to the combatant comes first.
    fight.combatants[0]._source.img = "mask.webp";
    await tracker.render();
    expect(rows("friendly")[0].img).toBe("mask.webp");
  });

  it("shows the last of several pictures given quickly, not the still of a video that was still being made", async () => {
    keepPictures();
    await open(fight, GM);
    const waiting = {};
    const before = makeStill;
    makeStill = (video) => new Promise((resolve) => (waiting[video] = () => resolve(`still of ${video}`)));
    const give = async (src) => {
      hero.texture = { src };
      run("updateToken", hero, { texture: hero.texture });
      await new Promise((resolve) => setTimeout(resolve));
    };
    const finish = async (video) => {
      waiting[video]();
      await new Promise((resolve) => setTimeout(resolve));
    };
    await give("a.webm");
    await give("b.webm");
    await finish("a.webm");
    await finish("b.webm");
    await tracker.render();
    expect(rows("friendly")[0].img).toBe("still of b.webm");
    // And a picture after a video.
    await give("c.webm");
    await give("face.webp");
    await finish("c.webm");
    await tracker.render();
    expect(rows("friendly")[0].img).toBe("face.webp");
    makeStill = before;
  });

  it("draws the usual picture for a video of which no still can be made, and the next picture at once", async () => {
    keepPictures();
    await open(fight, GM);
    const before = makeStill;
    makeStill = vi.fn(async () => {
      throw new Error("no such file");
    });
    const give = async (src) => {
      hero.texture = { src };
      run("updateToken", hero, { texture: hero.texture });
      await new Promise((resolve) => setTimeout(resolve));
      await tracker.render();
      return rows("friendly")[0].img;
    };
    expect(await give("gone.webm")).toBe("token.svg");
    await tracker.render();
    expect(makeStill).toHaveBeenCalledOnce();
    makeStill = before;
    expect(await give("b.webm")).toBe("still of b.webm");
  });

  it("follows at once who fights without a token, also when its actor has one outside the fight", async () => {
    const { actor } = hero;
    Object.assign(fight.combatants[0], { token: null, tokenId: null });
    expect(actor.getDependentTokens()).toEqual([hero]);
    keepPictures();
    await open(fight, GM);
    const now = async (changed) => {
      run("updateActor", Object.assign(actor, changed), changed);
      await new Promise((resolve) => setTimeout(resolve));
      const [{ name, img }] = rows("friendly");
      return [name, img];
    };
    expect(await now({ img: "face.webp" })).toEqual(["Hero", "face.webp"]);
    expect(await now({ name: "Heroine" })).toEqual(["Heroine", "face.webp"]);
    const render = vi.spyOn(tracker, "render").mockResolvedValue(tracker);
    run("createActiveEffect", { target: actor });
    await Promise.resolve();
    expect(render).toHaveBeenCalledOnce();
  });

  it("shows the other of two fights when that one is looked at", async () => {
    const other = addFight("g", [addToken(addActor("Stranger", "adversity"))]);
    await open(fight, GM);
    tracker.viewed = other;
    await tracker.render();
    expect(names("hostile")).toEqual(["Stranger"]);
    expect(names("friendly")).toEqual([]);
  });
});

describe("a fight that is deleted", () => {
  // The pools that go back at the end of a fight are written with its deletion, and draw the tracker right before it.
  const remove = (one) => {
    tracker.render();
    globalThis.game.combats.contents = globalThis.game.combats.contents.filter((other) => other !== one);
    one._onDelete({}, "gm");
  };

  it("gives its place to another one at once, also while the tracker is being drawn", async () => {
    const other = addFight("g", [addToken(addActor("Stranger", "adversity"))]);
    await open(fight, GM);
    remove(fight);
    expect(fight.activate).not.toHaveBeenCalled();
    expect(other.activate).toHaveBeenCalledOnce();
    await tracker.render();
    expect(names("hostile")).toEqual(["Stranger"]);
    expect(names("friendly")).toEqual([]);
  });

  it("leaves an empty tracker when it was the last one", async () => {
    await open(fight, GM);
    remove(fight);
    expect(fight.activate).not.toHaveBeenCalled();
    await tracker.render();
    expect(tracker.viewed).toBeNull();
    expect(["turns", "friendly", "hostile", "goals"].flatMap(names)).toEqual([]);
  });

  it("does not come back with a drawing that was asked for before", async () => {
    const [second, third] = [addFight("g"), addFight("h")];
    await open(fight, GM);
    remove(fight);
    remove(second);
    await tracker.render();
    expect(tracker.viewed).toBe(third);
    expect(third.activate).toHaveBeenCalledOnce();
  });
});

describe("the buttons", () => {
  it("ask for the steps by the methods of the fight, and for a turn by the combatant", async () => {
    begin(fight);
    await open();
    await press("takeTurn", fight.combatants[0]);
    expect(ask).toHaveBeenLastCalledWith("takeTurn", { combatant: fight.combatants[0].uuid });
    const at = { combat: "Combat.f", step: "now" };
    for (const [action, query] of Object.entries({
      nextTurn: "endTurn",
      previousTurn: "cancelTurn",
      nextRound: "nextRound",
    })) {
      await press(action);
      expect(ask).toHaveBeenLastCalledWith(query, at);
    }
  });

  describe("to go back and forward by a turn", () => {
    /** The page as the keyboard finds it: the first of these selectors that is there gets the focus. */
    const pressWith = async (action, usable) => {
      const body = {};
      const button = { name: action, ownerDocument: { body }, dataset: { action }, closest: () => null };
      const page = button.ownerDocument;
      page.activeElement = button;
      const focused = [];
      const found = (selector) => usable[selector] && { ...usable[selector], focus: () => focused.push(selector) };
      tracker.element = { ownerDocument: page, querySelector: found };
      const step = vi.fn(async () => void (page.activeElement = body));
      fight[action] = step;
      await AnimaPrimeCombatTracker.DEFAULT_OPTIONS.actions[action].call(tracker, {}, button);
      expect(step).toHaveBeenCalledOnce();
      return focused;
    };
    const steps = () => JSON.parse(pageText.match(/\{"name":"Turns","steps":\[.*?\]\}/)[0]).steps;
    beforeEach(() => begin(fight, { acted: [hero.actor.uuid], acting: hero.actor.uuid }));

    it("are the GM's, as the fight allows, and stay when no turn is taken", async () => {
      Object.assign(fight.system.turn, { acted: [], acting: null });
      for (const [name, value] of Object.entries({ canGoBack: false, canGoForward: true }))
        Object.defineProperty(fight, name, { value });
      await open(fight, GM);
      expect(names("turns")).toEqual([]);
      expect(steps().map(({ action, isDisabled }) => [action, isDisabled])).toEqual([
        ["goBack", true],
        ["goForward", false],
      ]);
      await open();
      expect(steps()).toEqual([]);
      expect(pageText).not.toMatch(/goBack|goForward/);
      expect(read("templates/combat/band.hbs")).toContain("{{#if isDisabled}} disabled{{/if}}");
      expect(read(STYLES)).toMatch(/&:not\(:has\(li, button\)\) \{\s+display: none;/);
    });

    it("keep the keyboard focus, or give it to the other when there is no further way", async () => {
      await open(fight, GM);
      const other = ".ap-band button:enabled";
      expect(await pressWith("goBack", { '[name="goBack"]': {}, [other]: {} })).toEqual(['[name="goBack"]']);
      const last = { '[name="goBack"]': { disabled: true }, [other]: {} };
      expect(await pressWith("goBack", last)).toEqual([other]);
    });

    it("of the turn stand below the lists and before those of the fight, and have the focus before the side that chooses", async () => {
      expect(Object.keys(AnimaPrimeCombatTracker.PARTS).slice(-2)).toEqual(["below", "footer"]);
      const [strip, choice, empty] = [".ap-now:has(*)", "[data-choosing], .ap-unit.active button", "[data-empty]"];
      await open();
      expect(await pressWith("previousTurn", { [strip]: {}, [choice]: {} })).toEqual([strip]);
      expect(await pressWith("nextTurn", { [choice]: {}, [empty]: {} })).toEqual([choice]);
      // Nobody is left: the keyboard waits before the next round, not on it.
      expect(await pressWith("nextTurn", { [empty]: {} })).toEqual([empty]);
    });

    it("do nothing at the second click of a double click, but for the arrows", async () => {
      await open(fight, GM);
      const { actions } = AnimaPrimeCombatTracker.DEFAULT_OPTIONS;
      const clicked = async (name, detail, heading = null) => {
        const done = vi.fn();
        tracker.viewed = { [name]: done };
        const button = { name, dataset: { action: name }, ownerDocument: {}, closest: () => heading };
        await actions[name].call(tracker, { detail }, button);
        return done.mock.calls.length;
      };
      for (const detail of [0, 1]) expect(await clicked("nextRound", detail)).toBe(1);
      // The last is "Redo turn" of a player, which comes to the place of "Cancel turn".
      for (const step of ["nextRound", "endCombat", "goForward"]) expect(await clicked(step, 2)).toBe(0);
      for (const arrow of ["goBack", "goForward"]) expect(await clicked(arrow, 5, {})).toBe(1);
    });
  });

  it("have the keyboard focus again only once the window of a question is gone", async () => {
    begin(fight, { acted: [hero.actor.uuid] });
    fight.system.entered = [];
    globalThis.game.messages = { contents: [], filter: () => [] };
    await open(fight, GM);
    for (const answer of [true, false]) {
      const { DialogV2, page, button } = lateDialog(answer);
      globalThis.foundry.applications.api = { DialogV2 };
      tracker.element = { ownerDocument: page, querySelector: () => button };
      // The button that is pressed has it.
      page.activeElement = null;
      ask.mockClear();
      await press("endCombat", fight.combatants[0], {}, page);
      expect([ask.mock.calls.length, page.activeElement === button]).toEqual([answer ? 1 : 0, true]);
    }
  });

  it("ask once for a double click, and again after a failure", async () => {
    begin(fight);
    await open();
    let fail;
    ask.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    const first = press("nextTurn");
    await press("nextTurn");
    expect(ask).toHaveBeenCalledOnce();
    fail(new Error("no"));
    await expect(first).rejects.toThrow("no");
    await press("nextTurn");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("select a unit from its row and its name, and find a goal by its token", async () => {
    const gate = addToken(addActor("Gate", "goal"));
    await open();
    const event = (button) => ({ type: "click", target: { closest: () => button } });
    const row = (dataset) => ({ dataset, closest: () => row(dataset) });
    tracker._onCombatantMouseDown(event(null), row({ combatantId: "c1" }));
    expect(mouseDown).toHaveBeenCalledOnce();
    tracker._onCombatantMouseDown(event({}), row({ combatantId: "c1" }));
    expect(mouseDown).toHaveBeenCalledOnce();
    tracker._onCombatantMouseDown(event(null), row({ combatantId: "", token: gate.uuid }));
    expect(pan).toHaveBeenCalledWith({ token: gate, sceneId: "s" });
  });
});

it("has a tooltip only for a text that is cut", async () => {
  await open();
  const heard = {};
  tracker.element = { addEventListener: (event, fn) => (heard[event] = fn) };
  tracker._attachFrameListeners();
  // The button of a name and the text in it. Foundry's styles let the pointer through to the button, so that is what it
  // points at, and where Foundry looks for a tooltip.
  const text = { textContent: " Benedita of the Seven Tides ", clientWidth: 90 };
  const button = {
    dataset: {},
    closest: (selector) => (selector === "[data-if-cut]" ? button : null),
    matches: () => true,
    querySelector: (selector) => (selector === "span" ? text : null),
  };
  const over = (scrollWidth) => {
    Object.assign(text, { scrollWidth });
    heard.pointerover({ target: button });
    return button.dataset.tooltipText;
  };
  expect([over(90), over(180), over(90)]).toEqual([undefined, "Benedita of the Seven Tides", undefined]);
  heard.pointerover({ target: { closest: () => null } });

  // Foundry shows none to who comes by keyboard.
  const tooltip = { activate: vi.fn(), deactivate: vi.fn() };
  globalThis.game.tooltip = tooltip;
  const focus = (scrollWidth, target = button) => {
    Object.assign(text, { scrollWidth });
    heard.focusin({ target });
    return tooltip.activate.mock.calls.length;
  };
  const byMouse = { ...button, matches: (selector) => !selector.includes(":focus-visible") };
  expect([focus(90), focus(180, byMouse), focus(180)]).toEqual([0, 0, 1]);
  // Another button.
  expect(focus(180, { matches: (selector) => selector === ":focus-visible" })).toBe(1);
  expect(tooltip.activate).toHaveBeenLastCalledWith(button);
  tooltip.deactivate.mockClear();
  heard.focusout();
  expect(tooltip.deactivate).toHaveBeenCalledOnce();

  const row = readFileSync(new URL("../../templates/combat/row.hbs", import.meta.url), "utf8");
  // On the button itself, and beside the list: below or above it, it would lie on somebody's threat.
  expect(row).toMatch(
    /<button [^>]*ap-unit__name[^>]* data-if-cut data-tooltip-direction="LEFT"><span>\{\{name\}\}<\/span>/,
  );
});

describe("the unit that acts", () => {
  /** Gives the lists a height on the page, and says how far each is scrolled. In a closed tab nothing has a height. */
  const layOut = (height) =>
    page.children.map((list) => {
      const section = { clientHeight: height, scrollTop: 0 };
      const at = (length) => (section.clientHeight ? length : 0);
      Object.defineProperty(section, "firstElementChild", { get: () => ({ offsetHeight: at(BAND) }) });
      section.getBoundingClientRect = () => ({ top: at(100), bottom: at(100) + section.clientHeight });
      Object.assign(list, { section });
      return section;
    });
  beforeEach(() => {
    status.said = [""];
    for (let i = 1; i < 10; i++) addCombatant(fight, addToken(addActor(`Foe ${i}`, "adversity")));
  });
  const act = (index) => {
    const { uuid } = fight.combatants[index].actor;
    begin(fight, { side: "hostile", acting: uuid, acted: [...fight.system.turn.acted, uuid] });
  };

  it("is brought into sight at the end of the queue, once for each turn, and the lists stay", async () => {
    const [turns, , hostile] = layOut(140);
    begin(fight);
    await open();
    hostile.scrollTop = 30;
    for (let i = 1; i < 6; i++) act(i);
    await tracker.render();
    // The fifth of five rows ends at the lower edge.
    expect(names("turns")).toHaveLength(5);
    expect(turns.scrollTop).toBe(BAND + 5 * ROW - 140);
    // The reader looks at others, and something changes.
    turns.scrollTop = 0;
    foe.name = "Renamed";
    await tracker.render();
    expect(names("turns")[0]).toBe("Renamed");
    expect([turns.scrollTop, hostile.scrollTop]).toEqual([0, 30]);
    // The last turn is cancelled, and taken up again.
    begin(fight, { acting: null, acted: fight.system.turn.acted.slice(0, -1) });
    await tracker.render();
    expect(names("turns")).toHaveLength(4);
    expect(names("hostile")).toContain("Foe 4");
    act(5);
    await tracker.render();
    expect([turns.scrollTop, hostile.scrollTop]).toEqual([BAND + 5 * ROW - 140, 30]);
    // A new round.
    begin(fight, { acting: null, acted: [] });
    await tracker.render();
    expect([names("turns"), names("hostile").length]).toEqual([[], 10]);
  });

  it("is brought into sight when the tab is opened, also when its turn began before", async () => {
    const [turns] = layOut(0);
    begin(fight);
    await open();
    for (let i = 1; i < 6; i++) act(i);
    await tracker.render();
    expect(turns.scrollTop).toBe(0);
    turns.clientHeight = 140;
    tracker._onActivate();
    expect(turns.scrollTop).toBe(BAND + 5 * ROW - 140);
    turns.scrollTop = 0;
    foe.name = "Renamed";
    await tracker.render();
    expect(turns.scrollTop).toBe(0);
  });

  it("is told to a screen reader when the turn begins, as is the side that chooses, and not again", async () => {
    layOut(140);
    begin(fight);
    await open();
    act(9);
    await tracker.render();
    foe.name = "Renamed";
    await tracker.render();
    fight.system.turn.acting = null;
    fight.system.turn.side = "friendly";
    await tracker.render();
    hero.name = "Renamed too";
    await tracker.render();
    const choice = "The main side chooses who acts";
    expect(status.said).toEqual(["", choice, "Foe 8 is acting", choice]);
  });

  it("is not in the strip with the buttons of the turn, which is plain ground or not there without them", () => {
    const strip = read("templates/combat/now.hbs");
    expect(strip).toMatch(
      /^<div [^>]*\{\{#unless text\}\}\{\{#unless buttons\}\}\{\{#if isKept\}\} data-empty\{\{else\}\} hidden\{\{\/if\}\}/,
    );
    expect(strip).not.toContain("spoken");
    // What speaks is in the part that is never drawn again.
    expect(read("templates/combat/tracker.hbs")).toContain('<p class="ap-sr" role="status"></p>');
  });
});

it("ends all at the right at one edge, with a scroll bar or without", () => {
  const styles = read(STYLES);
  // The width of the panel less that of the row is the scroll bar, whatever its width is.
  expect(styles).toMatch(/\.ap-tracker \{[^}]*--end: calc\(14px \+ 100% - 100cqi\);[^}]*container-type: inline-size;/);
  for (const what of ["\\.ap-tracker \\.ap-label", "\\.ap-unit"])
    expect(styles).toMatch(
      new RegExp(`\\n {2}${what} \\{[^}]*padding: [^;]+ var\\(--end\\) 5px var\\(--ap-space-2\\);`),
    );
});

it("scrolls the queue and each side by itself, and leaves the goals their place", () => {
  const styles = read(STYLES);
  const [, tracker] = styles.match(/\n {2}\.ap-tracker \{(.*?)\n {2}\}/s);
  expect(tracker).toMatch(/\n {4}section \{\s+overflow: hidden auto;/);
  expect(tracker).toMatch(/> section \{[^}]*flex: none;\s+max-block-size: 31%;/);
  const [, units] = styles.match(/\n {2}\.ap-tracker__units \{([^}]*)/);
  expect(units).toMatch(/grid-template-rows: repeat\(3, minmax\(0, max-content\)\);\s+min-block-size: 0;/);
  // The lists and what scrolls them are in a part without anything that changes: how far they are scrolled is not lost.
  expect(read("templates/combat/tracker.hbs")).not.toMatch(/\{\{(?!localize)/);
});

it("cuts the inner line of a button from the corner of that button, whatever its size is", () => {
  // The lines are borders, which keep to the pixels of the screen. The layers of `ap-cut` do not, so no button has it.
  const [, button] = read("styles/components/controls.css").match(/\n {4}\.ap-button \{(.*?)\n {4}\}/s);
  expect(button).toMatch(/border-radius: var\(--cut\);\s+corner-shape: bevel;/);
  const [, face] = read("styles/components/controls.css").match(/\n {4}\.ap-button__face \{(.*?)\n {4}\}/s);
  expect(face).toMatch(
    /border-radius: calc\(var\(--cut\) - 0\.586 \* var\(--between\) - 0\.6px\);\s+corner-shape: bevel;/,
  );
  // A cut or a distance set here again would not follow that of the tracker.
  expect(face).not.toMatch(/--cut:|--between:/);
  for (const file of ["components/button", "combat/row", "items/cost", "items/foot"])
    expect(read(`templates/${file}.hbs`)).not.toMatch(/class="ap-button[^"]*\bap-cut\b/);
});

it("never takes the word of the threat away", () => {
  // The buttons stand in the first line, the word in the second, where nothing is hidden for them.
  const [first, second] = read("templates/combat/row.hbs").split('<div class="ap-unit__line">').slice(1);
  expect([first.includes("ap-unit__controls"), second.includes("ap-unit__stage")]).toEqual([true, true]);
  const styles = read(STYLES);
  const [, stage] = styles.match(/\n {2}\.ap-unit__stage \{([^{}]*)/);
  expect(stage).not.toMatch(/overflow|wrap/);
  const used = styles.slice(styles.indexOf(".ap-unit:is(:hover, :focus-within) {"));
  expect(used.match(/\.ap-unit__\w+/g)).toEqual([".ap-unit__controls", ".ap-unit__above", ".ap-unit__standing"]);
});

it("has nothing about initiative: menus, templates, and Foundry's windows", async () => {
  await open(fight, GM);
  const labels = (entries) => entries.map(({ label }) => label);
  expect(labels(tracker._getEntryContextOptions())).toEqual(["COMBATANT.ACTIONS.Update", "COMBATANT.ACTIONS.Remove"]);
  expect(labels(tracker._getCombatContextOptions())).toEqual(["COMBAT.ACTIONS.EditName"]);
  const folder = new URL("../../templates/combat/", import.meta.url);
  for (const file of readdirSync(folder))
    expect(readFileSync(new URL(file, folder), "utf8")).not.toMatch(/initiative|roll/i);

  const remove = vi.fn();
  const element = { querySelector: vi.fn(() => ({ closest: () => ({ remove }) })) };
  run("renderCombatantConfig", {}, element);
  run("renderCombatTrackerConfig", {}, element);
  const asked = element.querySelector.mock.calls.map(([selector]) => selector);
  const setting = (name) => `[name="core.combatTrackerConfig.${name}"]`;
  expect(asked).toEqual(['[name="initiative"]', setting("resource"), setting("skipDefeated")]);
  expect(remove).toHaveBeenCalledTimes(3);
});

describe("the stand-in", () => {
  const standIn = () => {
    connectTracker();
    globalThis.ui.combat = new globalThis.CONFIG.ui.combat();
    return globalThis.ui.combat;
  };

  it("lets the real tracker take its place, once, with the fight that is looked at", async () => {
    openWindow.mockResolvedValue(module);
    const first = standIn();
    first.viewed = fight;
    first.hoverCombatant(fight.combatants[0], true);
    expect(hover).not.toHaveBeenCalled();
    const [one, two] = await Promise.all([first.render({ force: true }), first.render({})]);
    expect(one).toBeInstanceOf(AnimaPrimeCombatTracker);
    expect(two).toBe(one);
    expect(globalThis.ui.combat).toBe(one);
    expect(one.viewed).toBe(fight);
  });

  it("does not hold on to a fight that is deleted while it loads", async () => {
    openWindow.mockResolvedValue(module);
    const first = standIn();
    first.viewed = fight;
    globalThis.game.combats.contents = [];
    fight._onDelete({}, "gm");
    expect(fight.activate).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(globalThis.ui.combat).toBeInstanceOf(AnimaPrimeCombatTracker));
    expect(globalThis.ui.combat.viewed).toBeNull();
  });

  it("tries again at a click on its tab, also when that is open, and tells a failure once", async () => {
    openWindow.mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValue(module);
    const button = new EventTarget();
    const first = standIn();
    globalThis.ui.sidebar = { element: { querySelector: () => button } };
    await Promise.all([first.render({ force: true }), first.render({})]);
    expect(openWindow).toHaveBeenCalledOnce();
    button.dispatchEvent(new Event("click"));
    // Foundry tells of it as well, when another tab was open.
    first._onActivate();
    await vi.waitFor(() => expect(openWindow).toHaveBeenCalledTimes(2));
    await first.render({});
    expect(globalThis.ui.combat).toBeInstanceOf(AnimaPrimeCombatTracker);
    const { length } = openWindow.mock.calls;
    expect(length).toBe(3);
  });

  it("stays when the file cannot be loaded, and tries again", async () => {
    loadWindow.mockRejectedValueOnce(new Error("too slow"));
    openWindow.mockResolvedValueOnce(null).mockResolvedValue(module);
    const first = standIn();
    expect(await first.render({ force: true })).toBe(first);
    first._onActivate();
    await vi.waitFor(() => expect(globalThis.ui.combat).toBeInstanceOf(AnimaPrimeCombatTracker));
  });
});
