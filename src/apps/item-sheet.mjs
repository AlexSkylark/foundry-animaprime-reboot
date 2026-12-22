/**
 * The windows of items: CardSheet for the seven types of card, TraitSheet for traits and resistances. Which fields there are
 * is in item-fields.mjs, what is typed and not stored yet in item-draft.mjs, the recommended cost in card-cost.mjs.
 *
 * Who may change what: the item of an actor goes by the padlock of its sheet, as the sheet does (visual-identity.md, G11);
 * all others go by Foundry's permissions. That is `isEditable`. Who may not change it gets no fields, and storing asks again.
 *
 * Nothing is stored while one types: a window has Save and Cancel. The fields are drawn once and filled by `#fill`; the
 * card, the cost and the rest are drawn again from what is typed.
 */
import { ACTION_TYPES, templatePath } from "../config/constants.mjs";
import { actionCard, loadComponents } from "./components.mjs";
import { DrawsChanges } from "./draw-changes.mjs";
import { Draft, read, textOf } from "./item-draft.mjs";
import { faceView, factsOf, fieldRows, nextGain } from "./item-fields.mjs";
import { openWindow } from "./windows.mjs";

const { DialogV2, HandlebarsApplicationMixin } = foundry.applications.api;

const KEY = "ANIMAPRIME.Item.";
const COSTING = "system.costing";
const FACES = [1, 2, 3, 4, 5, 6].map((face) => `system.gain.r${face}`);
/** Longer than this, what somebody else wrote meanwhile is not repeated below the field. */
const SHORT = 80;

const say = (key, data) => game.i18n.localize(key, data);
const word = (key, data) => say(KEY + key, data);
const part = (name) => ({ template: templatePath(`items/${name}.hbs`) });

class ItemWindow extends DrawsChanges(HandlebarsApplicationMixin(foundry.applications.sheets.ItemSheetV2)) {
  static DEFAULT_OPTIONS = {
    classes: ["animaprime", "ap-window", "office", "item-sheet"],
    window: { resizable: true, contentClasses: ["ap-on-plain"] },
    // Somebody with less would read every number.
    viewPermission: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
    form: { handler: ItemWindow.#submit },
    actions: {
      cancel: ItemWindow.#cancel,
      editIcon: ItemWindow.#editIcon,
      turnFace: ItemWindow.#turnFace,
      takeStored: ItemWindow.#takeStored,
      openCost: ItemWindow.#openCost,
      loadCost: ItemWindow.#loadCost,
      useCost: ItemWindow.#useCost,
      correctLine: ItemWindow.#correctLine,
      addLine: ItemWindow.#addLine,
      removeLine: ItemWindow.#removeLine,
    },
  };

  #draft = new Draft(
    (path) => read(this.document._source, path),
    (path) => this.#fieldAt(path),
  );

  /** card-cost.mjs, once it is there. */
  #cost = null;
  #hasNoCost = false;
  /** Of the cost: the lines being corrected, and numbers that make no sense, by the name of their control. */
  #open = new Set();
  #wrong = new Map();

  #isSaving = false;
  #isAsking = false;
  #isDrawing = false;

  constructor(options) {
    super(options);
    this.tabGroups.primary = "card";
  }

  get isCard() {
    return ACTION_TYPES.includes(this.document.type);
  }

  /** @inheritDoc */
  get isEditable() {
    // Goals have no padlock.
    return super.isEditable && (game.user.isGM || this.document.parent?.system.enableEdit !== false);
  }

