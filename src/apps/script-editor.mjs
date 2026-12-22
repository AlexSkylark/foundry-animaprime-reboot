/**
 * What a GM loads to edit the script of a card: `ScriptEditor`, the part, and a window of its own around it. Nothing on a
 * player's page asks for this file (ADR-0005).
 */
import { templatePath } from "../config/constants.mjs";
import { loadComponents } from "./components.mjs";
import { DrawsChanges } from "./draw-changes.mjs";
import { isSame } from "./script-draft.mjs";
import { ScriptEditor } from "./script-part.mjs";

export { ScriptEditor };

const { DialogV2, DocumentSheetV2, HandlebarsApplicationMixin } = foundry.applications.api;
const KEY = "ANIMAPRIME.ScriptEditor.";
const say = (key, data) => game.i18n.localize(KEY + key, data);

/** The script of a card exactly as it is stored. */
export const storedScript = (item) => item._source.system.script;

/** The one place that writes a script. All slots are written, so nothing of an old one stays. */
export const storeScript = (item, script) => item.update({ "system.script": structuredClone(script) });

export class ScriptWindow extends DrawsChanges(HandlebarsApplicationMixin(DocumentSheetV2)) {
  /** The build may rename classes, and Foundry makes the id of the window from this. */
  static name = "ScriptWindow";

  static DEFAULT_OPTIONS = {
    tag: "div",
    classes: ["animaprime", "ap-window", "script-window"],
    position: { width: 1120, height: 760 },
    window: { resizable: true, contentClasses: ["ap-on-plain"] },
    ...{ sheetConfig: false, ownershipConfig: false, canImport: false },
    actions: { save: ScriptWindow.#save },
  };

  static PARTS = {
    host: { template: templatePath("scripts/host.hbs") },
    footer: { template: templatePath("scripts/window.hbs") },
  };

  #editor = null;
  #isBusy = false;

  /** @inheritDoc */
  get title() {
    return say("Title", { name: this.document.name });
  }

  /** @inheritDoc */
  get isVisible() {
    return game.user.isGM && super.isVisible;
  }

  /** @inheritDoc */
  get isEditable() {
    return game.user.isGM && super.isEditable;
  }

  /** @inheritDoc */
  _describeParts() {
    const editor = this.#editor;
    const cannotSave = this.#isBusy || !editor?.isChanged || editor.hasConflict;
    return {
      host: {},
      footer: {
        hint: say(this.isEditable ? "OnlyGM" : "ReadOnly"),
        buttons: [
          { action: "close", label: say("Close") },
          ...(this.isEditable ? [{ action: "save", label: say("Save"), isMain: true, isDisabled: cannotSave }] : []),
        ],
      },
    };
  }

  /** @inheritDoc */
  async _preFirstRender(context, options) {
    await super._preFirstRender(context, options);
    await loadComponents();
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    const { document } = this;
    this.#editor ??= new ScriptEditor({
      script: storedScript(document),
      actionType: document.type,
      canEdit: this.isEditable,
      onChange: () => this.render({ parts: ["footer"] }),
    });
    if (options.parts.includes("host")) await this.#editor.mount(this.element.querySelector(".script-host"));
    this.#editor.canEdit = this.isEditable;
    this.#editor.receive(storedScript(document));
  }

  static async #save() {
    const { document } = this;
    this.#editor.receive(storedScript(document));
    if (this.#isBusy || this.#editor.hasConflict || !this.#editor.isChanged) return;
    this.#isBusy = true;
    const script = this.#editor.send();
    const { length: count } = this.#editor.problems;
    try {
      await storeScript(document, script);
      if (!isSame(storedScript(document), script)) ui.notifications.error(say("NotStored"));
      else if (count) ui.notifications.warn(say("StoredFaulty", { name: document.name }));
      else ui.notifications.info(say("Stored", { name: document.name }));
    } finally {
      this.#isBusy = false;
      this.render({ parts: ["footer"] });
    }
  }

  /** Asks before changes are lost, unless the card is gone. @inheritDoc */
  async close(options = {}) {
    const { document } = this;
    const isThere = document.collection?.has(document.id);
    if (this.rendered && isThere && this.#editor?.isChanged) {
      const isSure = await DialogV2.confirm({
        window: { title: this.title },
        content: `<p>${say("AskClose")}</p>`,
        yes: { label: `${KEY}Discard` },
        no: { label: `${KEY}GoOn`, default: true },
      });
      if (!isSure) return this;
    }
    return super.close(options);
  }

  /** @inheritDoc */
  _onClose(options) {
    super._onClose(options);
    this.#editor = null;
  }
}

/** Opens the window for a card, or brings it to the front. @param {Item} item */
export function openScriptEditor(item) {
  if (!game.user.isGM) return null;
  const open = Object.values(item.apps).find((app) => app instanceof ScriptWindow);
  if (open) return open.bringToFront();
  return new ScriptWindow({ document: item }).render({ force: true });
}
