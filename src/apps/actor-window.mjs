/**
 * What the windows of all actors share: they draw themselves again when the side changes, hand over to the other window
 * when the reader may no longer see this one, and change numbers one after another.
 */
import { assetPath } from "../config/constants.mjs";
import { conditionsOf } from "../data/actor-models.mjs";
import { actingUnitOf, isFallen, sideOnSheet } from "../documents/units.mjs";
import { CONDITIONS } from "../rules/conditions.mjs";
import { viewOf } from "./actor-view.mjs";
import { isOff, loadComponents, say } from "./components.mjs";
import { DrawsChanges, selectorOf } from "./draw-changes.mjs";
import { timesOf } from "./lasting.mjs";
import { request } from "./request.mjs";
import { read, stepped } from "./unit-parts.mjs";
import { openWindow } from "./windows.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;

/** What of a token the windows go by. It also moves, and that is none of their business. */
const TOKEN_FIELDS = ["disposition", "actorLink", "hidden", "name"];

/** Where the GM's mark for the knocked out comes from, and whose turn it is. For the windows of units. */
export const FIGHT_EVENTS = ["Combat", "Combatant"].flatMap((name) =>
  ["create", "update", "delete"].map((event) => event + name),
);

/** Of the rules, with their icons as paths. */
const allConditions = CONDITIONS.map(({ id, icon }) => ({ id, icon: assetPath(`icons/${icon}`) }));

/** What the sheet of a unit and its reduced window are both drawn from: the beginning of `SheetView` in unit-parts.mjs. */
export function unitView(actor) {
  const { name, img, type, system } = actor;
  const unit = actingUnitOf(actor);
  return {
    ...{ name, img, type, system, allConditions },
    stored: system._source,
    defense: system.effectiveDefense,
    isFallen: unit ? isFallen(unit) : system.isDefeated,
    conditions: conditionsOf(actor),
    times: timesOf(actor),
  };
}

export class ActorWindow extends DrawsChanges(HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2)) {
  /** The build may rename classes, and Foundry makes the names of hooks from this. */
  static name = "ActorWindow";

  static DEFAULT_OPTIONS = {
    classes: ["animaprime", "ap-window"],
    window: { resizable: true, contentClasses: ["ap-on-dark"] },
    form: { submitOnChange: true },
    actions: {
      toggleEditing: ActorWindow.#toggleEditing,
      editPortrait: ActorWindow.#editPortrait,
      changeSide: ActorWindow.#changeSide,
    },
  };

  /** For whom it is, see `viewOf`. */
  static view = "full";

  /** More hooks after which it looks whether something has changed. */
  static EVENTS = [];

  /** More partials of its templates, by name. */
  static PARTIALS = {};

  /** Fetches the templates, so that a missing one is told before there is a window (`openWindow`). */
  static prepare() {
    const { loadTemplates } = foundry.applications.handlebars;
    const templates = Object.values(this.PARTS).map(({ template }) => template);
    return Promise.all([loadComponents(), loadTemplates(this.PARTIALS), loadTemplates(templates)]);
  }

  /** The GM has pressed the pencil. */
  #isEditing = false;

  /** Changes of numbers, one after another: each counts from what the one before has stored. */
  #changes = Promise.resolve();

  /** The window that takes the place of this one, while it is being opened. */
  #successor = null;

  _redraw = async () => {
    if (this.rendered) await this.render();
  };

