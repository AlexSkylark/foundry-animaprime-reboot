import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sayIn } from "./language.mjs";

// The sheet without a page: who may do what, what is written, and which parts are drawn again. Foundry's classes are
// replaced by the little they do for that.

class FakeSheet {
  tabGroups = {};
  rendered = true;
  render = vi.fn();
  changeTab = vi.fn();
  constructor({ document }) {
    this.actor = document;
  }
  get isEditable() {
    return this.actor.isOwner;
  }
  async _prepareContext() {
    return {};
  }
  async _preRender() {}
  async _onRender() {
    if (!this.isEditable) this._toggleDisabled(true);
  }
  _toggleDisabled(disabled) {
    this.areControlsOff = disabled;
  }
  _onDropItem() {
    return "sorted";
  }
  _onSortItem() {
    return "sorted";
  }
}
const create = vi.fn(async (data) => ({ ...data }));
vi.stubGlobal("CONST", { DOCUMENT_OWNERSHIP_LEVELS: { OBSERVER: 2 }, SORT_INTEGER_DENSITY: 100000 });
vi.stubGlobal("CONFIG", { specialStatusEffects: { DEFEATED: "dead" } });
const onError = vi.fn();
vi.stubGlobal("Hooks", { onError });
vi.stubGlobal("foundry", {
  abstract: { TypeDataModel: class {} },
  data: { fields: new Proxy({}, { get: () => class {} }) },
  applications: {
    api: { DialogV2: {}, HandlebarsApplicationMixin: (Base) => class extends Base {} },
    sheets: { ActorSheetV2: FakeSheet },
  },
  documents: { Item: { implementation: { create } } },
  utils: { fromUuidSync: () => null },
});
const { CharacterSheet } = await import("../../src/apps/character-sheet.mjs");
const { SYSTEM_ID } = await import("../../src/config/constants.mjs");
const { actions } = Object.getPrototypeOf(CharacterSheet).DEFAULT_OPTIONS;

let actor;
let sheet;
let user;
const useItem = vi.fn();

const click = (action, dataset = {}) =>
  actions[action].call(sheet, {}, { dataset, closest: () => ({ dataset }), getAttribute: () => null, focus() {} });
/** Until the queue of changes is empty. */
const settled = () => new Promise((resolve) => setTimeout(resolve));

const itemsOf = (list) =>
  Object.assign(new Map(list.map((item) => [item.id, item])), {
    contents: list,
    some: (test) => list.some(test),
    map: (make) => list.map(make),
  });

beforeEach(() => {
  const system = {
    ...{ health: { value: 1, max: 3 }, defense: 4, effectiveDefense: 4, powerScale: 0, enableEdit: false },
    ...{ actionDice: 1, actionDiceMax: 2, strikeDice: 3, chargeDice: 0, threatDice: 1, reroll: 2 },
    ...{ edgeDice: 0, guardDice: 0, counter: { value: 0, name: "" }, isDefeated: false },
    ...{ race: "", profession: "", passion: "", background: "" },
    traits: { trait1: { name: "" }, trait2: { name: "" }, trait3: { name: "" } },
  };
  system._source = system;
  const own = { id: "s", name: "Strike", type: "strike", img: "", sort: 5 };
  own.system = { basic: false, cost: 0, description: "", hasScripts: false };
  const trait = { id: "t", name: "Driving", type: "skill", img: "", sort: 9, system: { rating: 3 } };
  actor = {
    // In a compendium, so that no unit in play has to be made up.
    ...{ name: "Hero", img: "", type: "character", uuid: "Actor.hero", pack: "a.pack", isOwner: true, isToken: false },
    ...{ system, items: itemsOf([own, trait]), appliedEffects: [], statuses: new Set() },
    getDependentTokens: () => [],
    toggleStatusEffect: vi.fn(),
    update: vi.fn(async (changes) => {
      for (const [path, value] of Object.entries(changes)) {
        const keys = path.split(".");
        const last = keys.pop();
        keys.reduce((node, key) => node[key], actor)[last] = value;
      }
    }),
  };
  for (const item of actor.items.contents) item.parent = actor;
  user = { isGM: false };
  vi.stubGlobal("game", {
    user,
    combats: { contents: [] },
    i18n: { localize: sayIn("en") },
    [SYSTEM_ID]: { useItem },
  });
  create.mockClear();
  onError.mockClear();
  useItem.mockReset().mockResolvedValue(null);
  sheet = new CharacterSheet({ document: actor });
  sheet.element = { ownerDocument: { activeElement: {}, body: null } };
});
afterAll(() => vi.unstubAllGlobals());

