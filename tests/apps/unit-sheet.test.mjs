import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  actionsOf,
  browse,
  confirmDelete,
  create,
  drawnBy,
  hooks,
  makeActor,
  settled,
  stubFoundry,
  stubGame,
  targetOf,
  warn,
} from "./sheet-fakes.mjs";

// The sheet of whoever plays a unit, without a page: who may do what, and which parts are drawn again. What the types
// differ in, and who gets another window, is in actor-windows.test.mjs.

vi.mock("../../src/apps/windows.mjs", () => ({ openWindow: async () => ({ confirmDelete }) }));
stubFoundry();
const { CharacterSheet } = await import("../../src/apps/character-sheet.mjs");
const actions = actionsOf(CharacterSheet);

let actor;
let sheet;
let user;
const useItem = vi.fn();

const click = (action, dataset = {}) => actions[action].call(sheet, {}, targetOf(dataset));

beforeEach(() => {
  const own = { id: "s", name: "Strike", type: "strike", img: "", sort: 5 };
  own.system = { basic: false, cost: 0, description: "", hasScripts: false };
  const trait = { id: "t", name: "Driving", type: "skill", img: "", sort: 9, system: { rating: 3 } };
  // In a compendium, so that no unit in play has to be made up.
  actor = makeActor({ type: "character", items: [own, trait], tokens: "none", pack: "a.pack" });
  useItem.mockReset().mockResolvedValue(null);
  stubGame({ useItem });
  ({ user } = globalThis.game);
  for (const fake of [create, browse, hooks.onError, warn]) fake.mockClear();
  sheet = new CharacterSheet({ document: actor });
  sheet.element = { ownerDocument: { activeElement: {}, body: null } };
});
afterAll(() => vi.unstubAllGlobals());

