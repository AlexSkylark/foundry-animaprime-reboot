/**
 * The sheet of a unit that fights, for whoever plays it: everything but the look, which parts there are and how they are
 * laid out. A sheet extends this, names its PARTS (the first is the layout, the others as in PART_CONTENT) and their
 * templates. What others see of the unit is brief-sheet.mjs; which of both somebody gets, actor-view.mjs.
 *
 * Who may do what (visual-identity.md, G11): the GM always changes everything, an owner only while the padlock is open.
 * That is `isEditable`, which Foundry asks as well before a drop or a form. Cards and rolls are any owner's.
 */
import { ACTION_TYPES, SYSTEM_ID, templatePath } from "../config/constants.mjs";
import { changeOf } from "../documents/once.mjs";
import { isSure } from "../documents/sure.mjs";
import { sideOnSheet } from "../documents/units.mjs";
import { ActorWindow, FIGHT_EVENTS, unitView } from "./actor-window.mjs";
import { cardCheck } from "./card-check.mjs";
import { say, tabStrip } from "./components.mjs";
import { request, tell } from "./request.mjs";
import { COUNTS, PART_CONTENT, POOLS, listOf } from "./unit-parts.mjs";
import { openWindow } from "./windows.mjs";

const sheetTemplate = (name) => templatePath(`sheets/${name}.hbs`);
const component = (name) => ({ template: templatePath(`components/${name}.hbs`) });

const plain = (names) => Object.fromEntries(names.map((name) => [name, { template: sheetTemplate(name) }]));
const cards = { template: sheetTemplate("cards"), scrollable: [""] };

/** The parts a sheet picks from. */
const parts = {
  ...plain(["portrait", "background", "rolls", "header", "passion", "chips"]),
  traits: { template: sheetTemplate("traits"), scrollable: [".unit-sheet__trait-list"] },
  resistances: { template: sheetTemplate("resistances"), scrollable: ["ul"] },
  ...Object.fromEntries(Object.keys(POOLS).map((pool) => [pool, component("pool")])),
  tabs: component("tabs"),
  own: cards,
  basic: cards,
};

/**
 * The PARTS of a sheet: its layout, `<type>-layout.hbs`, and what stands in it.
 * @param {string} type  Of the actor.
 * @param {string[]} names  Of the parts between those that every sheet begins and ends with.
 */
export const partsOf = (type, names) => ({
  layout: { template: sheetTemplate(`${type}-layout`), root: true },
  ...Object.fromEntries(["portrait", ...names, "chips", "tabs", "own", "basic"].map((name) => [name, parts[name]])),
});

/** Ids of the items in the same list, in the order in which one of them takes the place of this one. */
function neighboursOf(row) {
  const rows = [...row.parentElement.children];
  const at = rows.indexOf(row);
  return [...rows.slice(at + 1), ...rows.slice(0, at).reverse()].map(({ dataset }) => dataset.itemId);
}

/** The part that shows an item. */
const partOf = (item) => ({ skill: "traits", resistance: "resistances" })[item.type] ?? listOf(item);

export class UnitSheet extends ActorWindow {
  /** The build may rename classes, and Foundry makes the names of hooks from this. */
  static name = "UnitSheet";

  static DEFAULT_OPTIONS = {
    classes: ["unit-sheet"],
    position: { width: 1024, height: 744 },
    actions: {
      stepPool: UnitSheet.#stepPool,
      stepWound: UnitSheet.#stepWound,
      stepCount: UnitSheet.#stepCount,
      useCard: UnitSheet.#useCard,
      // A trait is an item like a card, and `useItem` knows what to do with either.
      rollTrait: UnitSheet.#useCard,
      rollUntrained: UnitSheet.#rollUntrained,
      rollLuck: UnitSheet.#rollLuck,
      openCard: UnitSheet.#editItem,
      editItem: UnitSheet.#editItem,
      deleteItem: UnitSheet.#deleteItem,
      addItem: UnitSheet.#addItem,
      restoreBasics: UnitSheet.#restoreBasics,
      toggleLock: UnitSheet.#toggleLock,
      chooseConditions: UnitSheet.#chooseConditions,
      toggleCondition: UnitSheet.#toggleCondition,
    },
  };

  static EVENTS = FIGHT_EVENTS;
  static PARTIALS = { "ap-sheet-tools": sheetTemplate("tools") };

  #isChoosingConditions = false;

  /** What is being asked or rolled, so that a second click does not ask twice: ids of items, and names of rolls. */
  #asking = new Set();

  /** Of the window, when the resistances were last counted. */
  #size = "";

  constructor(options) {
    super(options);
    const hasOwn = this.actor.items.some((item) => listOf(item) === "own");
    this.tabGroups.primary = hasOwn ? "own" : "basic";
  }

  /** @inheritDoc */
  get isEditable() {
    return super.isEditable && (game.user.isGM || this.actor.system.enableEdit);
  }

  /** With the padlock open there is no pencil. @inheritDoc */
  get isEditing() {
    return super.isEditing || (this.isEditable && this.actor.system.enableEdit);
  }

