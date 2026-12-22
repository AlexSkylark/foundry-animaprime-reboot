import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { chooseOptions } from "../../src/apps/options-dialog.mjs";

const OPTIONS = {
  ...{ name: "Slash", type: "strike", cost: 0, styles: [], budget: { strikeDice: 3, focusDice: 0 } },
  targets: [{ name: "Goblin", bonusCounts: true, modifier: 0, damage: "fire" }],
};
const REFUSED = { key: "Too many", data: {} };

/** The dialog that is open. Stands in for Foundry's: what it does with these options was read in 14.371. */
let dialog;
/** The text above its button. */
let line;

class FakeDialog {
  constructor(options) {
    Object.assign(this, { options, isOpen: false, setPosition: vi.fn(), focused: [] });
    const field = (name) => ({ focus: () => this.focused.push(name) });
    this.element = {
      querySelector: (selector) => {
        if (selector === ".action-dialog__refusal") return line;
        if (selector === ".form-footer") return { before: (made) => (line = made) };
        return selector === "input:invalid" ? this.invalid && field(this.invalid) : field("first");
      },
    };
    dialog = this;
  }

  addEventListener(_type, listener) {
    this.onClose = listener;
  }

  async render() {
    this.isOpen = true;
  }

  async close() {
    this.isOpen = false;
    this.onClose();
  }

  /** As Foundry does: the button's answer goes to `submit`, and only `closeOnSubmit` closes by itself. */
  async press(strikeDice) {
    const { buttons, submit, form } = this.options;
    await submit(await buttons[0].callback({}, { form: { "strikeDice.0": strikeDice } }), this);
    if (form.closeOnSubmit) await this.close();
  }
}

const resize = new Set();
beforeEach(() => {
  line = null;
  resize.clear();
  vi.stubGlobal("game", { i18n: { localize: (key) => key } });
  vi.stubGlobal("document", { createElement: () => ({ append() {}, setAttribute() {} }) });
  vi.stubGlobal("window", {
    addEventListener: (_type, listener) => resize.add(listener),
    removeEventListener: (_type, listener) => resize.delete(listener),
  });
  class FormDataExtended {
    constructor(form) {
      this.object = form;
    }
  }
  vi.stubGlobal("foundry", {
    utils: { parseHTML: (html) => html },
    applications: {
      api: { DialogV2: FakeDialog },
      handlebars: { renderTemplate: async () => "" },
      ux: { FormDataExtended },
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const opened = async (check) => {
  const answer = chooseOptions(OPTIONS, check);
  await vi.waitFor(() => expect(dialog?.isOpen).toBe(true));
  return { answer };
};

it("stays open with the reason until the choices can be used", async () => {
  const { answer } = await opened(({ targets }) => (targets[0].strikeDice > 3 ? REFUSED : null));
  await dialog.press(9);
  expect([dialog.isOpen, line.textContent, dialog.focused]).toEqual([true, "Too many", ["first"]]);
  // The text takes room.
  expect(dialog.setPosition).toHaveBeenCalledOnce();
  const shown = line;
  dialog.invalid = "bonusDice.0";
  await dialog.press(8);
  expect(line).toBe(shown);
  expect(dialog.focused).toEqual(["first", "bonusDice.0"]);
  await dialog.press(2);
  expect(dialog.isOpen).toBe(false);
  expect((await answer).targets[0]).toMatchObject({ strikeDice: 2, damage: "fire" });
});

it("answers null when it is closed", async () => {
  const { answer } = await opened();
  await dialog.close();
  expect(await answer).toBeNull();
});

it("follows the page for as long as it is open", async () => {
  await opened();
  for (const listener of resize) listener();
  expect(dialog.setPosition).toHaveBeenCalledOnce();
  await dialog.close();
  expect(resize.size).toBe(0);
});
