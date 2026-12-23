import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sayIn } from "./language.mjs";
import { makeItem } from "./item-models.mjs";

// The windows of items without a page: who may change what, what is stored, and what is there for whom. Foundry's classes
// are replaced by the little they do for that.

class FakeSheet {
  tabGroups = {};
  rendered = true;
  id = "sheet";
  render = vi.fn(async () => this);
  changeTab = vi.fn();
  constructor({ document }) {
    this.document = document;
  }
  get isEditable() {
    return this.document.isOwner && !this.document.pack;
  }
  _configureRenderParts() {
    return { ...this.constructor.PARTS };
  }
  async _prepareContext() {
    return {};
  }
  async _preRender() {}
  async _onFirstRender() {}
  _onClose() {}
  async close() {
    this.rendered = false;
    this._onClose({});
    return this;
  }
}

const openWindow = vi.fn();
vi.mock("../../src/apps/windows.mjs", () => ({ openWindow }));
const confirm = vi.fn();
const warn = vi.fn();
vi.stubGlobal("CONST", { DOCUMENT_OWNERSHIP_LEVELS: { OBSERVER: 2 } });
vi.stubGlobal("ui", { notifications: { warn } });
vi.stubGlobal("foundry", {
  applications: {
    api: { DialogV2: { confirm }, HandlebarsApplicationMixin: (Base) => class extends Base {} },
    sheets: { ItemSheetV2: FakeSheet },
  },
  utils: { escapeHTML: (text) => text },
});
const cardCost = await import("../../src/apps/card-cost.mjs");
const { CardSheet, TraitSheet } = await import("../../src/apps/item-sheet.mjs");
const { actions, form } = Object.getPrototypeOf(CardSheet).DEFAULT_OPTIONS;

let actor;
let item;
let sheet;
let user;

