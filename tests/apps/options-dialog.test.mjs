import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeWindow, fakeFoundry, settled } from "./fake-window.mjs";
import { sayIn } from "./language.mjs";

vi.stubGlobal("foundry", fakeFoundry());
const { optionsOf, skillOptions } = await import("../../src/apps/action-options.mjs");
const { chooseOptions } = await import("../../src/apps/options-dialog.mjs");
const { DeleteDialog, confirmDelete } = await import("../../src/apps/confirm-delete.mjs");
const { otherCard, maneuverCard, strikeCard, unit } = await import("../net/action-helpers.mjs");

const foes = ["one", "two"].map((id) => unit(id, { type: "adversity" }));
const strike = optionsOf({ card: strikeCard({ maxTargets: 2, damage: "fire" }), owner: unit("hero"), targets: foes });
const TOO_MANY = { key: "ANIMAPRIME.Refusal.Budget", data: { strikeDice: 3, focusDice: 2 } };
const more = (id) => ({ name: `step.${id}.1` });

beforeEach(() => vi.stubGlobal("game", { i18n: { localize: sayIn("pt-BR") } }));

async function opened(options, check) {
  const answer = chooseOptions(options, check);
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
    await maneuver.dialog.input({ name: "style", type: "radio", checked: true, value: "reckless" });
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
