import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { debounce } from "./debounce.mjs";
import { ScriptDraft } from "../../src/apps/script-draft.mjs";
import { TRIGGER_IDS } from "../../src/rules/triggers.mjs";
import { validateScript } from "../../src/scripting/validate.mjs";
import { sayIn } from "./language.mjs";
import { makeItem } from "./item-models.mjs";

// The windows of items without a page: who may change what, what is stored, and what is there for whom. Foundry's classes
// are replaced by the little they do for that.

class FakeSheet {
  tabGroups = {};
  window = {};
  rendered = true;
  id = "sheet";
  render = vi.fn(async () => this);
  position = { width: 860, height: 720 };
  setPosition = vi.fn();
  changeTab(tab, group) {
    this.tabGroups[group] = tab;
  }
  constructor(options) {
    this.options = options;
    this.document = options.document;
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
  async _onRender() {
    if (!this.isEditable) this._toggleDisabled(true);
  }
  _toggleDisabled(disabled) {
    for (const control of this.controls ?? []) control.disabled = disabled;
  }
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
  utils: { debounce, escapeHTML: (text) => text },
});
const cardCost = await import("../../src/apps/card-cost.mjs");
const cardText = await import("../../src/apps/card-text.mjs");
/** The files that the window loads when it needs them. */
const windowOf = async (name) => (name === "card-text" ? cardText : cardCost);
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
  vi.spyOn(sheet, "changeTab");
  const listeners = {};
  sheet.element = {
    listeners,
    addEventListener: (name, listener) => (listeners[name] = listener),
    classList: { toggle: () => {} },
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
  openWindow.mockReset().mockImplementation(windowOf);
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
    expect(item.update).toHaveBeenCalledWith({ "system.cost": 4, "system.ownCost": true });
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
    expect(item.update.mock.calls).toEqual([[{ "system.cost": 4, "system.ownCost": true }]]);
    expect(item._source.system.roll).toBe("3d");
    expect(sheet.rendered).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("takes the level of a trait and stores its dice", async () => {
    const stored = async (typed, kind = "skill") => {
      await makeSheet(kind, { system: { rating: 3 } });
      type("system.rating", typed);
      await submit();
      return item.update.mock.calls[0]?.[0]["system.rating"];
    };
    expect(await stored("2")).toBe(4);
    expect(await stored("+3")).toBe(5);
    // Already so, and below the least level.
    for (const typed of ["1", "+1", "0", "-1", "", "x"]) expect(await stored(typed)).toBeUndefined();
    expect(await stored("2", "resistance")).toBe(2);
    expect(await stored("-1", "resistance")).toBeUndefined();
  });

  it("shows the level of a trait in its field", async () => {
    await makeSheet("skill", { system: { rating: 3 } });
    const input = { value: "" };
    const box = {
      dataset: { field: "system.rating" },
      querySelector: (selector) => (selector.startsWith(".") ? { firstElementChild: {}, textContent: "" } : input),
      querySelectorAll: () => [input],
    };
    sheet.element.querySelectorAll = (selector) => (selector === "[data-field]" ? [box] : []);
    await sheet._onRender({}, {});
    expect(input.value).toBe("1");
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

  /** Does something while the server is at work on the next Save. */
  const meanwhile = (act, isRefused = false) => {
    const store = item.update.getMockImplementation();
    item.update.mockImplementationOnce(async (changes) => {
      act();
      if (!isRefused) await store(changes);
    });
  };

  it("does not speak of a refusal when more was typed while it was being stored, and stays open", async () => {
    type("system.cost", "4");
    meanwhile(() => type("name", "New"));
    await submit();
    expect([item._source.system.cost, warn.mock.calls, sheet.rendered]).toEqual([4, [], true]);
    expect((await described()).foot.info).toBe(sayIn("en")("ANIMAPRIME.Item.NotSaved"));
    // The same field again, now with something that makes no sense.
    meanwhile(() => type("system.cost", "x"));
    await submit();
    expect([item._source.name, warn.mock.calls, sheet.rendered]).toEqual(["New", [], true]);
    // It does not ask whether to forget it either.
    expect(confirm).not.toHaveBeenCalled();
    type("system.cost", "5");
    await submit();
    expect([item._source.system.cost, sheet.rendered]).toEqual([5, false]);
  });

  it("does speak of it when more was typed, but what was sent is not stored", async () => {
    type("system.cost", "4");
    meanwhile(() => type("name", "New"), true);
    await submit();
    expect([warn.mock.calls.length, sheet.rendered]).toEqual([1, true]);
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
    // Foundry would put a tick before "Discard" and a cross before "Keep editing".
    const [{ yes, no }] = confirm.mock.calls[0];
    expect([yes.icon, no.icon]).toEqual(["fa-solid fa-trash", "fa-solid fa-pencil"]);
    confirm.mockResolvedValue(true);
    await sheet.close();
    expect(sheet.rendered).toBe(false);
    expect((await described()).foot.info).toBe("");
  });

  it("says nothing to Foundry's Escape when it stays: that would open the main menu", async () => {
    type("system.cost", "4");
    const answered = vi.fn();
    sheet.close({ closeKey: true }).then(answered);
    // Once more, over the question.
    sheet.close({ closeKey: true }).then(answered);
    await new Promise((resolve) => setTimeout(resolve));
    expect([confirm.mock.calls.length, answered.mock.calls, sheet.rendered]).toEqual([1, [], true]);
    // The button of the window is told, and Escape when it does close.
    expect(await sheet.close()).toBe(sheet);
    confirm.mockResolvedValue(true);
    await sheet.close({ closeKey: true });
    expect(sheet.rendered).toBe(false);
  });

  it("asks in the browser window it stands in", async () => {
    type("system.cost", "4");
    await sheet.close();
    expect(confirm.mock.lastCall[0]).not.toHaveProperty("renderOptions");
    sheet.window.windowId = "popped";
    await sheet.close();
    expect(confirm.mock.lastCall[0].renderOptions).toEqual({ window: { windowId: "popped" } });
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

  it("is what a card costs by itself, until the GM types another one, and again after a click", async () => {
    await makeSheet("strike", { system: { ownCost: false, roll: "9d", cost: 1 } });
    await vi.waitFor(() => expect(sheet.render).toHaveBeenCalled());
    const seen = async () => {
      const { preview, cost, foot } = await described();
      const cell = preview.card.cells.find(({ label }) => label === "Cost");
      return { shown: Number(cell.text ?? cell.value), found: Number(cost.cost), info: foot.info };
    };
    const { found } = await seen();
    expect(found).toBeGreaterThan(1);
    // Nobody has typed anything, but the stored cost is an old one.
    expect(await seen()).toMatchObject({ shown: found, info: sayIn("en")("ANIMAPRIME.Item.News") });
    type("system.cost", "7");
    expect(await seen()).toMatchObject({ shown: 7 });
    await submit();
    expect(item.update.mock.lastCall).toEqual([{ "system.cost": 7, "system.ownCost": true }]);
    type("system.roll", "10d");
    expect(await seen()).toMatchObject({ shown: 7 });
    click("useCost", { cost: "0" });
    const last = await seen();
    expect(last.shown).toBe(last.found);
    await submit();
    expect(item._source.system).toMatchObject({ cost: last.found, ownCost: false });
  });

  it("leaves the cost of an older card alone, unless it is the recommended one", async () => {
    await makeSheet("strike", { system: { roll: "9d", cost: 0 } });
    await vi.waitFor(() => expect(sheet.render).toHaveBeenCalled());
    const cost = Number((await described()).cost.cost);
    await submit();
    expect(item.update).not.toHaveBeenCalled();
    await makeSheet("strike", { system: { roll: "9d", cost } });
    await vi.waitFor(() => expect(sheet.render).toHaveBeenCalled());
    type("system.roll", "12d");
    await submit();
    expect(item._source.system.cost).toBeGreaterThan(cost);
  });

  it("stays what it is while the automation has a problem", async () => {
    const script = { version: 1, requirements: [], before: [], after: [{ type: "nothing we know" }] };
    await makeSheet("strike", { system: { roll: "9d", cost: 5, ownCost: false, script } });
    await vi.waitFor(() => expect(sheet.render).toHaveBeenCalled());
    await submit();
    expect(item.update.mock.calls.every(([changes]) => !("system.cost" in changes))).toBe(true);
  });

  it("is drawn only after the click by which a field was left, or that click would be lost", async () => {
    const view = Object.assign(new EventTarget(), { setTimeout, requestAnimationFrame: (draw) => draw() });
    sheet.element.ownerDocument.defaultView = view;
    sheet.render.mockClear();
    sheet.element.listeners.pointerdown();
    say("targets", "2");
    await new Promise((resolve) => setTimeout(resolve));
    expect(sheet.render).not.toHaveBeenCalled();
    view.dispatchEvent(new Event("pointerup"));
    await new Promise((resolve) => setTimeout(resolve));
    expect(sheet.render).toHaveBeenCalledOnce();
  });

  it("keeps the keyboard in the window when its button goes away", () => {
    const tab = { focus: vi.fn() };
    sheet.element.querySelector = (selector) => (selector === '.tabs [data-tab="script"]' ? tab : null);
    sheet.tabGroups.primary = "script";
    click("useCost", { cost: "3" });
    expect(tab.focus).toHaveBeenCalledOnce();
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

  it("is that of an NPC of its category", async () => {
    const system = { category: "majorBoss" };
    const parent = { type: "npc", system, _source: { system }, apps: {} };
    const costing = { added: [{ effect: "threat", amount: 8 }] };
    await makeSheet("strike", { parent, system: { costing } });
    await vi.waitFor(() => expect(sheet.render).toHaveBeenCalled());
    const ofBoss = Number((await described()).cost.cost);
    parent.system.category = "common";
    expect(Number((await described()).cost.cost)).toBe(ofBoss + 3);
  });
});

describe("the script", () => {
  const SCRIPT = "system.script";
  const script = (...after) => ({ version: 1, requirements: [], before: [], after });
  const [stop, note] = [{ type: "stop" }, { type: "note", text: "x" }];
  /** The editor without a page: the same promises, kept by the same draft. */
  class FakeEditor extends ScriptDraft {
    mount = vi.fn();
    receiveGuest = vi.fn();
    constructor(options) {
      super(options.script);
      Object.assign(this, { options, canEdit: options.canEdit });
    }
    get hasConflict() {
      return this.conflict !== null;
    }
    get problems() {
      return validateScript(this.script, this.card ?? this.options.card);
    }
    put(next) {
      this.change(next);
      this.options.onChange();
    }
    /** As if somebody were still in a field. */
    typing = null;
    finishTyping() {
      if (this.typing) this.put(this.typing);
      this.typing = null;
    }
    async receive(stored) {
      if (super.receive(stored) !== "same") this.options.onChange();
    }
  }
  let editor;
  const load = vi.fn(async (name) => {
    if (name !== "script-editor") return windowOf(name);
    return {
      ScriptEditor: function make(options) {
        return (editor = new FakeEditor(options));
      },
    };
  });
  const loads = () => load.mock.calls.filter(([name]) => name === "script-editor").length;
  /** Foundry draws after every update of the document. */
  const drawn = () => sheet._onRender({}, {});
  const open = async (more, kind = "strike") => {
    await makeSheet(kind, more);
    sheet.changeTab("script", "primary");
    await vi.waitFor(() => expect(editor).toBeTruthy());
    await drawn();
  };
  /** Somebody else stores another one. */
  const elsewhere = (next) => {
    item._source.system.script = next;
    return drawn();
  };

  beforeEach(() => {
    user.isGM = true;
    editor = undefined;
    load.mockClear();
    openWindow.mockImplementation(load);
  });

  it("loads its editor when its tab is opened, once, and has room for it from the start", async () => {
    await makeSheet();
    await drawn();
    expect(loads()).toBe(0);
    await open();
    sheet.changeTab("card", "primary");
    sheet.changeTab("script", "primary");
    await drawn();
    expect(loads()).toBe(1);
    expect(sheet.options.position).toEqual({ width: 1120, height: 800 });
    expect(sheet.setPosition).not.toHaveBeenCalled();
    user.isGM = false;
    await makeSheet();
    expect(sheet.options.position).toBeUndefined();
  });

  it("has one editor, however often the tab is opened while it loads", async () => {
    await makeSheet();
    for (const tab of ["script", "card", "script"]) sheet.changeTab(tab, "primary");
    await new Promise((resolve) => setTimeout(resolve));
    expect(loads()).toBe(2);
  });

  it("says when the editor cannot be loaded, and tries again", async () => {
    await makeSheet();
    openWindow.mockResolvedValueOnce(null);
    sheet.changeTab("script", "primary");
    await vi.waitFor(async () => expect((await described()).script.hasFailed).toBe(true));
    await actions.loadScript.call(sheet);
    expect((await described()).script.hasFailed).toBe(false);
    expect(editor).toBeTruthy();
  });

  it("is stored with the rest by one Save, whole", async () => {
    await open();
    editor.put(script(stop));
    expect((await described()).foot.info).toBe(sayIn("en")("ANIMAPRIME.Item.NotSaved"));
    type("system.cost", "4");
    await submit();
    expect(item.update.mock.calls).toEqual([[{ "system.cost": 4, "system.ownCost": true, [SCRIPT]: script(stop) }]]);
    expect(item.update.mock.calls[0][0][SCRIPT]).not.toBe(editor.script);
    expect([sheet.rendered, warn.mock.calls]).toEqual([false, []]);
  });

  it("is stored even if the server puts its words into another order", async () => {
    await open();
    editor.put(script(note));
    item.update.mockImplementationOnce(async (changes) => {
      const { version, ...slots } = changes[SCRIPT];
      item._source.system.script = { ...slots, version };
    });
    await submit();
    expect([warn.mock.calls, sheet.rendered]).toEqual([[], false]);
  });

  it("is not stored when it was not changed, or was changed back", async () => {
    await open();
    editor.put(script(stop));
    editor.undo();
    editor.options.onChange();
    await submit();
    expect(item.update).not.toHaveBeenCalled();
    expect(sheet.rendered).toBe(false);
  });

  it("counts for the cost while it is typed", async () => {
    await open();
    const { points } = (await described()).cost;
    editor.put(
      script({ type: "changePool", who: "self", change: "add", pool: "strike", amount: { type: "number", number: 4 } }),
    );
    expect((await described()).cost.points).not.toBe(points);
  });

  it("has its cost followed while turns are taken and actions given in it", async () => {
    const costOf = async (...blocks) => {
      editor.put(script(...blocks));
      const { cost } = await described();
      return { cost: Number(cost.cost), lines: cost.lines.map(({ text }) => text) };
    };
    await open(undefined, "power");
    await vi.waitFor(async () => expect((await described()).cost.isMissing).toBeUndefined());
    const block = (change, amount = 1) => ({
      ...{ type: "changeTurns", who: "self", change },
      amount: { type: "number", number: amount },
    });
    expect(await costOf(stop)).toEqual({ cost: 0, lines: [] });
    const more = await costOf(block("more"));
    expect([more.cost, more.lines[0]]).toEqual([3, "the user's turns: 1 more action in the turn in progress"]);
    expect((await costOf(block("more", 2))).cost).toBeGreaterThan(more.cost);
    expect((await costOf({ ...block("lost"), who: "target" })).cost).toBeGreaterThan(more.cost);
  });

  it("is asked about before it is lost, and gone after Cancel", async () => {
    await open();
    editor.put(script(stop));
    await sheet.close();
    expect([confirm.mock.calls.length, sheet.rendered]).toEqual([1, true]);
    await click("cancel");
    expect([confirm.mock.calls.length, sheet.rendered, item.update.mock.calls.length]).toEqual([1, false, 0]);
  });

  it("may be stored with a problem, and says what that means", async () => {
    await open();
    editor.put(script({ type: "note" }));
    await submit();
    expect(item._source.system.script.after).toHaveLength(1);
    expect(warn).toHaveBeenCalledExactlyOnceWith(sayIn("en")("ANIMAPRIME.Item.Script.Faulty", { name: "Card" }));
    expect(sheet.rendered).toBe(false);
  });

  it("is not overwritten when it was changed elsewhere; the rest of the card is stored", async () => {
    await open();
    editor.put(script(stop));
    type("system.cost", "4");
    await elsewhere(script(note));
    expect((await described()).foot.info).toBe(sayIn("en")("ANIMAPRIME.Item.Script.Conflict"));
    sheet.changeTab("card", "primary");
    await submit();
    expect(item.update.mock.calls).toEqual([[{ "system.cost": 4, "system.ownCost": true }]]);
    expect(item._source.system.script).toEqual(script(note));
    expect([sheet.rendered, sheet.tabGroups.primary, warn.mock.calls]).toEqual([true, "script", []]);

    editor.keepMine();
    editor.options.onChange();
    await submit();
    expect(item._source.system.script).toEqual(script(stop));
    expect(sheet.rendered).toBe(false);
  });

  it("is not overwritten either when the change arrives only as Save is pressed", async () => {
    await open();
    editor.put(script(stop));
    item._source.system.script = script(note);
    await submit();
    expect(item.update).not.toHaveBeenCalled();
    expect([sheet.rendered, editor.hasConflict]).toEqual([true, true]);
  });

  it("takes over a change made elsewhere when nothing was changed here", async () => {
    await open();
    await elsewhere(script(note));
    expect(editor.script).toEqual(script(note));
    await submit();
    expect(item.update).not.toHaveBeenCalled();
    expect(sheet.rendered).toBe(false);
  });

  it("keeps what is typed in it while it is being stored, whether the field was left or not", async () => {
    for (const isLeft of [true, false]) {
      await open();
      editor.put(script(stop));
      const store = item.update.getMockImplementation();
      item.update.mockImplementationOnce(async (changes) => {
        if (isLeft) editor.put(script(stop, note));
        else editor.typing = script(stop, note);
        await store(changes);
      });
      await submit();
      expect(item._source.system.script).toEqual(script(stop));
      expect([warn.mock.calls, sheet.rendered, editor.hasConflict]).toEqual([[], true, false]);
      await submit();
      expect([item._source.system.script, sheet.rendered]).toEqual([script(stop, note), false]);
      editor = undefined;
    }
  });

  it("stays changed when it was refused", async () => {
    await open();
    editor.put(script(stop));
    item.update.mockResolvedValueOnce(undefined);
    await submit();
    expect([warn.mock.calls.length, sheet.rendered, editor.isChanged]).toEqual([1, true, true]);
    await submit();
    expect(item._source.system.script).toEqual(script(stop));
  });

  it("can be read by who may not change it, with the controls the editor leaves on", async () => {
    await open({ pack: "a.pack" });
    expect(editor.canEdit).toBe(false);
    item.pack = null;
    await drawn();
    expect(editor.canEdit).toBe(true);
    item.pack = "a.pack";
    const [search, field, other] = [{ disabled: false }, { disabled: true }, { disabled: false }];
    sheet.controls = [search, field, other];
    const { querySelectorAll } = sheet.element;
    sheet.element.querySelectorAll = (selector) =>
      selector.startsWith(".item-sheet__editor") ? [search, field] : querySelectorAll(selector);
    await drawn();
    expect([search, field, other].map(({ disabled }) => disabled)).toEqual([false, true, true]);
  });

  it("has the recommended cost in its column, also when that was drawn again", async () => {
    await open();
    for (const total of [{ id: "first" }, { id: "second" }]) {
      sheet.element.querySelector = (selector) => (selector === '[data-application-part="total"]' ? total : null);
      await drawn();
      expect(editor.receiveGuest).toHaveBeenLastCalledWith(total);
    }
  });

  it("starts anew when the window is opened again", async () => {
    await open();
    editor.put(script(stop));
    const first = editor;
    await click("cancel");
    sheet.rendered = true;
    sheet.changeTab("script", "primary");
    await vi.waitFor(() => expect(editor).not.toBe(first));
    expect(editor.isChanged).toBe(false);
  });

  const pay = { type: "changePool", who: "cause", change: "add", pool: "threat" };
  const blame = script({ ...pay, amount: { type: "number", number: 1 } });

  it("stands with what sets the card off, for the types that can fire by themselves", async () => {
    for (const kind of ["power", "reaction", "extra"]) {
      await makeSheet(kind);
      const [{ fields }] = (await described()).script.rows;
      expect(fields[0].options.map(({ value }) => value)).toEqual(["", ...TRIGGER_IDS]);
      expect(fields[0].is).toEqual({ choice: true });
    }
    for (const kind of ["strike", "maneuver", "boost", "achievement"]) {
      await makeSheet(kind);
      expect((await described()).script).not.toHaveProperty("rows");
    }
  });

  it("knows at once what sets the card off, and is stored with it", async () => {
    await open({}, "reaction");
    expect(editor.card).toMatchObject({ actionType: "reaction", fires: "" });
    type("system.fires", "struck");
    await drawn();
    expect(editor.card).toMatchObject({ actionType: "reaction", fires: "struck" });
    editor.put(blame);
    await submit();
    expect(item.update.mock.calls).toMatchObject([[{ "system.fires": "struck", [SCRIPT]: blame }]]);
    expect([sheet.rendered, warn.mock.calls]).toEqual([false, []]);
  });

  it("is told to have a problem when only what sets the card off was changed", async () => {
    await open({ system: { fires: "struck", script: blame } }, "reaction");
    type("system.fires", "roundEnd");
    await drawn();
    await submit();
    expect(item.update.mock.calls).toMatchObject([[{ "system.fires": "roundEnd" }]]);
    expect(warn).toHaveBeenCalledExactlyOnceWith(sayIn("en")("ANIMAPRIME.Item.Script.Faulty", { name: "Card" }));
  });

  it("knows at once what else the text of the card goes by", async () => {
    await open({ system: { targets: 1, cost: 2 } }, "power");
    const card = { actionType: "power", fires: "", hasEffect: true, targetSide: "any", targets: 1, cost: 2 };
    expect(editor.card).toEqual(card);
    type("system.targetSide", "hostile");
    await drawn();
    expect(editor.card).toEqual({ ...card, targetSide: "hostile" });
    await open({}, "strike");
    expect(editor.card).toMatchObject({ actionType: "strike", hasEffect: false });
    await open({ system: { actionTypes: ["strike"] } }, "boost");
    expect(editor.card).toMatchObject({ actionType: "boost", hasEffect: true, actionTypes: ["strike"] });
  });

  it("says what sets the card off to who may only read", async () => {
    for (const [fires, text] of [
      ["struck", "Fires.struck"],
      ["", "Item.ByHand"],
    ]) {
      await makeSheet("extra", { pack: "a.pack", system: { fires } });
      const view = (await described()).script;
      expect(view).not.toHaveProperty("rows");
      expect(view.facts.map((fact) => fact.text)).toEqual([sayIn("en")(`ANIMAPRIME.${text}`)]);
    }
  });

  it("is nothing a player can load", async () => {
    user.isGM = false;
    await makeSheet();
    await drawn();
    expect(Object.keys(sheet._configureRenderParts({}))).not.toContain("script");
    expect(openWindow).not.toHaveBeenCalled();
  });
});

describe("the text of the automation", () => {
  const en = sayIn("en");
  const add = (who, amount, pool) => ({
    type: "changePool",
    who,
    change: "add",
    amount: { type: "number", number: amount },
    pool,
  });
  const scripted = (after) => ({ version: 1, requirements: [], before: [], after });
  const both = scripted([add("self", 2, "threat"), add("target", 1, "edge"), { type: "note", text: "Loud." }]);
  const TEXTS = { effect: "Add 2 THREAT to self.", also: "Add 1 EDGE die to a friendly target." };
  let boxes;

  /** A box of the card as fields.hbs draws it for a GM: the field, and what stands below it. */
  const boxOf = (path) => {
    const made = () => ({ hidden: true, textContent: "" });
    const names = ["label", "text", "note", "left-out", "lines", "own", "follow", "back"];
    const parts = Object.fromEntries(names.map((name) => [name, made()]));
    const proposal = { hidden: true, querySelector: (selector) => parts[selector.slice("[data-".length, -1)] };
    const input = { value: "", focus: vi.fn() };
    const other = { firstElementChild: {}, textContent: "", hidden: true };
    const find = (selector) => (selector === "[data-proposal]" ? proposal : selector.startsWith(".") ? other : input);
    return { dataset: { field: path }, proposal, parts, input, querySelector: find, querySelectorAll: () => [input] };
  };
  const open = async (kind, system) => {
    await makeSheet(kind, { system });
    const paths = ["system.effect", "system.additionalEffect"].filter((path) => path.slice(7) in item._source.system);
    boxes = Object.fromEntries(paths.map((path) => [path.slice(7), boxOf(path)]));
    sheet.element.querySelectorAll = (selector) => (selector === "[data-field]" ? Object.values(boxes) : []);
    await sheet._onRender({}, {});
    // The file comes, and the window is drawn again.
    await new Promise((done) => setTimeout(done));
    await sheet._onRender({}, {});
  };
  const drawn = () => sheet._onRender({}, {});
  const press = (box, part) => actions.useText.call(sheet, {}, { dataset: { [part]: "" }, closest: () => box });
  /** What of it is to be seen: the parts that hold words, and the buttons. */
  const shown = ({ proposal, parts }) => {
    const isSeen = ([name, { hidden, textContent }]) =>
      name in { own: 1, follow: 1, back: 1 } ? !hidden : textContent !== "";
    return proposal.hidden
      ? null
      : Object.entries(parts)
          .filter(isSeen)
          .map(([name]) => name)
          .filter((name) => name !== "label");
  };
  const word = (key) => en(`ANIMAPRIME.Item.Text.${key}`);
  const FOLLOWS = { "system.ownCost": false, "system.ownText.effect": false, "system.ownText.additionalEffect": false };
  const STORED = { ...FOLLOWS, "system.effect": TEXTS.effect, "system.additionalEffect": TEXTS.also };

  beforeEach(() => {
    user.isGM = true;
  });

  it("stands in the boxes by itself, by the card as it is typed, and is no change that somebody made", async () => {
    await open("power", { script: both, targetSide: "friendly" });
    expect(openWindow).toHaveBeenCalledWith("card-text", "office");
    const { effect, additionalEffect: also } = boxes;
    expect([effect.input.value, also.input.value]).toEqual([TEXTS.effect, TEXTS.also]);
    expect([effect.input.readOnly, also.input.readOnly]).toEqual([true, true]);
    expect([shown(effect), shown(also)]).toEqual([["own"], ["lines", "own"]]);
    expect(effect.parts.label.textContent).toBe(word("Automatic"));
    expect(also.parts.lines.textContent).toBe(
      `Effects, block 3: Show a note on the card. ${en("ANIMAPRIME.CardText.Untold.note")}`,
    );
    expect((await described()).foot.info).toBe(en("ANIMAPRIME.Item.News"));
    expect(confirm).not.toHaveBeenCalled();
    // The card beside the fields and the text follow what is typed.
    type("system.targetSide", "hostile");
    await drawn();
    expect(also.input.value).toBe("Add 1 EDGE die to a hostile target.");
    await submit();
    const hostile = { "system.targetSide": "hostile", "system.additionalEffect": also.input.value };
    expect(item.update.mock.calls).toEqual([[{ ...STORED, ...hostile }]]);
  });

  it("gives way to words of one's own, which begin as the text", async () => {
    await open("power", { script: both, targetSide: "friendly" });
    const { effect } = boxes;
    press(effect, "own");
    await drawn();
    expect([effect.input.value, effect.input.readOnly]).toEqual([TEXTS.effect, false]);
    expect(effect.input.focus).toHaveBeenCalledOnce();
    expect(shown(effect)).toEqual(["note", "follow"]);
    type("system.effect", "Mine.");
    await drawn();
    expect(effect.parts.text.textContent).toBe(TEXTS.effect);
    await submit();
    const own = { "system.effect": "Mine.", "system.ownText.effect": true };
    expect(item.update.mock.calls).toEqual([[{ ...STORED, ...own }]]);
  });

  it("leaves words alone that somebody wrote, until the button, and they can be put back", async () => {
    await open("power", { script: both, targetSide: "friendly", effect: "My own words." });
    const { effect } = boxes;
    expect([effect.input.value, effect.input.readOnly]).toEqual(["My own words.", false]);
    expect(shown(effect)).toEqual(["text", "follow"]);
    press(effect, "follow");
    await drawn();
    expect([effect.input.value, effect.input.readOnly]).toEqual([TEXTS.effect, true]);
    expect(shown(effect)).toEqual(["own", "back"]);
    expect(item.update).not.toHaveBeenCalled();
    press(effect, "back");
    await drawn();
    expect([effect.input.value, effect.input.readOnly]).toEqual(["My own words.", false]);
    press(effect, "follow");
    await submit();
    expect(item.update.mock.calls).toEqual([[STORED]]);
  });

  it("goes into the one box of a card that has one", async () => {
    await open("strike", { script: both });
    expect(Object.keys(boxes)).toEqual(["additionalEffect"]);
    expect(boxes.additionalEffect.input.value).toBe(
      "After this STRIKE resolves, add 2 THREAT to self, then add 1 EDGE die to the target.",
    );
  });

  it("leaves the last one while the automation has a problem", async () => {
    const script = scripted([add("self", 5000, "threat")]);
    await open("power", { script, effect: "The last one.", ownText: { effect: false, additionalEffect: null } });
    const { effect } = boxes;
    expect([effect.input.value, effect.input.readOnly]).toEqual(["The last one.", true]);
    expect(effect.parts.note.textContent).toBe(word("Faulty"));
    await submit();
    expect(item.update.mock.calls).toEqual([[{ "system.ownText.additionalEffect": false }]]);
  });

  it("is replaced for good by what a player writes, who has no text to see", async () => {
    user.isGM = false;
    await open("power", { script: both, effect: "Made.", ownText: { effect: false, additionalEffect: null } });
    type("system.effect", "Mine.");
    type("system.additionalEffect", "Mine too.");
    await submit();
    const written = { "system.effect": "Mine.", "system.additionalEffect": "Mine too." };
    expect(item.update.mock.calls).toEqual([[{ ...written, "system.ownText.effect": true }]]);
  });

  it("is nothing for a card without automation, for a player, or for who may only read", async () => {
    await open("power", {});
    expect(shown(boxes.effect)).toBe(null);
    user.isGM = false;
    await open("power", { script: both });
    expect(shown(boxes.effect)).toBe(null);
    user.isGM = true;
    await makeSheet("power", { pack: "a.pack", system: { script: both } });
    await sheet._onRender({}, {});
    expect(openWindow.mock.calls.filter(([name]) => name === "card-text")).toEqual([]);
  });

  it("leaves the window as it is when the file cannot be loaded", async () => {
    openWindow.mockImplementation(async (name) => (name === "card-text" ? null : cardCost));
    await open("power", { script: both });
    expect(shown(boxes.effect)).toBe(null);
    await drawn();
    expect(openWindow.mock.calls.filter(([name]) => name === "card-text")).toHaveLength(1);
  });
});
