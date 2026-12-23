import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeHooks, FakeWindow, fakeFoundry, settled } from "./fake-window.mjs";
import { sayIn } from "./language.mjs";

vi.stubGlobal("foundry", fakeFoundry());
vi.stubGlobal("Hooks", FakeHooks);
const { optionsOf, skillOptions } = await import("../../src/apps/action-options.mjs");
const { chooseOptions } = await import("../../src/apps/options-dialog.mjs");
const { DeleteDialog, confirmDelete } = await import("../../src/apps/confirm-delete.mjs");
const { achievementCard, goal, otherCard, maneuverCard, strikeCard, unit } = await import("../net/action-helpers.mjs");
const { LATER } = await import("./hidden-target.mjs");

const foes = ["one", "two"].map((id) => unit(id, { type: "adversity" }));
const strike = optionsOf({ card: strikeCard({ maxTargets: 2, damage: "fire" }), owner: unit("hero"), targets: foes });
const TOO_MANY = { key: "ANIMAPRIME.Refusal.Budget", data: { strikeDice: 3, focusDice: 2 } };
/** What is drawn, without what the player puts into the fields. */
const structuredCopy = (drawn) => JSON.parse(JSON.stringify(drawn));
const more = (id) => ({ name: `step.${id}.1` });

beforeEach(() => vi.stubGlobal("game", { i18n: { localize: sayIn("pt-BR") } }));

async function opened(options, check) {
  const answer = chooseOptions(typeof options === "function" ? options : () => structuredClone(options), check);
  await settled();
  return { answer, dialog: FakeWindow.last };
}

describe("the dialog before an action", () => {
  it("counts with its buttons and answers with what is chosen for each target", async () => {
    const { answer, dialog } = await opened(strike);
    for (const id of ["strikeDice.0", "strikeDice.1", "strikeDice.1", "focusDice.1"])
      await dialog.click("step", more(id));
    await dialog.input({ name: "damage.1", type: "text", value: "gelo" });
    await dialog.input({ name: "weakness.0", type: "checkbox", checked: true, value: "on" });
    await dialog.submit();
    expect((await answer).targets).toEqual([
      { strikeDice: 1, focusDice: 0, bonusDice: 0, modifier: 0, weakness: true, damage: "fire" },
      { strikeDice: 2, focusDice: 1, bonusDice: 0, modifier: 0, weakness: false, damage: "gelo" },
    ]);
    expect(dialog.isOpen).toBe(false);
  });

  it("does nothing at a button that is off, which keeps the focus", async () => {
    const { dialog } = await opened(strike);
    // One that would do something, were it not off.
    await dialog.click("step", { ...more("strikeDice.0"), getAttribute: () => "true" });
    expect(dialog.drawn.body.targets[0].counters[0].value).toBe(0);
  });

  it("stays open with the reason until the choices can be used, and drops it once something else is chosen", async () => {
    const { answer, dialog } = await opened(strike, ({ targets }) => (targets[0].strikeDice > 1 ? TOO_MANY : null));
    for (const id of ["strikeDice.0", "strikeDice.0"]) await dialog.click("step", more(id));
    await dialog.submit();
    expect(dialog.isOpen).toBe(true);
    expect(dialog.drawn.refusal.text).toBe(sayIn("pt-BR")(TOO_MANY.key, TOO_MANY.data));
    // Only the reason is drawn, so the focus stays where it is.
    expect(dialog.lastParts).toEqual(["refusal"]);
    await dialog.click("step", { name: "step.strikeDice.0.-1" });
    expect(dialog.drawn.refusal.text).toBe("");
    await dialog.submit();
    expect((await answer).targets[0].strikeDice).toBe(1);
  });

  it("does not draw the fields while somebody writes in them or goes through the styles", async () => {
    const { dialog } = await opened(strike);
    await dialog.input({ name: "damage.0", type: "text", value: "g" });
    expect(dialog.lastParts).not.toContain("body");
    const maneuver = await opened(optionsOf({ card: maneuverCard(), owner: unit("hero"), targets: [] }));
    await maneuver.dialog.input({ name: "styleId", type: "radio", checked: true, value: "reckless" });
    expect(maneuver.dialog.lastParts).not.toContain("body");
    await maneuver.dialog.submit();
    expect(await maneuver.answer).toEqual({ style: "reckless" });
  });

  it("of a trait counts the die of help on its button", async () => {
    const { answer, dialog } = await opened(skillOptions("Atletismo", { rating: 3 }));
    const label = () => dialog.drawn.foot.buttons[1].label;
    expect(label()).toBe("Rolar 3 dados");
    await dialog.input({ name: "help", type: "checkbox", checked: true, value: "on" });
    expect(label()).toBe("Rolar 4 dados");
    await dialog.input({ name: "difficulty", type: "radio", checked: true, value: "5" });
    await dialog.submit();
    expect(await answer).toEqual({ difficulty: 5, help: true });
  });

  it("asks to confirm a power, which has nothing to choose", async () => {
    const { answer, dialog } = await opened(optionsOf({ card: otherCard("power"), owner: unit("hero"), targets: [] }));
    await dialog.submit();
    // A second Enter while the window closes.
    await dialog.submit();
    expect(await answer).toEqual({});
  });
});

