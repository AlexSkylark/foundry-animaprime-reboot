/**
 * The sheet of a unit that fights: everything but the look, which parts there are and how they are laid out. A sheet
 * extends this, names its PARTS (the first is the layout, the others as in PART_CONTENT) and their templates.
 *
 * Who may do what (visual-identity.md, G11): the GM always changes everything, an owner only while the padlock is open.
 * That is `isEditable`, which Foundry asks as well before a drop or a form. Cards and rolls are any owner's.
 */
import { ACTION_TYPES, SYSTEM_ID, assetPath, templatePath } from "../config/constants.mjs";
import { conditionsOf } from "../data/actor-models.mjs";
import { actingUnitOf, isFallen } from "../documents/units.mjs";
import { CONDITIONS } from "../rules/conditions.mjs";
import { cardCheck } from "./card-check.mjs";
import { isOff, loadComponents } from "./components.mjs";
import { DrawsChanges, selectorOf } from "./draw-changes.mjs";
import { request } from "./request.mjs";
import { COUNTS, PART_CONTENT, POOLS, listOf, read, stepped } from "./unit-parts.mjs";
import { openWindow } from "./windows.mjs";

const { DialogV2, HandlebarsApplicationMixin } = foundry.applications.api;

const say = (key, data) => game.i18n.localize(key, data);
const sheetTemplate = (name) => templatePath(`sheets/${name}.hbs`);
const component = (name) => ({ template: templatePath(`components/${name}.hbs`) });

/** Where the reasons on the cards come from, besides the actor: whose turn it is and what was used. */
const FIGHT_EVENTS = ["Combat", "Combatant"].flatMap((name) =>
  ["create", "update", "delete"].map((event) => event + name),
);
const allConditions = CONDITIONS.map(({ id, icon }) => ({ id, icon: assetPath(`icons/${icon}`) }));

/** The parts a sheet picks from. */
export const parts = {
  layout: (name) => ({ template: sheetTemplate(name), root: true }),
  ...Object.fromEntries(
    ["portrait", "background", "rolls", "header", "passion", "chips"].map((name) => [
      name,
      { template: sheetTemplate(name) },
    ]),
  ),
  traits: { template: sheetTemplate("traits"), scrollable: [".unit-sheet__trait-list"] },
  resistances: { template: sheetTemplate("resistances"), scrollable: ["ul"] },
  ...Object.fromEntries(Object.keys(POOLS).map((pool) => [pool, component("pool")])),
  tabs: component("tabs"),
  own: { template: sheetTemplate("cards"), scrollable: [""] },
  basic: { template: sheetTemplate("cards"), scrollable: [""] },
};

export class UnitSheet extends DrawsChanges(HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2)) {
  /** The build may rename classes, and Foundry makes the names of hooks from this. */
  static name = "UnitSheet";

  static DEFAULT_OPTIONS = {
    classes: ["animaprime", "ap-window", "unit-sheet"],
    position: { width: 1024, height: 736 },
    window: { resizable: true, contentClasses: ["ap-on-dark"] },
    // Somebody with less would read every number. What others see is WP-033 (G26).
    viewPermission: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
    form: { submitOnChange: true },
    actions: {
      stepPool: UnitSheet.#stepPool,
      stepWound: UnitSheet.#stepWound,
      stepCount: UnitSheet.#stepCount,
      useCard: UnitSheet.#useCard,
      rollTrait: UnitSheet.#rollTrait,
      rollUntrained: UnitSheet.#rollUntrained,
      rollLuck: UnitSheet.#rollLuck,
      openCard: UnitSheet.#editItem,
      editItem: UnitSheet.#editItem,
      deleteItem: UnitSheet.#deleteItem,
      addItem: UnitSheet.#addItem,
      restoreBasics: UnitSheet.#restoreBasics,
      editPortrait: UnitSheet.#editPortrait,
      toggleLock: UnitSheet.#toggleLock,
      toggleEditing: UnitSheet.#toggleEditing,
      chooseConditions: UnitSheet.#chooseConditions,
      toggleCondition: UnitSheet.#toggleCondition,
    },
  };

  /** The GM has pressed the pencil: fields although the padlock is closed. */
  #isEditing = false;
  #isChoosingConditions = false;

