/**
 * Cards on Foundry's hotbar: shortcuts in its slots, and above them the actions of the unit whose turn it is: its
 * basic ones in a second row, its own in a third. They stand inside Foundry's bar, so they move, fade and change size with it.
 */
import { SYSTEM_ID, templatePath } from "../config/constants.mjs";
import { changeOf } from "../documents/once.mjs";
import { distinctUnits, nameOf } from "../documents/units.mjs";
import { cardCheck } from "./card-check.mjs";
import { actionCard, say } from "./components.mjs";
import { DrawsChanges, changesOf, focusIn, selectorOf } from "./draw-changes.mjs";
import { tell } from "./request.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const warn = (key, data) => tell("warn", { key, data });

/** What is being asked or rolled, by uuid, so that a second click does not ask twice. */
const asking = new Set();

async function useOnce(item, options) {
  if (asking.has(item.uuid)) return;
  asking.add(item.uuid);
  try {
    await game[SYSTEM_ID].useItem(item, options);
  } finally {
    asking.delete(item.uuid);
  }
}

/* -------------------------------------------- */
/*  Shortcuts                                   */
/* -------------------------------------------- */

/** Why this user can do nothing with the item. */
function shortcutBlocker(item) {
  const { name } = item;
  if (!item.isOwner) return ["ANIMAPRIME.Hotbar.NotYours", { name }];
  if (item.type === "resistance") return ["ANIMAPRIME.Hotbar.Resistance", { name }];
  return null;
}

/** The same as a click on the card in the sheet. @param {Item|null} item */
export async function useShortcut(item) {
  if (!item) return warn("ANIMAPRIME.Hotbar.Gone");
  const blocker = shortcutBlocker(item);
  return blocker ? warn(...blocker) : useOnce(item);
}

/**
 * One macro for each card and user. It finds the card by its uuid, so it works on after the card was renamed. Its own name
 * and picture stay as they are, like those of every macro, until the card is dropped on the bar again.
 * @param {Item} item  Of an actor.
 * @param {number|string} slot
 */
export async function addShortcut(item, slot) {
  // Pressing the mouse on the card gave it the focus, and with the focus in a sheet the number keys do nothing.
  ui.hotbar.element?.ownerDocument.activeElement?.blur();
  const blocker = shortcutBlocker(item);
  if (blocker) return warn(...blocker);
  const command = `/card ${item.uuid}`;
  const look = { name: item.name, img: item.img };
  let macro = game.macros.find((one) => one.isAuthor && one.type === "chat" && one.command === command);
  if (macro) await macro.update(look);
  else macro = await foundry.documents.Macro.implementation.create({ ...look, type: "chat", command });
  return macro && game.user.assignHotbarMacro(macro, slot);
}

/* -------------------------------------------- */
/*  The rows of actions                         */
/* -------------------------------------------- */

/** The units that have the turn, in any fight. With turns in two fights, the one in the tracker comes first. */
function actingUnits() {
  // eslint-disable-next-line no-restricted-syntax -- all fights count, this only sorts them
  const { viewed } = game.combats;
  const fights = game.combats.contents.toSorted((a, b) => (b === viewed) - (a === viewed));
  return distinctUnits(fights.map(({ actingUnit }) => actingUnit));
}

/** A GM owns everything, and plays only what no player is there to play. */
function isForThisUser({ actor }) {
  if (!game.user.isGM) return actor.isOwner;
  return !game.users.some((user) => user.active && !user.isGM && actor.testUserPermission(user, "OWNER"));
}

/** What the card says, for the tooltip. The words on a card are anybody's, so they are escaped. */
function tipOf({ name, typeLabel, cells, lines }, reason) {
  const text = foundry.utils.escapeHTML;
  const labelled = (label, words) => (label ? `<b>${text(label)}</b> ${text(words)}` : text(words));
  const paragraphs = [
    reason && `<strong>${text(reason)}</strong>`,
    cells.map(({ title, value }) => `<span>${labelled(title, value)}</span>`).join(" · "),
    ...lines.map(({ label, text: words }) => labelled(label, words)),
  ];
  const body = paragraphs.filter(Boolean).map((paragraph) => `<p>${paragraph}</p>`);
  return `<h4>${text(name)}</h4><p>${text(typeLabel)}</p>${body.join("")}`;
}