describe("a locked sheet", () => {
  it("takes no change from its owner, however it is asked", async () => {
    click("stepPool", { pool: "strike", by: "1" });
    click("stepWound", { by: "1" });
    click("stepCount", { kind: "edge", by: "1" });
    click("toggleLock");
    click("toggleCondition", { condition: "burning" });
    await click("addItem", { type: "skill" });
    await sheet._onDropItem({}, { id: "x" });
    await settled();
    expect(actor.update).not.toHaveBeenCalled();
    expect(actor.toggleStatusEffect).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(sheet.isEditable).toBe(false);
  });

  it("lets its owner use cards, one at a time", async () => {
    await Promise.all([click("useCard", { itemId: "s" }), click("useCard", { itemId: "s" })]);
    expect(useItem).toHaveBeenCalledTimes(1);
    await click("useCard", { itemId: "s" });
    expect(useItem).toHaveBeenCalledTimes(2);
  });

  it("lets nobody else use them", async () => {
    actor.isOwner = false;
    await click("useCard", { itemId: "s" });
    expect(useItem).not.toHaveBeenCalled();
  });

  it("switches the buttons on again for somebody who becomes its owner while it is open", async () => {
    sheet.element = { ...sheet.element, querySelector: () => null, querySelectorAll: () => [] };
    const drawAs = async (isOwner, enableEdit) => {
      Object.assign(actor, { isOwner });
      Object.assign(actor.system, { enableEdit });
      await sheet._onRender({}, {});
      return sheet.areControlsOff;
    };
    expect(await drawAs(false, false)).toBe(true);
    expect(await drawAs(true, false)).toBe(false);
    expect(await drawAs(false, false)).toBe(true);
    expect(await drawAs(true, true)).toBe(false);
  });

  it("gives the GM the numbers, and the fields after the pencil", () => {
    user.isGM = true;
    expect([sheet.isEditable, sheet.isEditing]).toEqual([true, false]);
    click("toggleEditing");
    expect(sheet.isEditing).toBe(true);
  });
});

describe("an open sheet", () => {
  beforeEach(() => {
    actor.system.enableEdit = true;
  });

  it("counts every one of several quick clicks", async () => {
    for (let i = 0; i < 3; i++) click("stepPool", { pool: "strike", by: "1" });
    await settled();
    expect(actor.system.strikeDice).toBe(6);
  });

  it("does nothing for a button at its limit, which stays there for the keyboard", async () => {
    const target = { dataset: { pool: "strike", by: "1" }, getAttribute: () => "true" };
    actions.stepPool.call(sheet, {}, target);
    await settled();
    expect(actor.update).not.toHaveBeenCalled();
  });

  it("goes on after a change that failed", async () => {
    actor.update.mockRejectedValueOnce(new Error("no"));
    click("stepPool", { pool: "strike", by: "1" });
    click("stepPool", { pool: "strike", by: "1" });
    await settled();
    expect(onError).toHaveBeenCalledOnce();
    expect(actor.system.strikeDice).toBe(4);
  });

  it("stops at the maximum of the focus and of the wounds, and at 0", async () => {
    for (let i = 0; i < 4; i++) {
      click("stepPool", { pool: "focus", by: "1" });
      click("stepPool", { pool: "charge", by: "-1" });
      click("stepWound", { by: "1" });
    }
    await settled();
    const { actionDice, chargeDice, health } = actor.system;
    expect([actionDice, chargeDice, health.value]).toEqual([2, 0, 3]);
  });

  it("puts what is dropped behind the others and shows its list", async () => {
    const toObject = () => ({ name: "Kick", type: "strike", system: { basic: true }, sort: 0 });
    await sheet._onDropItem({}, { id: "x", toObject });
    expect(create.mock.calls[0][0]).toMatchObject({ name: "Kick", sort: 100009 });
    expect(sheet.changeTab).toHaveBeenCalledWith("basic", "primary");
  });

  it("sorts only within a list", () => {
    const over = (itemId) => ({ target: { closest: () => ({ dataset: { itemId } }) } });
    expect(sheet._onSortItem(over("t"), actor.items.get("s"))).toBeUndefined();
    expect(sheet._onSortItem(over("s"), actor.items.get("s"))).toBe("sorted");
  });
});

describe("what is drawn again", () => {
  const all = Object.keys(CharacterSheet.PARTS);
  async function drawn(isFirstRender = false) {
    const options = { isFirstRender, parts: [...all] };
    await sheet._preRender(await sheet._prepareContext(options), options);
    return options.parts;
  }

  it("is everything at first, then nothing", async () => {
    expect(await drawn(true)).toEqual(all);
    expect(await drawn()).toEqual([]);
    expect(await drawn(true)).toEqual(all);
  });

  it("is one counter for one pool", async () => {
    await drawn(true);
    actor.system.threatDice = 5;
    expect(await drawn()).toEqual(["threat"]);
    actor.system.reroll = 1;
    expect(await drawn()).toEqual(["rerolls"]);
  });

  it("is nothing for what the sheet does not show", async () => {
    await drawn(true);
    Object.assign(actor.system, { exp: 7, concept: "x" });
    actor.prototypeToken = { disposition: -1 };
    expect(await drawn()).toEqual([]);
  });
});