  #redrawAfterToken = (_token, changes) => {
    if (TOKEN_FIELDS.some((field) => field in changes)) this._redraw();
  };

  /** @inheritDoc */
  get title() {
    return this.actor.name;
  }

  /** Foundry asks this before it draws. @inheritDoc */
  get isVisible() {
    return viewOf(this.actor) === this.constructor.view;
  }

  get isEditing() {
    return this.isEditable && this.#isEditing;
  }

  /* -------------------------------------------- */
  /*  Drawing                                     */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async render(options = {}, more = {}) {
    const { rendered } = this;
    const isAsked = options === true || Boolean(options.force);
    const view = viewOf(this.actor);
    if (view === this.constructor.view || !(rendered || isAsked)) return super.render(options, more);
    // Foundry would leave it open as it was, with every number in it.
    if (!view) return rendered ? this.close({ animate: false }) : super.render(options, more);
    return (this.#successor ??= this.#handOver(view));
  }

  /**
   * What the templates of its PARTS get.
   * @param {Record<string, (view: object, say: Function) => object>} contents  By the name of the part, and maybe of others.
   * @param {object} view  What they are drawn from.
   */
  _describe(contents, view) {
    const drawn = Object.keys(this.constructor.PARTS).filter((id) => id in contents);
    return Object.fromEntries(drawn.map((id) => [id, contents[id](view, say)]));
  }

  /** Foundry changes the title with the name of the actor only, and ours may be that of a token. @inheritDoc */
  _configureRenderOptions(options) {
    super._configureRenderOptions(options);
    options.window = { ...options.window, title: this.title };
  }

  async #handOver(view) {
    const { actor, position, rendered } = this;
    const { left, top } = position;
    // In a browser window of its own the position says nothing about the page, where the other one opens.
    const keepsPlace = rendered && !this.window.windowId;
    try {
      await this.close({ animate: false });
      // Without one, Foundry makes the sheet that is registered, which is the full one.
      actor._sheet = null;
      if (view === "brief") {
        const module = await openWindow("small-sheets", "small-sheet", "BriefSheet");
        if (!module) return this;
        actor._sheet = new module.BriefSheet({ document: actor });
      }
      await actor.sheet.render({ force: true, ...(keepsPlace && { position: { left, top } }) });
      return actor.sheet;
    } finally {
      this.#successor = null;
    }
  }

  /** @inheritDoc */
  async _preFirstRender(context, options) {
    await super._preFirstRender(context, options);
    await this.constructor.prepare();
  }

  get #events() {
    return ["createToken", "deleteToken", ...this.constructor.EVENTS];
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    for (const event of this.#events) Hooks.on(event, this._redraw);
    Hooks.on("updateToken", this.#redrawAfterToken);
  }

  /** @inheritDoc */
  _onClose(options) {
    super._onClose(options);
    for (const event of this.#events) Hooks.off(event, this._redraw);
    Hooks.off("updateToken", this.#redrawAfterToken);
    this.#isEditing = false;
  }

  /** A dialog takes the keyboard focus and drops it when it is closed, so the button that opened it gets it back. */
  _focusAgain(target) {
    this._focus(selectorOf(target));
  }

  /** Gives the keyboard focus to a control of this window, unless somebody has it by now. @param {string} selector */
  _focus(selector) {
    if (!this.rendered) return;
    const { activeElement, body } = this.element.ownerDocument;
    if (activeElement && activeElement !== body) return;
    this.element.querySelector(selector)?.focus();
  }

  /* -------------------------------------------- */
  /*  Changes                                     */
  /* -------------------------------------------- */

  /**
   * Changes the actor when all changes before have been stored.
   * @param {() => object|null} change  What to write, from what is stored by then. Null for nothing.
   */
  _change(change) {
    this.#changes = this.#changes
      .then(() => {
        const update = this.isEditable ? change() : null;
        return update && this.actor.update(update);
      })
      .catch((error) => Hooks.onError("ActorWindow#_change", error, { log: "error", notify: "error" }));
  }

  /**
   * @param {string} path  Below `system`.
   * @param {HTMLElement} target  The button, with `data-by`.
   * @param {() => object} [limits]  Asked when it is its turn.
   */
  _step(path, target, limits = () => ({})) {
    if (isOff(target)) return;
    const by = Number(target.dataset.by);
    this._change(() => {
      const value = read(this.actor.system._source, path);
      const next = stepped(value, by, limits());
      return next === value ? null : { [`system.${path}`]: next };
    });
  }

  /** @inheritDoc */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    if ("name" in data && !data.name.trim()) {
      delete data.name;
      form.elements.name.value = this.actor.name;
    }
    return data;
  }

  static #toggleEditing() {
    this.#isEditing = !this.#isEditing;
    this._redraw();
  }

  static #editPortrait() {
    if (!this.isEditable) return null;
    const callback = (img) => this.actor.update({ img });
    const { implementation: FilePicker } = foundry.applications.apps.FilePicker;
    return new FilePicker({ current: this.actor._source.img, type: "image", callback, document: this.actor }).browse();
  }

  static async #changeSide(_event, target) {
    const { actor } = this;
    const side = target.dataset.value;
    if (!game.user.isGM || side === sideOnSheet(actor)) return;
    const answer = await request("changeSide", { actor: actor.uuid, side });
    if (answer && answer.side !== side)
      ui.notifications.warn("ANIMAPRIME.Sheet.Side.Held", { localize: true, console: false });
  }
}