describe("the background", () => {
  const write = (value) => {
    actor.system._source.background = "Exile";
    const target = { name: "system.background", value };
    sheet._onChangeForm({}, { target });
    return target.value;
  };

  it("takes two words", () => {
    expect(write("Royal guard")).toBe("Royal guard");
    expect(sheet.hasSubmitted).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });

  it("refuses three, says why, and shows the one before", () => {
    expect(write("Guard of kings")).toBe("Exile");
    expect(sheet.hasSubmitted).toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe("the text about the passion", () => {
  it("comes with a press, and goes with the next one or with the focus", () => {
    const tooltip = { element: null };
    tooltip.activate = (target) => (tooltip.element = target);
    tooltip.deactivate = () => (tooltip.element = null);
    globalThis.game.tooltip = tooltip;
    const button = new EventTarget();
    const press = () => actions.explainPassion.call(sheet, {}, button);
    press();
    expect(tooltip.element).toBe(button);
    press();
    expect(tooltip.element).toBeNull();
    press();
    button.dispatchEvent(new Event("blur"));
    expect(tooltip.element).toBeNull();
  });
});

describe("a locked sheet", () => {
  it("takes no change from its owner, however it is asked", async () => {
    click("stepPool", { pool: "strike", by: "1" });
    click("stepWound", { by: "1" });
    click("stepCount", { kind: "edge", by: "1" });
    click("toggleLock");
    click("toggleCondition", { condition: "burning" });
    click("editPortrait");
    await click("addItem", { type: "skill" });
    await click("deleteItem", { itemId: "s" });
    await sheet._onDropItem({}, { id: "x" });
    await settled();
    expect(actor.update).not.toHaveBeenCalled();
    expect(actor.toggleStatusEffect).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(browse).not.toHaveBeenCalled();
    expect(confirmDelete).not.toHaveBeenCalled();
    expect(sheet.isEditable).toBe(false);
  });

  it("lets its owner use cards, one at a time", async () => {
    await Promise.all([click("useCard", { itemId: "s" }), click("useCard", { itemId: "s" })]);
    expect(useItem).toHaveBeenCalledTimes(1);
    await click("useCard", { itemId: "s" });
    expect(useItem).toHaveBeenCalledTimes(2);
  });

  it("lets nobody else use them", async () => {
    actor.level = 2;
    await click("useCard", { itemId: "s" });
    expect(useItem).not.toHaveBeenCalled();
  });

  it("switches the buttons on again for somebody who becomes its owner while it is open", async () => {
    sheet.element = { ...sheet.element, querySelector: () => null, querySelectorAll: () => [] };
    const drawAs = async (isOwner, enableEdit) => {
      actor.level = isOwner ? 3 : 2;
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

  it("lets its owner change the picture and delete, and puts the focus back", async () => {
    const focus = vi.fn();
    sheet.element = { ownerDocument: { activeElement: null, body: null }, querySelector: () => ({ focus }) };
    click("editPortrait");
    expect(browse).toHaveBeenCalledOnce();
    await click("deleteItem", { itemId: "s", action: "deleteItem" });
    expect(confirmDelete).toHaveBeenCalledExactlyOnceWith(actor.items.get("s"));
    expect(focus).toHaveBeenCalledOnce();
  });

  it("goes on at the next item after one was deleted, else the one before, else at what stays there", async () => {
    const strikes = ["s", "s2", "s3"].map((id) => ({ ...actor.items.get("s"), id }));
    actor = makeActor({ type: "character", tokens: "none", pack: "a.pack", system: { enableEdit: true } });
    for (const item of [...strikes, { id: "t", type: "skill", system: { rating: 3 } }]) actor.items.set(item.id, item);
    sheet = new CharacterSheet({ document: actor });
    // It is there only once the sheet has been drawn without the deleted one.
    let isDrawn = false;
    sheet._redraw = async () => (isDrawn = true);
    const focused = [];
    const querySelector = (selector) => ({ focus: () => focused.push([selector, isDrawn]) });
    sheet.element = { ownerDocument: { activeElement: null, body: null }, querySelector };
    const remove = async (itemId) => {
      const list = [...actor.items.values()].filter(({ type }) => type === actor.items.get(itemId).type);
      confirmDelete.mockImplementationOnce(async ({ id }) => actor.items.delete(id));
      const target = targetOf(
        { itemId },
        list.map(({ id }) => id),
      );
      await actions.deleteItem.call(sheet, {}, target);
    };
    for (const id of ["s2", "s3", "s", "t"]) await remove(id);
    expect(focused).toEqual([
      ['[data-item-id="s3"] [data-action="deleteItem"]', true],
      ['[data-item-id="s"] [data-action="deleteItem"]', true],
      [".tabs .active", true],
      ['[data-action="addItem"][data-type="skill"]', true],
    ]);
    // Somebody has gone on elsewhere.
    sheet.element.ownerDocument.activeElement = {};
    actor.items.set("s", strikes[0]);
    await remove("s");
    expect(focused).toHaveLength(4);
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
    expect(hooks.onError).toHaveBeenCalledOnce();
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
    const kick = { name: "Kick", type: "strike", system: { basic: true }, sort: 0 };
    await sheet._onDropItem({}, { id: "x", ...kick, toObject: () => kick });
    expect(create.mock.calls[0][0]).toMatchObject({ name: "Kick", sort: 100009 });
    expect(sheet.changeTab).toHaveBeenCalledWith("basic", "primary");
  });

  it("sorts only within a list", () => {
    const over = (itemId) => ({ target: { closest: () => ({ dataset: { itemId } }) } });
    expect(sheet._onSortItem(over("t"), actor.items.get("s"))).toBeUndefined();
    expect(sheet._onSortItem(over("s"), actor.items.get("s"))).toBe("sorted");
  });
});

describe("giving and taking conditions", () => {
  const choice = async () => (await sheet._prepareContext({})).described.chips;

  it("is the GM's at any time: no padlock is opened for it, and no field", async () => {
    user.isGM = true;
    expect((await choice()).choice).toBeNull();
    click("chooseConditions");
    const { described } = await sheet._prepareContext({});
    expect(described.chips.choice.length).toBeGreaterThan(10);
    expect([described.header.isEditing, described.header.lock.isOpen]).toEqual([false, false]);
    expect(described.chips.counts).toEqual([]);
    click("toggleCondition", { condition: "burning" });
    expect(actor.toggleStatusEffect).toHaveBeenCalledWith("burning");
    click("chooseConditions");
    expect((await choice()).choice).toBeNull();
  });

  it("is nobody else's, with the padlock open or closed", async () => {
    for (const isOpen of [false, true]) {
      actor.system.enableEdit = isOpen;
      click("chooseConditions");
      expect(await choice()).toMatchObject({ mayChoose: false, choice: null });
      click("chooseConditions");
    }
  });
});

describe("what is drawn again", () => {
  const all = Object.keys(CharacterSheet.PARTS);
  const drawn = (isFirstRender) => drawnBy(sheet, isFirstRender);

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