  /** What is being asked or rolled, so that a second click does not ask twice: ids of items, and names of rolls. */
  #asking = new Set();

  /** Changes of numbers, one after another: each counts from what the one before has stored. */
  #changes = Promise.resolve();

  /** Of the window, when the resistances were last counted. */
  #size = "";

  #redraw = async () => {
    if (this.rendered) await this.render();
  };

  constructor(options) {
    super(options);
    const hasOwn = this.actor.items.some((item) => listOf(item) === "own");
    this.tabGroups.primary = hasOwn ? "own" : "basic";
  }

  /** @inheritDoc */
  get title() {
    return this.actor.name;
  }

  /** @inheritDoc */
  get isEditable() {
    return super.isEditable && (game.user.isGM || this.actor.system.enableEdit);
  }

  get isEditing() {
    return this.isEditable && (this.#isEditing || this.actor.system.enableEdit);
  }

  /* -------------------------------------------- */
  /*  Drawing                                     */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _describeParts() {
    const { actor } = this;
    const { system, name, img } = actor;
    const unit = actingUnitOf(actor);
    const view = {
      ...{ name, img, system, allConditions },
      stored: system._source,
      items: actor.items.contents.toSorted((a, b) => a.sort - b.sort),
      defense: system.effectiveDefense,
      isFallen: unit ? isFallen(unit) : system.isDefeated,
      conditions: conditionsOf(actor),
      refusalOf: cardCheck(actor),
      asking: this.#asking,
      isOwner: actor.isOwner,
      mayChange: this.isEditable,
      isEditing: this.isEditing,
      isGM: game.user.isGM,
      isChoosingConditions: this.isEditing && this.#isChoosingConditions,
    };
    const drawn = Object.keys(this.constructor.PARTS).filter((id) => id in PART_CONTENT);
    return Object.fromEntries(drawn.map((id) => [id, PART_CONTENT[id](view, say)]));
  }

  /** @inheritDoc */
  async _preparePartContext(id, context, options) {
    const content = await super._preparePartContext(id, context, options);
    const { primary: open } = this.tabGroups;
    if (id === "tabs") {
      const tabs = content.map((tab) => ({ ...tab, isActive: tab.id === open }));
      return { group: "primary", tabs, isCrowded: tabs.length > 3 };
    }
    return "list" in content ? { ...content, isActive: content.list === open } : content;
  }

  /** @inheritDoc */
  async _preFirstRender(context, options) {
    await super._preFirstRender(context, options);
    const tools = { "ap-sheet-tools": sheetTemplate("tools") };
    await Promise.all([loadComponents(), foundry.applications.handlebars.loadTemplates(tools)]);
  }

  /** @inheritDoc */
  async _renderFrame(options) {
    const frame = await super._renderFrame(options);
    const system = frame.ownerDocument.createElement("span");
    system.className = "ap-window__system";
    system.textContent = game.system.title;
    frame.querySelector(".window-title").before(system);
    return frame;
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    for (const event of FIGHT_EVENTS) Hooks.on(event, this.#redraw);
  }

  /** @inheritDoc */
  _onClose(options) {
    super._onClose(options);
    for (const event of FIGHT_EVENTS) Hooks.off(event, this.#redraw);
    this.#isEditing = false;
    this.#isChoosingConditions = false;
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if (this.isEditable) this._toggleDisabled(false);
    this.#countResistances();
    const list = this.#resistances;
    if (list) list.onscroll = () => this.#countResistances();
  }

  /** @inheritDoc */
  _onPosition(position) {
    super._onPosition(position);
    const { width, height } = position;
    const size = `${width} ${height}`;
    if (size === this.#size) return;
    this.#size = size;
    this.#countResistances();
  }

  get #resistances() {
    return this.element?.querySelector(".unit-sheet__resistances ul");
  }

  /** "1–4 of 6" beside the resistances, when not all of them are in view. */
  #countResistances() {
    const list = this.#resistances;
    if (!list) return;
    const { top, bottom } = list.getBoundingClientRect();
    // Half of a row is enough to read it.
    const isInView = (row) => {
      const box = row.getBoundingClientRect();
      const middle = (box.top + box.bottom) / 2;
      return middle > top && middle < bottom;
    };
    const rows = [...list.children];
    const from = rows.findIndex(isInView) + 1;
    const to = rows.findLastIndex(isInView) + 1;
    const isAll = !from || (from === 1 && to === rows.length);
    list.parentElement.querySelector(".unit-sheet__range").textContent = isAll
      ? ""
      : say("ANIMAPRIME.Sheet.Range", { from, to, count: rows.length });
  }

  /**
   * Foundry switches every control off when the sheet is not editable. Here the fields are not drawn then, and an owner
   * goes on using cards and rolls. Everybody else still changes the tab.
   * It switches them on again by drawing everything, and here a part that says the same is not drawn: see `_onRender`.
   * @inheritDoc
   */
  _toggleDisabled(disabled) {
    super._toggleDisabled(disabled && !this.actor.isOwner);
    for (const tab of this.element.querySelectorAll('.tabs [data-action="tab"]')) tab.disabled = false;
  }

  /* -------------------------------------------- */
  /*  Numbers                                     */
  /* -------------------------------------------- */

  /**
   * @param {string} path  Below `system`.
   * @param {HTMLElement} target  The button, with `data-by`.
   * @param {() => object} [limits]  Asked when it is its turn.
   */
  #step(path, target, limits = () => ({})) {
    if (isOff(target)) return;
    const by = Number(target.dataset.by);
    this.#changes = this.#changes
      .then(() => {
        if (!this.isEditable) return null;
        const value = read(this.actor.system._source, path);
        const next = stepped(value, by, limits());
        return next === value ? null : this.actor.update({ [`system.${path}`]: next });
      })
      .catch((error) => Hooks.onError("UnitSheet#step", error, { log: "error", notify: "error" }));
  }

  static #stepPool(_event, target) {
    const { path, max } = POOLS[target.dataset.pool];
    this.#step(path, target, () => ({ most: this.actor.system._source[max] }));
  }

  static #stepWound(_event, target) {
    this.#step("health.value", target, () => ({ most: this.actor.system.health.max }));
  }

  static #stepCount(_event, target) {
    const { path, least } = COUNTS[target.dataset.kind];
    this.#step(path, target, () => ({ least }));
  }

  /* -------------------------------------------- */
  /*  Cards and rolls                             */
  /* -------------------------------------------- */

  /**
   * One at a time for each `what`. Meanwhile its row is marked. A dialog takes the keyboard focus and drops it when it is
   * closed, so the button that opened it gets it back.
   */
  async #ask(what, target, play) {
    if (!this.actor.isOwner || this.#asking.has(what)) return;
    this.#asking.add(what);
    this.#redraw();
    try {
      await play();
    } finally {
      this.#asking.delete(what);
      await this.#redraw();
      this.#focusAgain(target);
    }
  }

  #focusAgain(target) {
    if (!this.rendered) return;
    const { activeElement, body } = this.element.ownerDocument;
    if (activeElement && activeElement !== body) return;
    this.element.querySelector(selectorOf(target))?.focus();
  }

  #itemOf(target) {
    return this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
  }

  /** Also a card that is marked as not usable: then this says why, for those who see no tooltip. */
  static #useCard(_event, target) {
    const item = this.#itemOf(target);
    return item && this.#ask(item.id, target, () => game[SYSTEM_ID].useItem(item));
  }

  static #rollTrait(_event, target) {
    const item = this.#itemOf(target);
    return item && this.#ask(item.id, target, () => game[SYSTEM_ID].useItem(item));
  }

  static #rollUntrained(_event, target) {
    return this.#ask("untrained", target, () => game[SYSTEM_ID].checkSkill(this.actor));
  }

  static #rollLuck(_event, target) {
    return this.#ask("luck", target, () => game[SYSTEM_ID].rollLuck(this.actor));
  }

  /* -------------------------------------------- */
  /*  Editing                                     */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    if ("name" in data && !data.name.trim()) {
      delete data.name;
      form.elements.name.value = this.actor.name;
    }
    return data;
  }

  /** The window of an item, in the browser window this sheet is in. */
  static #editItem(_event, target) {
    const { windowId } = this.window;
    return this.#itemOf(target)?.sheet.render({ force: true, ...(windowId && { window: { windowId } }) });
  }

  static async #deleteItem(_event, target) {
    if (!this.isEditable) return;
    const item = this.#itemOf(target);
    await (item && (await openWindow("confirm-delete", "options-dialog"))?.confirmDelete(item));
    this.#focusAgain(target);
  }

  /** Behind all others. */
  get #sortAtEnd() {
    return Math.max(0, ...this.actor.items.map(({ sort }) => sort)) + CONST.SORT_INTEGER_DENSITY;
  }

  static async #addItem(_event, target) {
    if (!this.isEditable) return;
    const { actor } = this;
    const { type, list } = target.dataset;
    const Item = foundry.documents.Item.implementation;
    const sort = this.#sortAtEnd;
    if (type) {
      await Item.create(
        { name: Item.defaultName({ type, parent: actor }), type, sort },
        { parent: actor, renderSheet: true },
      );
    } else {
      await Item.createDialog(
        { sort, system: { basic: list === "basic" } },
        { parent: actor },
        { types: [...ACTION_TYPES] },
      );
    }
  }

  static async #restoreBasics(_event, target) {
    const { uuid: actor, name } = this.actor;
    if (!this.isEditable) return;
    const found = await request("restoreBasics", { actor });
    if (!found) return;
    const list = (items) => {
      const ul = document.createElement("ul");
      ul.append(...items.map((item) => Object.assign(document.createElement("li"), { textContent: item.name })));
      return ul.outerHTML;
    };
    const { replaced, added } = found;
    const word = (key, data) => `<p>${foundry.utils.escapeHTML(say(`ANIMAPRIME.Sheet.Restore.${key}`, data))}</p>`;
    const isSure = await DialogV2.confirm({
      window: { title: "ANIMAPRIME.Sheet.Restore.Button" },
      content:
        (replaced.length ? word("Replaced", { name }) + list(replaced) : "") + word("Added", { name }) + list(added),
    });
    if (isSure) await request("restoreBasics", { actor, replace: replaced.map(({ id }) => id) });
    this.#focusAgain(target);
  }

  static #editPortrait() {
    if (!this.isEditable) return null;
    const callback = (img) => this.actor.update({ img });
    const { implementation: FilePicker } = foundry.applications.apps.FilePicker;
    return new FilePicker({ current: this.actor._source.img, type: "image", callback, document: this.actor }).browse();
  }

  static #toggleLock() {
    if (!game.user.isGM) return null;
    return this.actor.update({ "system.enableEdit": !this.actor.system._source.enableEdit });
  }

  static #toggleEditing() {
    this.#isEditing = !this.#isEditing;
    this.#redraw();
  }

  static #chooseConditions() {
    this.#isChoosingConditions = !this.#isChoosingConditions;
    this.#redraw();
  }

  static #toggleCondition(_event, target) {
    if (game.user.isGM) return this.actor.toggleStatusEffect(target.dataset.condition);
    return null;
  }

  /* -------------------------------------------- */
  /*  Dragging                                    */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _canDragStart(_selector) {
    return this.actor.isOwner;
  }

  /** @inheritDoc */
  async _onDropItem(event, item) {
    const { actor } = this;
    if (!this.isEditable) return null;
    if (item.parent?.uuid === actor.uuid) return super._onDropItem(event, item);
    // As Foundry does it, but behind the others, and in view.
    const keepId = !actor.items.has(item.id);
    const data = item.inCompendium ? game.items.fromCompendium(item, { clearFolder: true, keepId }) : item.toObject();
    const sort = this.#sortAtEnd;
    const created = await foundry.documents.Item.implementation.create({ ...data, sort }, { parent: actor, keepId });
    const list = created && listOf(created);
    if (list in this.constructor.PARTS) this.changeTab(list, "primary");
    return created ?? null;
  }

  /** Only within its list: elsewhere the new place could not be seen. @inheritDoc */
  _onSortItem(event, item) {
    const target = this.#itemOf(event.target);
    return target && listOf(target) === listOf(item) ? super._onSortItem(event, item) : undefined;
  }
}