  /* -------------------------------------------- */
  /*  Drawing                                     */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _describeParts() {
    const { actor } = this;
    return this._describe(PART_CONTENT, {
      ...unitView(actor),
      items: actor.items.contents.toSorted((a, b) => a.sort - b.sort),
      refusalOf: cardCheck(actor),
      changedOf: changeOf,
      asking: this.#asking,
      isOwner: actor.isOwner,
      mayChange: this.isEditable,
      isEditing: this.isEditing,
      isGM: game.user.isGM,
      isChoosingConditions: this.#isChoosingConditions,
      side: sideOnSheet(actor),
      isInPack: Boolean(actor.pack),
    });
  }

  /** @inheritDoc */
  async _preparePartContext(id, context, options) {
    const content = await super._preparePartContext(id, context, options);
    const { primary: open } = this.tabGroups;
    if (id === "tabs") return tabStrip(content.map((tab) => ({ ...tab, isActive: tab.id === open })));
    return "list" in content ? { ...content, isActive: content.list === open } : content;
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
    if (!game.user.isGM || this.actor.pack) return;
    this._createContextMenu(() => this.#cardMenu(), ".unit-sheet__cards [data-item-id]", { fixed: true });
  }

  /** What a GM may do with a card besides using it. */
  #cardMenu() {
    const at = (target) => this.#itemOf(target);
    const open = async (item, name) => (await openWindow("change-card", "options-dialog"))?.[name](item);
    // Nobody uses a card that fires by itself, so none of its uses is the next one.
    return [
      {
        ...{ label: "ANIMAPRIME.Once.Change", icon: "fa-solid fa-wand-magic-sparkles" },
        visible: (target) => !at(target)?.system.fires,
        onClick: (_event, target) => open(at(target), "changeCard"),
      },
      {
        ...{ label: "ANIMAPRIME.Once.Undo", icon: "fa-solid fa-rotate-left" },
        visible: (target) => Boolean(changeOf(at(target))),
        onClick: (_event, target) => request("changeCard", { item: at(target).uuid, change: null }),
      },
      {
        ...{ label: "ANIMAPRIME.Once.Open", icon: "fa-solid fa-pen" },
        onClick: (event, target) => UnitSheet.#editItem.call(this, event, target),
      },
    ];
  }

  /** @inheritDoc */
  _onClose(options) {
    super._onClose(options);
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

  static #stepPool(_event, target) {
    const { path, max } = POOLS[target.dataset.pool];
    this._step(path, target, () => ({ most: this.actor.system._source[max] }));
  }

  static #stepWound(_event, target) {
    this._step("health.value", target, () => ({ most: this.actor.system.health.max }));
  }

  static #stepCount(_event, target) {
    const { path, least } = COUNTS[target.dataset.kind];
    this._step(path, target, () => ({ least }));
  }

  /* -------------------------------------------- */
  /*  Cards and rolls                             */
  /* -------------------------------------------- */

  /** One at a time for each `what`. Meanwhile its row is marked. */
  async #ask(what, target, play) {
    if (!this.actor.isOwner || this.#asking.has(what)) return;
    this.#asking.add(what);
    this.render();
    try {
      await play();
    } finally {
      this.#asking.delete(what);
      await this.render();
      this._focusAgain(target);
    }
  }

  #itemOf(target) {
    return this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
  }

  /** Also a card that is marked as not usable: then this says why, for those who see no tooltip. */
  static #useCard(_event, target) {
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

  /** The window of an item, in the browser window this sheet is in. */
  static #editItem(_event, target) {
    const { windowId } = this.window;
    return this.#itemOf(target)?.sheet.render({ force: true, ...(windowId && { window: { windowId } }) });
  }

  static async #deleteItem(_event, target) {
    if (!this.isEditable) return;
    const item = this.#itemOf(target);
    const nearby = neighboursOf(target.closest("[data-item-id]"));
    const isDeleted = item && (await (await openWindow("confirm-delete", "options-dialog"))?.confirmDelete(item));
    if (!isDeleted) return this._focusAgain(target);
    // Its button is gone with it, but only once the sheet has been drawn.
    await this.render();
    const next = nearby.find((id) => this.actor.items.has(id));
    const list = listOf(item);
    const rest = list === item.type ? `[data-action="addItem"][data-type="${list}"]` : ".tabs .active";
    return this._focus(next ? `[data-item-id="${next}"] [data-action="deleteItem"]` : rest);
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
    const mayRestore = await isSure({
      window: { title: "ANIMAPRIME.Sheet.Restore.Button" },
      content:
        (replaced.length ? word("Replaced", { name }) + list(replaced) : "") + word("Added", { name }) + list(added),
      yes: "ANIMAPRIME.Sheet.Restore.Yes",
    });
    if (mayRestore) await request("restoreBasics", { actor, replace: replaced.map(({ id }) => id) });
    this._focusAgain(target);
  }

  static #toggleLock() {
    if (!game.user.isGM) return null;
    return this.actor.update({ "system.enableEdit": !this.actor.system._source.enableEdit });
  }

  static #chooseConditions() {
    this.#isChoosingConditions = !this.#isChoosingConditions;
    this.render();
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
    if (!(partOf(item) in this.constructor.PARTS)) return tell("warn", { key: "ANIMAPRIME.Sheet.NoTraits" });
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