describe("the open dialog, when something changes", () => {
  const hero = unit("hero", { pools: { strikeDice: 4, actionDice: 2 } });
  const foe = unit("foe", { type: "adversity", maxWounds: 9, pools: { wounds: 3, threatDice: 0 }, powerScale: 1 });
  let action;
  let reader;
  let look;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    action = { card: strikeCard({ damage: "fire" }), owner: hero, targets: [foe] };
    reader = { images: ["foe.webp"] };
    look = vi.fn(() => optionsOf(action, reader));
    return () => vi.useRealTimers();
  });
  const wait = async (act) => {
    const done = act();
    await vi.advanceTimersByTimeAsync(100);
    return done;
  };
  const open = async (check) => {
    const answer = chooseOptions(look, check);
    await wait(() => {});
    return { answer, dialog: FakeWindow.last };
  };
  const change = (target, event = "updateActor") => {
    action = { ...action, targets: [{ ...action.targets[0], ...target }] };
    return wait(() => FakeHooks.callAll(event, {}, {}));
  };
  const target = ({ drawn }) => drawn.body.targets[0];

  it("says at once what is so by now, and keeps what was put in", async () => {
    const { answer, dialog } = await open();
    expect(target(dialog)).toMatchObject({ facts: ["3 ferimentos", "Resguardado"], image: "foe.webp" });
    const { need } = target(dialog);
    await wait(() => dialog.click("step", more("strikeDice.0")));
    await wait(() => dialog.input({ name: "damage.0", type: "text", value: "gelo" }));
    await wait(() => dialog.input({ name: "weakness.0", type: "checkbox", checked: true, value: "on" }));
    reader = { images: ["other.webp"] };
    await change({ name: "Raposa", pools: { wounds: 5, threatDice: 9 }, powerScale: -1 });
    expect(target(dialog)).toMatchObject({ name: "Raposa", facts: ["5 ferimentos", "À mercê"], image: "other.webp" });
    expect(target(dialog).need).not.toBe(need);
    expect([target(dialog).damage(), target(dialog).weakness()]).toEqual(["gelo", true]);
    expect(target(dialog).counters[0].value).toBe(1);
    await wait(() => dialog.submit());
    expect((await answer).targets[0]).toMatchObject({ strikeDice: 1, damage: "gelo", weakness: true });
  });

  it("follows the card where the player has touched nothing, and the dice and conditions of the owner", async () => {
    const { answer, dialog } = await open();
    const card = strikeCard({ damage: "ice", roll: { dice: 5, modifier: 2 }, cost: 3 });
    action = {
      ...action,
      card,
      owner: { ...hero, conditions: { empowered: 1 }, pools: { ...hero.pools, strikeDice: 1 } },
    };
    const before = dialog.drawn;
    const [facts, added] = [before.head.facts, before.body.added];
    await wait(() => FakeHooks.callAll("updateItem", {}, {}));
    expect(dialog.drawn.head.facts).not.toEqual(facts);
    expect(dialog.drawn.body.added).not.toBe(added);
    expect(dialog.drawn.body.free[0].left).toBe(1);
    await wait(() => dialog.submit());
    expect((await answer).targets[0]).toMatchObject({ damage: "ice", modifier: 2 });
  });

  it("draws no field again for what was put into it, nor at the next event, but for another text on the card", async () => {
    const { dialog } = await open();
    await wait(() => dialog.input({ name: "damage.0", type: "text", value: "gelo" }));
    await wait(() => dialog.input({ name: "weakness.0", type: "checkbox", checked: true, value: "on" }));
    await wait(() => FakeHooks.callAll("updateActor", {}, {}));
    expect(dialog.lastParts).toEqual([]);
    action = { ...action, card: strikeCard({ damage: "ice" }) };
    await wait(() => FakeHooks.callAll("updateItem", {}, {}));
    expect(dialog.lastParts).toEqual(["body"]);
    expect(target(dialog).damage()).toBe("gelo");
  });

  it("draws many changes once, and nothing for one that does not matter to it", async () => {
    const { dialog } = await open();
    look.mockClear();
    await wait(() => {
      for (const event of ["updateActor", "createActiveEffect", "deleteToken", "updateCombatant"])
        FakeHooks.callAll(event, {}, {});
    });
    expect(look).toHaveBeenCalledOnce();
    expect(dialog.lastParts).toEqual([]);
    // It only moves.
    await wait(() => FakeHooks.callAll("updateToken", {}, { x: 5 }));
    expect(look).toHaveBeenCalledOnce();
    await wait(() => FakeHooks.callAll("updateToken", {}, { hidden: true }));
    expect(look).toHaveBeenCalledTimes(2);
  });

  it("refuses in words more dice than are free by now, until they are", async () => {
    const check = ({ targets }) => (targets[0].strikeDice > action.owner.pools.strikeDice ? TOO_MANY : null);
    const { answer, dialog } = await open(check);
    for (let i = 0; i < 3; i += 1) await wait(() => dialog.click("step", more("strikeDice.0")));
    const withDice = (strikeDice) => {
      action = { ...action, owner: { ...hero, pools: { ...hero.pools, strikeDice } } };
      return wait(() => FakeHooks.callAll("updateActor", {}, {}));
    };
    await withDice(1);
    expect([target(dialog).counters[0].value, dialog.drawn.refusal.text]).toEqual([3, ""]);
    await wait(() => dialog.submit());
    expect([dialog.isOpen, dialog.drawn.refusal.text]).toEqual([true, sayIn("pt-BR")(TOO_MANY.key, TOO_MANY.data)]);
    await withDice(3);
    expect(dialog.drawn.refusal.text).toBe("");
    await wait(() => dialog.submit());
    expect((await answer).targets[0].strikeDice).toBe(3);
  });

  it("leaves focus dice within reach that were chosen, when there are none any more", async () => {
    const check = ({ targets }) => ((targets[0].focusDice ?? 0) > action.owner.pools.actionDice ? TOO_MANY : null);
    const { answer, dialog } = await open(check);
    const withFocus = (actionDice) => {
      action = { ...action, owner: { ...hero, pools: { ...hero.pools, actionDice } } };
      return wait(() => FakeHooks.callAll("updateActor", {}, {}));
    };
    const focus = () => target(dialog).counters.find(({ sign }) => sign === "focus");
    const chip = () => dialog.drawn.body.free.find(({ sign }) => sign === "focus");
    // Not touched: it goes, and comes back.
    await withFocus(0);
    expect([focus(), chip()]).toEqual([undefined, undefined]);
    await withFocus(1);
    await wait(() => dialog.click("step", more("focusDice.0")));
    await withFocus(0);
    expect(focus()).toMatchObject({ value: 1, less: { isDisabled: false }, more: { isDisabled: true } });
    expect(chip()).toMatchObject({ left: 0, isUsedUp: true });
    await wait(() => dialog.submit());
    expect(dialog.isOpen).toBe(true);
    await wait(() => dialog.click("step", { name: "step.focusDice.0.-1" }));
    // The button that was pressed stays, and the focus of the keyboard with it.
    expect(focus()).toMatchObject({ value: 0, less: { isDisabled: true }, more: { isDisabled: true } });
    await wait(() => dialog.submit());
    expect((await answer).targets[0].focusDice).toBe(0);
  });

  it("leaves a style within reach that is refused for a while, until another is chosen", async () => {
    action = { ...action, card: maneuverCard() };
    const { dialog } = await open();
    const cunning = () => dialog.drawn.body.styles.find(({ id }) => id === "cunning");
    await wait(() => dialog.input({ name: "styleId", type: "radio", checked: true, value: "cunning" }));
    await change({ isFallen: true });
    expect([cunning().isChosen(), cunning().isDisabled, Boolean(cunning().hint)]).toEqual([true, false, true]);
    await wait(() => dialog.input({ name: "styleId", type: "radio", checked: true, value: "regular" }));
    expect([cunning().isChosen(), cunning().isDisabled]).toEqual([false, true]);
  });

  const aimAt = (...targets) => {
    action = { ...action, targets };
    return wait(() => FakeHooks.callAll("targetToken", {}, {}, true));
  };

  it("offers the styles that go with whoever is marked by now", async () => {
    action = { ...action, card: maneuverCard(), targets: [] };
    const { answer, dialog } = await open();
    const methodical = () => dialog.drawn.body.styles.find(({ id }) => id === "methodical");
    expect(methodical()).toMatchObject({ isDisabled: true, hint: "Marque um objetivo" });
    await aimAt(goal("ritual"));
    expect(methodical()).toMatchObject({ isDisabled: false, hint: "" });
    expect(dialog.drawn.body.aimed).toContain("ritual");
    await wait(() => dialog.input({ name: "styleId", type: "radio", checked: true, value: "methodical" }));
    await wait(() => dialog.submit());
    expect(await answer).toEqual({ style: "methodical" });
  });

  it("keeps what was chosen with its target when others are marked, and frees the dice of who is not any more", async () => {
    const [a, b] = ["a", "b"].map((id) => unit(id, { type: "adversity", name: "Bandido" }));
    action = { ...action, targets: [a, b] };
    const { answer, dialog } = await open();
    await wait(() => dialog.click("step", more("strikeDice.0")));
    await wait(() => dialog.click("step", more("strikeDice.1")));
    await wait(() => dialog.click("step", more("strikeDice.1")));
    await wait(() => dialog.input({ name: "damage.1", type: "text", value: "gelo" }));
    expect(dialog.drawn.body.free[0].left).toBe(0);
    await aimAt(b);
    expect(dialog.drawn.body.free[0].left).toBe(1);
    expect([target(dialog).counters[0].value, target(dialog).damage()]).toEqual([2, "gelo"]);
    // One that looks the same is another.
    await aimAt(a);
    expect(dialog.lastParts).toContain("body");
    expect([target(dialog).counters[0].value, target(dialog).damage()]).toEqual([0, "fire"]);
    await aimAt(b, a);
    await wait(() => dialog.click("step", more("strikeDice.1")));
    // Marked, and the button pressed before it is drawn.
    action = { ...action, targets: [a] };
    await wait(() => dialog.submit());
    expect((await answer).targets).toMatchObject([{ strikeDice: 1 }]);
  });

  it("says at once what is wrong with who is marked, and shows nothing of their release once it is answered", async () => {
    look = vi.fn(() => ({ ...optionsOf(action, reader), refusal: action.targets.length > 1 ? TOO_MANY : null }));
    const { dialog } = await open();
    expect(dialog.drawn.refusal.text).toBe("");
    await aimAt(foe, unit("other", { type: "adversity" }));
    expect(dialog.drawn.refusal.text).toBe(sayIn("pt-BR")(TOO_MANY.key, TOO_MANY.data));
    await aimAt(foe);
    expect(dialog.drawn.refusal.text).toBe("");
    const submitted = dialog.submit();
    look.mockClear();
    await aimAt();
    expect(look).not.toHaveBeenCalled();
    await submitted;
  });

  it("says nothing more of who is hidden by now, not even a new name", async () => {
    const { dialog } = await open();
    await change({ name: "The Betrayer", isHidden: true, pools: { wounds: 6 } }, "deleteToken");
    expect(target(dialog)).toMatchObject({ name: "foe", facts: [], need: "", image: "" });
    expect(JSON.stringify(dialog.drawn)).not.toContain("Betrayer");
    await change({ name: "The Betrayer", isHidden: false });
    expect(target(dialog)).toMatchObject({ name: "The Betrayer", facts: ["6 ferimentos", "Resguardado"] });
  });

  it.each([
    ["maneuver", maneuverCard(), foe],
    ["strike", strikeCard({ damage: "fire" }), foe],
    ["achievement", achievementCard(), goal("ritual", { side: "hostile", difficulty: 6 })],
  ])("draws nothing for whatever happens to who is hidden, by a %s", async (_kind, card, aimed) => {
    action = { ...action, card, targets: [aimed] };
    const { dialog } = await open();
    await change({ isHidden: true }, "deleteToken");
    const [seen, chosen] = [structuredCopy(dialog.drawn), dialog.drawn.body.styles.map(({ isChosen }) => isChosen())];
    for (const change of LATER) {
      await wait(() => {
        action = { ...action, targets: [{ ...action.targets[0], ...change }] };
        FakeHooks.callAll("updateActor", {}, {});
      });
      expect([change, dialog.lastParts]).toEqual([change, []]);
      expect(structuredCopy(dialog.drawn)).toEqual(seen);
      expect(dialog.drawn.body.styles.map(({ isChosen }) => isChosen())).toEqual(chosen);
    }
  });

  it.each([
    ["Cancel", (dialog) => dialog.click("cancel")],
    ["Escape", (dialog) => dialog.press("Escape")],
    ["its cross", (dialog) => dialog.close()],
    ["the gold button", (dialog) => dialog.submit()],
  ])("listens no longer once it is closed by %s", async (_way, leave) => {
    const others = FakeHooks.count;
    const { dialog } = await open();
    expect(FakeHooks.count).toBeGreaterThan(others);
    // One that comes right before.
    FakeHooks.callAll("updateActor", {}, {});
    await wait(() => leave(dialog));
    expect(FakeHooks.count).toBe(others);
    look.mockClear();
    FakeHooks.callAll("updateActor", {}, {});
    await wait(() => {});
    expect(look).not.toHaveBeenCalled();
  });

  it("gives the focus back to the same radio button, and the caret to a text", async () => {
    const { dialog } = await open();
    const page = { ownerDocument: {}, contains: () => true };
    const partWith = (fields) => ({ ...page, querySelectorAll: () => fields });
    const field = (type) => ({ type, focus: vi.fn(), setSelectionRange: vi.fn(), selectionStart: 1, selectionEnd: 3 });
    for (const type of ["radio", "text"]) {
      const [before, now] = [0, 1].map(() => [field("radio"), field(type), field("checkbox")]);
      const [, focused] = before;
      dialog._syncPartState("body", partWith(now), partWith(before), { focused });
      expect(now.map(({ focus }) => focus.mock.calls.length)).toEqual([0, 1, 0]);
      expect(now[1].setSelectionRange.mock.calls).toEqual(type === "text" ? [[1, 3]] : []);
    }
  });
});