  get #hasTyped() {
    return this.#draft.isDirty || this.#wrong.size > 0;
  }

  /* -------------------------------------------- */
  /*  Drawing                                     */
  /* -------------------------------------------- */

  /** What only the Gamemaster sees is not there at all for anybody else. @inheritDoc */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    if (!game.user.isGM) for (const id of ["tabs", "summary", "script", "cost"]) delete parts[id];
    return parts;
  }

  /** @inheritDoc */
  _describeParts() {
    const { document, isCard, isEditable: canEdit } = this;
    const { type, _source: stored } = document;
    const { isGM } = game.user;
    const { name, img, system } = canEdit ? this.#draft.applied(stored) : stored;
    // Marks that nobody can change here, or not now.
    const marks = [
      ...(system.basicManeuver ? ["IsBasicManeuver"] : []),
      ...(system.raisesFallen && !canEdit ? ["Field.raisesFallen"] : []),
    ];
    return {
      layout: { isCard, isGM },
      head: { name, img, type, canEdit, typeLabel: say(`TYPES.Item.${type}`) },
      fields: {
        ...{ id: this.id, canEdit, marks: isGM ? marks.map((key) => word(key)) : [] },
        ...(canEdit
          ? { rows: fieldRows((path) => this.#fieldAt(path), isGM, say) }
          : { facts: factsOf(type, system, say) }),
      },
      foot: { canEdit, info: this.#info(canEdit), save: word(isCard ? "SaveCard" : "Save") },
      ...(isCard && { preview: { canEdit, card: actionCard({ name, img, type, system }, say) } }),
      ...(isCard && isGM && this.#describeForGM(type, system, canEdit)),
    };
  }

  /** The field of the model. Undefined for what the model does not have. */
  #fieldAt(path) {
    const { schema, system } = this.document;
    return path.startsWith("system.") ? system.schema.getField(path.slice("system.".length)) : schema.getField(path);
  }

  #describeForGM(type, system, canEdit) {
    const { actor } = this.document;
    const old = ["scriptValidations", "scriptBeforeResolve", "scriptAfterResolve"];
    const owner = actor?.type === "adversity" ? { category: actor.system.category } : null;
    const view = { canEdit, canKeep: Boolean(this.#fieldAt(COSTING)), open: this.#open, wrong: this.#wrong };
    const missing = { isMissing: true, hasFailed: this.#hasNoCost };
    return {
      tabs: ["card", "script", "cost"].map((id) => ({ id, label: word(`Tab.${id}`) })),
      script: { hasOld: old.some((key) => system[key]) },
      ...(this.#cost?.costView({ type, system }, owner, view, say) ?? { summary: missing, cost: missing }),
    };
  }

  /** The line at the foot. */
  #info(canEdit) {
    if (canEdit) return this.#hasTyped ? word("NotSaved") : "";
    if (this.#hasTyped) return word("LockedMeanwhile");
    const { parent, isOwner } = this.document;
    return isOwner && !game.user.isGM && parent?.system.enableEdit === false
      ? say("ANIMAPRIME.Sheet.Lock.IsClosed")
      : "";
  }

  /** @inheritDoc */
  async _preparePartContext(id, context, options) {
    const content = await super._preparePartContext(id, context, options);
    if (id !== "tabs") return content;
    const { primary: open } = this.tabGroups;
    return { group: "primary", tabs: content.map((tab) => ({ ...tab, isActive: tab.id === open })) };
  }

  /** @inheritDoc */
  async _preFirstRender(context, options) {
    await super._preFirstRender(context, options);
    await loadComponents();
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.element.addEventListener("input", (event) => this.#onInput(event));
    this.element.addEventListener("change", (event) => this.#onChange(event));
    // The padlock is the actor's: this window is drawn again when that changes.
    const { parent } = this.document;
    if (parent) parent.apps[this.id] = this;
    if (this.isCard && game.user.isGM && !this.#cost) ItemWindow.#loadCost.call(this);
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    const { isEditable } = this;
    this.element.classList.toggle("item-sheet--read", !isEditable);
    if (!isEditable) return;
    this._toggleDisabled(false);
    this.#fill();
  }

  /** Whoever may only read still changes the tab. @inheritDoc */
  _toggleDisabled(disabled) {
    super._toggleDisabled(disabled);
    const reading = '[data-action="tab"], [data-action="openCost"], [data-action="loadCost"]';
    for (const button of this.element.querySelectorAll(reading)) button.disabled = false;
  }

  /** Soon, and once: not within the event of a control, as the browser moves the keyboard focus only after it. */
  #drawSoon() {
    if (this.#isDrawing) return;
    this.#isDrawing = true;
    this.element.ownerDocument.defaultView.requestAnimationFrame(() => {
      this.#isDrawing = false;
      if (this.rendered) this.render();
    });
  }

  /** Writes what is typed or stored into the fields. A field that says it already is left alone, with its cursor. */
  #fill() {
    for (const box of this.element.querySelectorAll("[data-field]")) {
      const { field: path } = box.dataset;
      const paths = path === "system.gain" ? FACES : [path];
      const states = paths.map((one) => this.#draft.state(one));
      if (path === "system.gain") this.#fillFaces(box, states);
      else fillControl(box, states[0]);

      const problem = states[0].problem;
      const told = box.querySelector(".office__problem");
      write(told, problem ? word(`Wrong.${problem.key}`, problem.data) : "");
      const theirs = box.querySelector(".office__theirs");
      theirs.hidden = !states.some(({ isOverwriting }) => isOverwriting);
      write(theirs.firstElementChild, theirs.hidden ? "" : theirsText(box, states[0].stored));
    }
  }

  #fillFaces(box, states) {
    box.querySelectorAll("[data-face]").forEach((button, i) => {
      const { gain, text, label } = faceView(i + 1, states[i].typed, say);
      const [sign, name] = button.querySelector(".item-sheet__gain").children;
      button.dataset.gain = gain;
      button.ariaLabel = label;
      sign.dataset.sign = gain;
      write(name, text);
    });
  }

  /* -------------------------------------------- */
  /*  Typing                                      */
  /* -------------------------------------------- */

  #onInput({ target }) {
    const box = target.closest("[data-field]");
    if (!box || !this.isEditable) return;
    const { field } = box.dataset;
    const ticked = () => [...box.querySelectorAll("input:checked")].map(({ value }) => value);
    const typed = "several" in box.dataset ? ticked() : target.type === "checkbox" ? target.checked : target.value;
    this.#draft.type(field, typed);
    this.#drawSoon();
  }

  #onChange({ target }) {
    if (!this.isEditable) return;
    const box = target.closest("[data-field]");
    if (box) this.#draft.tell(box.dataset.field);
    else if (target.closest("[data-costing]")) {
      const { name, type } = target;
      const typed = type === "checkbox" ? target.checked : target.value;
      const costing = this.#cost.changeCosting(this.#costing, name, typed);
      if (costing) {
        this.#wrong.delete(name);
        this.#draft.type(COSTING, costing);
      } else this.#wrong.set(name, typed);
    }
    this.#drawSoon();
  }

  static #turnFace(_event, target) {
    if (!this.isEditable) return;
    const path = `system.gain.r${target.dataset.face}`;
    this.#draft.type(path, nextGain(this.#draft.typed(path)));
    this.#drawSoon();
  }

  /** What somebody else has stored meanwhile, instead of what is typed. */
  static #takeStored(_event, target) {
    const box = target.closest("[data-field]");
    const { field } = box.dataset;
    for (const path of field === "system.gain" ? FACES : [field]) this.#draft.forget(path);
    box.querySelector("input, textarea, select, button")?.focus();
    this.#drawSoon();
  }

  static #editIcon() {
    if (!this.isEditable) return null;
    const callback = (img) => {
      this.#draft.type("img", img);
      if (this.rendered) this.#drawSoon();
    };
    const { implementation: FilePicker } = foundry.applications.apps.FilePicker;
    const current = this.#draft.typed("img");
    return new FilePicker({ current, type: "image", callback, document: this.document }).browse();
  }

  /* -------------------------------------------- */
  /*  The recommended cost                        */
  /* -------------------------------------------- */

  get #costing() {
    return this.#draft.typed(COSTING);
  }

  static async #loadCost() {
    this.#hasNoCost = false;
    // Its looks are those of this window.
    this.#cost = await openWindow("card-cost", "office");
    this.#hasNoCost = !this.#cost;
    if (this.rendered) await this.render();
  }

  static #openCost() {
    this.changeTab("cost", "primary");
    this.element.querySelector('.tabs [data-tab="cost"]')?.focus();
  }

  static #useCost(_event, target) {
    if (!this.isEditable) return;
    this.#draft.type("system.cost", target.dataset.cost);
    this.#drawSoon();
  }

  static #correctLine(_event, target) {
    const { line } = target.dataset;
    if (!this.#open.delete(line)) this.#open.add(line);
    this.#drawSoon();
  }

  static #addLine() {
    if (!this.isEditable) return;
    this.#draft.type(COSTING, this.#cost.addLine(this.#costing));
    this.#drawSoon();
  }

  static #removeLine(_event, target) {
    if (!this.isEditable) return;
    this.#draft.type(COSTING, this.#cost.removeLine(this.#costing, target.dataset.line));
    // The others move up.
    this.#wrong.clear();
    this.element.querySelector('[data-action="addLine"]')?.focus();
    this.#drawSoon();
  }

  /* -------------------------------------------- */
  /*  Storing and closing                         */
  /* -------------------------------------------- */

  /**
   * Sorting an item in a list asks its open window to store the new place (`updateData`): then that is stored, and what is
   * typed stays typed.
   */
  static async #submit(_event, _form, _formData, { updateData } = {}) {
    if (!this.isEditable) return;
    if (updateData) await this.document.update(updateData);
    else await this.#save();
  }

  async #save() {
    if (this.#isSaving) return;
    const draft = this.#draft;
    const [wrong] = draft.wrong;
    if (wrong || this.#wrong.size) {
      for (const path of draft.wrong) draft.tell(path);
      await this.#showProblem(wrong);
      return;
    }
    this.#isSaving = true;
    try {
      if (draft.isDirty) await this.document.update(draft.changes());
    } finally {
      this.#isSaving = false;
    }
    // A module may refuse a change without a word.
    if (draft.isDirty) ui.notifications.warn(`${KEY}Refused`, { localize: true });
    else await this.close();
  }

  /** @param {string} [path]  Of a field. Without one, it is a number in the tab for the cost. */
  async #showProblem(path) {
    if (this.isCard && game.user.isGM) this.changeTab(path ? "card" : "cost", "primary");
    await this.render();
    const place = path ? `[data-field="${path}"] [name]` : '[data-costing] [aria-invalid="true"]';
    this.element.querySelector(place)?.focus();
  }

  static #cancel() {
    this.#forget();
    return this.close();
  }

  #forget() {
    this.#draft.clear();
    this.#wrong.clear();
    this.#open.clear();
  }

  /** Asks when something typed would be lost, but not when the item is gone or the browser window it stood in. */
  async close(options = {}) {
    const isGone = options.renderContext?.startsWith("delete") || !this.element?.ownerDocument.defaultView;
    if (this.rendered && this.#hasTyped && !isGone && !(await this.#mayForget())) return this;
    return super.close(options);
  }

  async #mayForget() {
    if (this.#isAsking) return false;
    this.#isAsking = true;
    try {
      const { escapeHTML } = foundry.utils;
      return await DialogV2.confirm({
        window: { title: `${KEY}Forget.Title` },
        content: `<p>${escapeHTML(word("Forget.Text", { name: this.document.name }))}</p>`,
        yes: { label: `${KEY}Forget.Yes` },
        no: { label: `${KEY}Forget.No` },
      });
    } finally {
      this.#isAsking = false;
    }
  }

  /** The same window is used when it is opened again. @inheritDoc */
  _onClose(options) {
    super._onClose(options);
    const { parent } = this.document;
    if (parent) delete parent.apps[this.id];
    this.#forget();
    this.#isDrawing = false;
    this.tabGroups.primary = "card";
  }
}