/** @param {import("../documents/units.mjs").Unit|null} unit */
function rowsOf(unit) {
  if (!unit) return { rows: [] };
  const { actor } = unit;
  const refusalOf = cardCheck(actor);
  const cards = actor.items.contents
    .filter(({ isAction }) => isAction)
    .sort((a, b) => a.sort - b.sort)
    .map((item) => {
      const { id, name, img, type, system } = item;
      const refused = refusalOf(item);
      const reason = refused ? say(refused.key, refused.data) : "";
      const tip = tipOf(actionCard({ name, img, type, system, changed: changeOf(item) }, say), reason);
      return { id, img, isBasic: system.basic, label: reason ? `${name}. ${reason}` : name, isUsable: !refused, tip };
    });
  const row = (key, isBasic) => ({
    label: say(`ANIMAPRIME.Hotbar.${key}`, { name: nameOf(unit) }),
    cards: cards.filter((card) => card.isBasic === isBasic),
  });
  return { rows: [row("Own", false), row("Row", true)].filter(({ cards: { length } }) => length) };
}

/** Besides the changes of the acting unit itself, which tell it by `actor.apps`. */
const EVENTS = [
  ...changesOf("Combat", "Combatant"),
  // Another fight is looked at.
  "renderCombatTracker",
  // A player comes or goes, and the GM plays the unit instead.
  "userConnected",
];

export class HotbarRow extends DrawsChanges(HandlebarsApplicationMixin(ApplicationV2)) {
  /** The build may rename classes, and Foundry makes the names of hooks from this. */
  static name = "HotbarRow";

  static DEFAULT_OPTIONS = {
    id: "animaprime-hotbar-row",
    // It is one more entry in the list of Foundry's slots.
    tag: "li",
    classes: ["hotbar-row"],
    window: { frame: false, positioned: false },
    actions: { useCard: HotbarRow.#useCard },
  };

  static PARTS = { row: { template: templatePath("hotbar/row.hbs") } };

  /** Whose cards are shown. */
  #unit = null;

  /** Those who have the turn, shown or not: a change of owner shows or hides the row. */
  #watched = new Set();

  #redraw = () => this.render({ force: true });

  /** Stays for good. While nobody of this user has the turn, it is empty. */
  start() {
    for (const event of EVENTS) Hooks.on(event, this.#redraw);
    // Foundry replaces everything in its bar when it draws it.
    Hooks.on("renderHotbar", () => this.element && this._insertElement(this.element));
    return this.#redraw();
  }

  /** An actor that is deleted closes its windows. This one goes on without it. @override */
  async close() {
    return this.#redraw();
  }

  /** @override */
  async _insertElement(element) {
    ui.hotbar.element?.querySelector("#action-bar")?.prepend(element);
  }

  /** @inheritDoc */
  _attachFrameListeners() {
    super._attachFrameListeners();
    const { element } = this;
    // Foundry's slots do not take the focus from a click either. With it in here, the number keys would do nothing.
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("focusin", ({ target }) => {
      if (target.matches(":focus-visible")) game.tooltip.activate(target);
    });
    element.addEventListener("focusout", () => game.tooltip.deactivate());
  }

  /** @inheritDoc */
  _describeParts() {
    const units = actingUnits();
    this.#watch(new Set(units.map(({ actor }) => actor)));
    this.#unit = units.find(isForThisUser) ?? null;
    return { row: rowsOf(this.#unit) };
  }

  #watch(actors) {
    for (const actor of this.#watched.difference(actors)) delete actor.apps[this.id];
    for (const actor of actors) actor.apps[this.id] = this;
    this.#watched = actors;
  }

  /** @inheritDoc */
  _replaceHTML(result, content, options) {
    // The tooltip of a button that goes would stay.
    if (result.row && content.contains(game.tooltip.element)) game.tooltip.deactivate();
    super._replaceHTML(result, content, options);
  }

  /** Also a card that is marked as not usable: then this says why. A dialog takes the focus and drops it afterwards. */
  static async #useCard(_event, target) {
    const { actor, token } = this.#unit ?? {};
    const item = actor?.items.get(target.closest("[data-item-id]").dataset.itemId);
    if (!item) return;
    const { activeElement } = target.ownerDocument;
    game.tooltip.deactivate();
    await useOnce(item, { token: token ?? undefined });
    if (activeElement === target) focusIn(this.element, selectorOf(target));
  }
}

/** @type {HotbarRow|null} */
let row = null;

/** Shows the row whenever it is time, from now on. */
export function startRow() {
  if (row) return;
  row = new HotbarRow();
  row.start();
}