describe("a window that asks", () => {
  it("answers null to Cancel, to Escape and when it is closed", async () => {
    const ways = [(dialog) => dialog.click("cancel"), (dialog) => dialog.press("Escape"), (dialog) => dialog.close()];
    for (const leave of ways) {
      const { answer, dialog } = await opened(strike);
      await leave(dialog);
      expect(await answer).toBeNull();
    }
  });

  it.each(["Escape", "cancel"])("takes no answer any more after %s, while Foundry draws it away", async (way) => {
    const { answer, dialog } = await opened(skillOptions("Atletismo", { rating: 3 }));
    let drawnAway;
    dialog.closing = new Promise((resolve) => (drawnAway = resolve));
    if (way === "Escape") dialog.press(way);
    else await dialog.click(way);
    expect([dialog.isOpen, dialog.element.inert]).toEqual([true, true]);
    await dialog.submit();
    expect(await answer).toBeNull();
    drawnAway();
    await settled();
    expect(dialog.isOpen).toBe(false);
  });

  it("keeps Escape from Foundry, which would close all windows, and leaves the other keys alone", async () => {
    const { dialog } = await opened(strike);
    expect(dialog.press("Tab").preventDefault).not.toHaveBeenCalled();
    const escape = dialog.press("Escape");
    expect(escape.stopPropagation).toHaveBeenCalledOnce();
  });

  it("takes no Enter that is held down from the window before, and leaves no word to the browser", async () => {
    const { dialog } = await opened(skillOptions("Atletismo", { rating: 3 }));
    expect(dialog.press("Enter", { repeat: true }).preventDefault).toHaveBeenCalled();
    expect(dialog.press("Enter").preventDefault).not.toHaveBeenCalled();
    expect(dialog.element.noValidate).toBe(true);
  });

  it("opens in the browser window somebody is working in", async () => {
    expect((await opened(strike)).dialog.openedIn).toBeUndefined();
    const { windows } = globalThis.foundry.applications.detached;
    for (const [id, isUsed] of Object.entries({ chat: false, sheet: true }))
      windows.set(id, { window: { document: { hasFocus: () => isUsed } } });
    expect((await opened(strike)).dialog.openedIn).toBe("sheet");
    windows.clear();
  });

  it("follows the page for as long as it is open", async () => {
    const { dialog } = await opened(strike);
    const resize = dialog.listeners["page resize"];
    dialog.setPosition.mockClear();
    for (const listener of resize) listener();
    expect(dialog.setPosition).toHaveBeenCalledOnce();
    await dialog.close();
    expect(resize.size).toBe(0);
  });

  it("gives the focus back to where it was, unless somebody has it", async () => {
    const button = { focus: vi.fn(), isConnected: true };
    const open = async () => {
      const dialog = new DeleteDialog({ type: "strike", name: "Slash" });
      dialog.page.activeElement = button;
      button.ownerDocument = dialog.page;
      dialog.ask();
      await settled();
      return dialog;
    };
    const first = await open();
    first.page.activeElement = first.page.body;
    await first.close();
    expect(button.focus).toHaveBeenCalledOnce();
    const second = await open();
    second.page.activeElement = {};
    await second.close();
    expect(button.focus).toHaveBeenCalledOnce();
  });
});