export class CardSheet extends ItemWindow {
  /** The build may rename classes, and Foundry makes ids and the names of hooks from this. */
  static name = "CardSheet";

  static DEFAULT_OPTIONS = { position: { width: 860, height: 720 } };

  static PARTS = {
    layout: { ...part("layout"), root: true },
    head: part("head"),
    tabs: { template: templatePath("components/tabs.hbs") },
    fields: part("fields"),
    preview: part("preview"),
    summary: part("summary"),
    script: part("script"),
    cost: part("cost"),
    foot: part("foot"),
  };
}

export class TraitSheet extends ItemWindow {
  static name = "TraitSheet";

  static DEFAULT_OPTIONS = { position: { width: 360 } };

  static PARTS = {
    layout: { ...part("layout"), root: true },
    head: part("head"),
    fields: part("fields"),
    foot: part("foot"),
  };
}

/* -------------------------------------------- */

/** Only when it says something else, so that nothing is spoken twice. */
function write(element, text) {
  if (element.textContent !== text) element.textContent = text;
  element.hidden = !text;
}

function fillControl(box, { typed, problem }) {
  const controls = box.querySelectorAll("input, textarea, select");
  if ("several" in box.dataset) for (const tick of controls) tick.checked = typed.includes(tick.value);
  else {
    const [control] = controls;
    if (control.type === "checkbox") control.checked = typed;
    else if (control.value !== textOf(typed)) control.value = textOf(typed);
    control.ariaInvalid = problem ? "true" : null;
  }
}

/** What somebody else has made of a field, when it can be said in a few words. */
function theirsText(box, stored) {
  const { options } = box.querySelector("select") ?? {};
  const value = options ? [...options].find((option) => option.value === stored)?.text : stored;
  const isText = typeof value === "string" || typeof value === "number";
  return isText && textOf(value).length <= SHORT
    ? word("Theirs.Value", { value: textOf(value) || word("Theirs.Nothing") })
    : word("Theirs.Other");
}