const makeSheet = (type = "strike", { parent = actor, system, ...more } = {}) => {
  item = makeItem(type, { system, ...{ id: "i", parent, actor: parent, isOwner: true, pack: null, ...more } });
  item.update = vi.fn(async (changes) => {
    for (const [path, value] of Object.entries(changes)) {
      const keys = path.split(".");
      const last = keys.pop();
      keys.reduce((node, key) => node[key], item._source)[last] = value;
    }
  });
  sheet = new (type === "skill" || type === "resistance" ? TraitSheet : CardSheet)({ document: item });
  const listeners = {};
  sheet.element = {
    listeners,
    addEventListener: (name, listener) => (listeners[name] = listener),
    ownerDocument: { defaultView: { requestAnimationFrame: (draw) => draw() } },
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  return sheet._onFirstRender({}, {});
};

const boxOf = (dataset) => ({ dataset, querySelector: () => null, querySelectorAll: () => [] });
/** Somebody writes into a field and leaves it. */
const type = (path, value) => {
  const box = boxOf({ field: path });
  const target = { value, closest: (selector) => (selector === "[data-field]" ? box : null) };
  sheet.element.listeners.input({ target });
  sheet.element.listeners.change({ target });
};
const click = (action, dataset = {}) =>
  actions[action].call(sheet, {}, { dataset, closest: () => boxOf({ field: dataset.field }) });
const submit = (options) => form.handler.call(sheet, {}, {}, {}, options);
const described = async () => (await sheet._prepareContext({})).described;

beforeEach(async () => {
  user = { isGM: false };
  vi.stubGlobal("game", { user, i18n: { localize: sayIn("en") } });
  actor = { type: "character", system: { enableEdit: true }, apps: {} };
  openWindow.mockReset().mockResolvedValue(cardCost);
  confirm.mockReset().mockResolvedValue(false);
  warn.mockClear();
  await makeSheet();
});
afterAll(() => vi.unstubAllGlobals());

describe("the padlock of the actor (E1)", () => {
  // Foundry's macro of a card and the console open it with `sheet.render(true)`: the same window with the same answers.
  it("offers an owner nothing to change while it is closed", async () => {
    actor.system.enableEdit = false;
    expect(sheet.isEditable).toBe(false);
    const { fields, head, foot, preview } = await described();
    expect([fields.canEdit, head.canEdit, foot.canEdit, preview.canEdit]).toEqual([false, false, false, false]);
    expect(fields).not.toHaveProperty("rows");
    expect(foot.info).toBeTruthy();
  });

  it("accepts nothing from an owner while it is closed, however it comes", async () => {
    type("system.cost", "4");
    actor.system.enableEdit = false;
    await submit();
    // A drop in a list asks the open window to store the new place.
    await submit({ updateData: { sort: 3 } });
    type("system.cost", "5");
    click("turnFace", { face: "1" });
    click("useCost", { cost: "3" });
    click("addLine");
    click("editIcon");
    expect(item.update).not.toHaveBeenCalled();
  });

  it("draws the window again when it is opened or closed, and no longer once the window is gone", async () => {
    expect(actor.apps).toEqual({ sheet });
    await sheet.close();
    expect(actor.apps).toEqual({});
  });

  it("keeps what was typed when it is closed meanwhile, and says so", async () => {
    type("system.cost", "4");
    actor.system.enableEdit = false;
    expect((await described()).foot.info).toBe(sayIn("en")("ANIMAPRIME.Item.LockedMeanwhile"));
    actor.system.enableEdit = true;
    await submit();
    expect(item.update).toHaveBeenCalledWith({ "system.cost": 4 });
  });

  it("does not hold for the GM", async () => {
    actor.system.enableEdit = false;
    user.isGM = true;
    expect(sheet.isEditable).toBe(true);
    type("system.cost", "4");
    await submit();
    expect(item.update).toHaveBeenCalledOnce();
  });

  it("holds for traits too", async () => {
    await makeSheet("skill");
    expect(sheet.isEditable).toBe(true);
    actor.system.enableEdit = false;
    expect(sheet.isEditable).toBe(false);
    expect((await described()).fields.facts).toHaveLength(1);
  });

  it("is not there for an item in the sidebar and for a goal: those go by Foundry", async () => {
    for (const parent of [null, { type: "goal", system: {}, apps: {} }]) {
      await makeSheet("strike", { parent });
      expect(sheet.isEditable).toBe(true);
      await makeSheet("strike", { parent, isOwner: false });
      expect(sheet.isEditable).toBe(false);
      await makeSheet("strike", { parent, pack: "a.pack" });
      expect(sheet.isEditable).toBe(false);
    }
  });
});

describe("what a player gets", () => {
  it("is nothing with less than observer, as the window says every number", () => {
    expect(Object.getPrototypeOf(CardSheet).DEFAULT_OPTIONS.viewPermission).toBe(2);
  });

  it("has nothing of the cost, its corrections or the GM's marks", async () => {
    const costing = { ticked: ["notSelf"], added: [], corrected: [], moment: "often", targets: null };
    for (const enableEdit of [true, false]) {
      actor.system.enableEdit = enableEdit;
      const system = { basicManeuver: true, raisesFallen: true, costing, scriptBeforeResolve: "OLDSCRIPT" };
      await makeSheet("maneuver", { system });
      const parts = await described();
      expect(Object.keys(parts).sort()).toEqual(["fields", "foot", "head", "layout", "preview"]);
      expect(JSON.stringify(parts)).not.toMatch(
        /costing|ticked|notSelf|basicManeuver|raisesFallen|recommend|OLDSCRIPT/i,
      );
      expect(parts.fields.marks).toEqual([]);
      expect(Object.keys(sheet._configureRenderParts({})).sort()).toEqual(Object.keys(parts).sort());
    }
    expect(openWindow).not.toHaveBeenCalled();
  });

  it("is more for the GM, who loads the calculation", async () => {
    user.isGM = true;
    await makeSheet("maneuver", { system: { basicManeuver: true } });
    await vi.waitFor(() => expect(sheet.render).toHaveBeenCalled());
    expect(openWindow).toHaveBeenCalledWith("card-cost", "office");
    const parts = await described();
    expect(parts.cost.lines).toBeInstanceOf(Array);
    expect(parts.fields.marks).toEqual([sayIn("en")("ANIMAPRIME.Item.IsBasicManeuver")]);
    expect(Object.keys(sheet._configureRenderParts({}))).toEqual(Object.keys(CardSheet.PARTS));
  });

  it("says so when the calculation cannot be loaded", async () => {
    user.isGM = true;
    openWindow.mockResolvedValue(null);
    await makeSheet();
    await vi.waitFor(() => expect(sheet.render).toHaveBeenCalled());
    expect((await described()).cost).toEqual({ isMissing: true, hasFailed: true });
  });

  it("has no calculation at all for a trait", async () => {
    user.isGM = true;
    await makeSheet("resistance");
    expect(openWindow).not.toHaveBeenCalled();
    expect(Object.keys(await described()).sort()).toEqual(["fields", "foot", "head", "layout"]);
  });
});

describe("storing", () => {
  it("stores what was changed and nothing else, then closes", async () => {
    type("system.cost", "4");
    type("system.damage", "fire");
    type("system.damage", "physical");
    item._source.system.roll = "3d";
    await submit();
    expect(item.update.mock.calls).toEqual([[{ "system.cost": 4 }]]);
    expect(item._source.system.roll).toBe("3d");
    expect(sheet.rendered).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("stores nothing while something is wrong, and goes there", async () => {
    type("system.cost", "4");
    type("system.roll", "two");
    await submit();
    expect(item.update).not.toHaveBeenCalled();
    expect(sheet.rendered).toBe(true);
    // A player has no tabs.
    expect(sheet.changeTab).not.toHaveBeenCalled();
    user.isGM = true;
    await submit();
    expect(sheet.changeTab).toHaveBeenCalledWith("card", "primary");
  });

  it("stays open with everything typed when the change was refused", async () => {
    item.update.mockResolvedValueOnce(undefined);
    type("system.cost", "4");
    await submit();
    expect(warn).toHaveBeenCalledOnce();
    expect(sheet.rendered).toBe(true);
    item.update.mockRejectedValueOnce(new Error("no"));
    await expect(submit()).rejects.toThrow("no");
    await submit();
    expect(item._source.system.cost).toBe(4);
  });

  it("stores once however often it is asked", async () => {
    type("system.cost", "4");
    await Promise.all([submit(), submit()]);
    expect(item.update).toHaveBeenCalledOnce();
  });

  it("keeps what is typed when the item is only sorted", async () => {
    type("system.cost", "4");
    await submit({ updateData: { sort: 7 } });
    expect(item.update.mock.calls).toEqual([[{ sort: 7 }]]);
    expect(sheet.rendered).toBe(true);
    await submit();
    expect(item._source.system.cost).toBe(4);
  });

  it("turns the faces of a maneuver", async () => {
    await makeSheet("maneuver");
    click("turnFace", { face: "1" });
    click("turnFace", { face: "6" });
    await submit();
    expect(item.update).toHaveBeenCalledWith({ "system.gain.r1": 1, "system.gain.r6": 0 });
  });
});

describe("closing", () => {
  it("asks before something typed is lost", async () => {
    type("system.cost", "4");
    await sheet.close();
    expect(sheet.rendered).toBe(true);
    confirm.mockResolvedValue(true);
    await sheet.close();
    expect(sheet.rendered).toBe(false);
    expect((await described()).foot.info).toBe("");
  });

  it("does not ask when nothing was typed, after Cancel, or when the item is gone", async () => {
    await sheet.close();
    for (const end of [() => click("cancel"), () => sheet.close({ renderContext: "deleteItem" })]) {
      await makeSheet();
      type("system.cost", "4");
      await end();
      expect(sheet.rendered).toBe(false);
    }
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe("the cost", () => {
  beforeEach(async () => {
    user.isGM = true;
    await makeSheet("strike", { system: { roll: "3d" } });
    await vi.waitFor(() => expect(sheet.render).toHaveBeenCalled());
  });

  const say = (name, value) => {
    const target = { name, value, type: "text", closest: (selector) => (selector === "[data-costing]" ? {} : null) };
    sheet.element.listeners.input({ target });
    sheet.element.listeners.change({ target });
  };

  it("follows what is typed, and is taken over with a click", async () => {
    const before = (await described()).cost.cost;
    type("system.roll", "6d");
    const { cost } = (await described()).cost;
    expect(Number(cost)).toBeGreaterThan(Number(before));
    click("useCost", { cost });
    await submit();
    expect(item._source.system.cost).toBe(Number(cost));
  });

  it("does not take a number that makes no sense, and does not store the card with it", async () => {
    say("targets", "none");
    expect((await described()).foot.info).toBeTruthy();
    await submit();
    expect(item.update).not.toHaveBeenCalled();
    expect(sheet.changeTab).toHaveBeenCalledWith("cost", "primary");
  });

  it("keeps what the GM says about it with the card", async () => {
    const { isNotKept } = (await described()).cost;
    expect(isNotKept).toBe(false);
    say("ticked|notSelf", "on");
    click("addLine");
    say("added|0|amount", "1,5");
    say("added|0|note", " a word of mine ");
    expect((await described()).foot.info).toBeTruthy();
    await submit();
    const [added] = item._source.system.costing.added;
    expect(item._source.system.costing).toMatchObject({ ticked: ["notSelf"], corrected: [], targets: null });
    expect(added).toMatchObject({ amount: 1.5, note: " a word of mine " });
    expect(sheet.rendered).toBe(false);
  });

  it("is that of an adversity of its category", async () => {
    const parent = { type: "adversity", system: { category: "majorBoss" }, apps: {} };
    const costing = { added: [{ effect: "threat", amount: 8 }] };
    await makeSheet("strike", { parent, system: { costing } });
    await vi.waitFor(() => expect(sheet.render).toHaveBeenCalled());
    const ofBoss = Number((await described()).cost.cost);
    parent.system.category = "common";
    expect(Number((await described()).cost.cost)).toBe(ofBoss + 3);
  });
});