describe("the question before deleting", () => {
  const make = (type, items = new Set(["i"])) => ({
    ...{ id: "i", type, name: "Golpe de Escudo", actor: { name: "Alguém" }, parent: { items }, delete: vi.fn() },
  });

  it("names what is deleted and from whom, and starts on the harmless button", async () => {
    const item = make("strike");
    const answer = confirmDelete(item);
    await settled();
    const dialog = FakeWindow.last;
    expect(dialog.drawn.body).toMatchObject({
      question: "Excluir Golpe de Escudo?",
      text: "A carta sai da ficha de Alguém. Isso não pode ser desfeito.",
    });
    expect(dialog.focused).toEqual(['[data-action="cancel"]']);
    const [cancel, confirm] = dialog.drawn.foot.buttons;
    expect([cancel.action, confirm.label, confirm.isDanger, confirm.isMain]).toEqual([
      ...["cancel", "Excluir carta", true, false],
    ]);
    await dialog.submit();
    expect(await answer).toBe(true);
    expect(item.delete).toHaveBeenCalledOnce();
  });

  it("has words of its own for traits and resistances", async () => {
    const titles = [];
    for (const type of ["skill", "resistance", "reaction"]) {
      confirmDelete(make(type));
      await settled();
      titles.push(FakeWindow.last.drawn.foot.buttons[1].label);
    }
    expect(titles).toEqual(["Excluir traço", "Excluir resistência", "Excluir carta"]);
  });

  it("deletes nothing when it is left, nor what is gone by then", async () => {
    const [kept, gone] = [make("strike"), make("strike", new Set())];
    const first = confirmDelete(kept);
    await settled();
    await FakeWindow.last.close();
    expect(await first).toBe(false);
    const second = confirmDelete(gone);
    await settled();
    await FakeWindow.last.submit();
    await second;
    expect([kept, gone].map((item) => item.delete.mock.calls.length)).toEqual([0, 0]);
  });
});
