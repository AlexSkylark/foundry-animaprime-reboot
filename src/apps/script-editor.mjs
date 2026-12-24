/**
 * The visual script editor (ADR-0005), for the GM: the blocks there are, the script, and what it says in words. A part that
 * stands in any element, now in the tab of item-sheet.mjs, which loads this file for a GM alone: it is given a script and
 * tells of each change. Storing it is up to whoever holds it.
 *
 *     const { ScriptEditor } = await openWindow("script-editor");
 *     const editor = new ScriptEditor({ script, card: { actionType, fires }, onChange: () => this.render() });
 *     await editor.mount(host);
 *     await editor.receive(storedNow);   // whenever the card was updated
 *     if (!editor.hasConflict) await store(editor.send());
 */
import { SYSTEM_ID, templatePath } from "../config/constants.mjs";
import { emptyScript } from "../scripting/registry.mjs";
import { validateScript } from "../scripting/validate.mjs";
import { findWarnings } from "../scripting/warnings.mjs";
import { isOff } from "./components.mjs";
import { morph, tidy } from "./morph.mjs";
import { watchPress } from "./press.mjs";
import { ScriptDraft, isSame, placeAfter } from "./script-draft.mjs";
import { loadExamples } from "./script-examples.mjs";
import {
  asList,
  entryOf,
  fieldAt,
  insert,
  isWithin,
  move,
  nearest,
  newBlock,
  placeOf,
  put,
  read,
  remove,
  repair,
  retype,
  spotAt,
  step,
  wanted,
  whyNot,
  write,
} from "./script-tree.mjs";
import {
  asideView,
  changedBlocks,
  examplesView,
  isReadable,
  paletteView,
  pathText,
  placeName,
  scriptView,
  slotsFor,
  targetOf,
} from "./script-view.mjs";

/** @typedef {import("./script-tree.mjs").Path} Path */

const KEY = "ANIMAPRIME.ScriptEditor.";
const say = (key, data) => game.i18n.localize(key, data);
const word = (key, data) => say(KEY + key, data);

const PARTS = ["notice", "palette", "script", "aside", "status"];
const TEMPLATES = Object.fromEntries(
  ["layout", ...PARTS, "problem", "list", "block", "parts", "select"].map((name) => [
    `ap-script-${name}`,
    templatePath(`scripts/${name}.hbs`),
  ]),
);

/** For `openWindow`: with these there is an editor. */
export const prepare = () => foundry.applications.handlebars.loadTemplates(TEMPLATES);

/** What of the draft says whether there is a step back or forth. */
const STEPS = { undo: "canUndo", redo: "canRedo" };
const WAYS = { ArrowUp: "up", ArrowDown: "down", ArrowRight: "in", ArrowLeft: "out" };

/**
 * Shared by all editors of this client, so that a block can go from one card to another. Nothing changes a script in place,
 * so the same block may be in several.
 */
let copied = null;
/**
 * What is being dragged: a block of a script, or the id of a new one.
 * @type {{ node: object|null, id?: string, from: Path|null, editor: ScriptEditor }|null}
 */
let dragged = null;

export class ScriptEditor {
  #draft;
  #card;
  #canEdit;
  #onChange;

  /** Null until it is mounted. */
  #root = null;
  #drawing = Promise.resolve();
  /** See press.mjs. */
  #afterPress;
  /** What each part was last drawn from. */
  #drawn = new Map();
  /** The last drawing of the script, which is much and seldom changes. */
  #scriptView = { of: null };

  /** Where the last press of "next problem" went. The focus was on that button by then. */
  #visited = null;

  /** The chosen block, or the list that was asked to take the next one. @type {Path} */
  #at;
  /** Kind and id of the entry the focus is in. */
  #about = null;
  #tab = "blocks";
  #query = "";
  #examples = null;
  /** Said once. */
  #message = "";

  /**
   * @param {object} options
   * @param {object} options.script          As it is stored. Never changed.
   * @param {import("./script-tree.mjs").Card} options.card
   * @param {boolean} [options.canEdit]
   * @param {() => void} [options.onChange]  After every change of the script, and when a conflict comes or goes.
   */
  constructor({ script, card, canEdit = true, onChange = () => {} }) {
    this.#draft = new ScriptDraft(script);
    this.#card = card;
    this.#canEdit = canEdit;
    this.#onChange = onChange;
    this.#at = [slotsFor(this.script, card).at(-1)?.id ?? "after"];
  }

  /* -------------------------------------------- */
  /*  For whoever holds it                        */
  /* -------------------------------------------- */

  /** As it is now, with whatever is wrong in it. */
  get script() {
    return this.#draft.script;
  }

  get isChanged() {
    return this.#draft.isChanged;
  }

  /** The stored script was changed elsewhere and the GM has not chosen yet. Do not store before. */
  get hasConflict() {
    return this.#draft.conflict !== null;
  }

  /** A script with a problem may be stored, but the card cannot be used. */
  get problems() {
    return validateScript(this.script, this.#card);
  }

  /** The script to be stored now. */
  send() {
    return this.#draft.send();
  }

  /** Tells what is stored now. Never loses what was changed here. */
  async receive(script) {
    if (this.#draft.isNews(script)) this.finishTyping();
    const before = this.hasConflict;
    const old = this.script;
    const answer = this.#draft.receive(script);
    if (answer === "same" && before === this.hasConflict) return;
    if (answer === "taken") this.#message = word("Taken");
    await this.#settleAfter(old);
  }

  /**
   * Takes in what stands in a field that somebody is still typing in: the browser tells of it only when they leave it. A
   * drawing matches fields by their place, so by then the field may belong to another block.
   */
  finishTyping() {
    const field = this.#root?.ownerDocument.activeElement;
    if (!field?.matches("input, textarea") || !this.#part("script").contains(field)) return;
    if (field.value !== field.defaultValue) this.#onChanged(field);
  }

  set canEdit(canEdit) {
    if (canEdit === this.#canEdit) return;
    this.#canEdit = canEdit;
    this.#drawAnew();
  }

  /** Set it when the card has changed: what fits is another matter then, and what is there may have a problem. */
  set card(card) {
    if (isSame(card, this.#card)) return;
    this.#card = card;
    this.#drawAnew();
  }

  #drawAnew() {
    this.#scriptView = { of: null };
    this.#draw();
  }

  /** @param {HTMLElement} guest  Of whoever holds the editor: stands at the top of the column at the right. */
  receiveGuest(guest) {
    const place = this.#root.querySelector("[data-guest]");
    if (!place.contains(guest)) place.replaceChildren(guest);
  }

  /** @param {HTMLElement} host  Gets the editor as its only content. Nothing happens when it stands there already. */
  async mount(host) {
    if (this.#root && host.contains(this.#root)) return;
    if (!this.#root) {
      this.#root = await this.#build("layout", {});
      this.#afterPress = watchPress(this.#root);
      this.#listen();
    }
    host.replaceChildren(this.#root);
    await this.#draw();
  }

  /* -------------------------------------------- */
  /*  Drawing                                     */
  /* -------------------------------------------- */

  async #build(name, context) {
    const { renderTemplate } = foundry.applications.handlebars;
    return tidy(foundry.utils.parseHTML(await renderTemplate(`ap-script-${name}`, context)));
  }

  #all(selector) {
    return [...this.#root.querySelectorAll(selector)];
  }

  #placeOf(path) {
    return placeOf(this.script, path, this.#card);
  }

  #part(name) {
    return this.#root.querySelector(`[data-part="${name}"]`);
  }

  /** One after another, each as things are when it is its turn. Only what says something else is drawn. */
  #draw() {
    const released = () => new Promise((go) => this.#afterPress(go));
    if (this.#root)
      this.#drawing = this.#drawing
        .catch(() => {})
        .then(released)
        .then(() => this.#drawNow());
    return this.#drawing;
  }

  async #drawNow() {
    const views = this.#describe();
    const root = this.#root;
    const hasFocus = () => root.contains(root.ownerDocument.activeElement);
    const hadFocus = hasFocus();
    for (const name of PARTS) {
      const view = views[name];
      const part = this.#part(name);
      const blocks = changedBlocks(this.#drawn.get(name), view);
      if (!blocks) {
        const next = await this.#build(name, view);
        if (part.firstElementChild) morph(part.firstElementChild, next);
        else part.append(next);
      } else if (blocks.length) {
        const there = new Map(this.#all(".script-block").map((each) => [each.dataset.path, each]));
        for (const block of blocks) morph(there.get(block.path), await this.#build("block", block));
      }
      this.#drawn.set(name, view);
    }
    // Typed and undone before it was drawn: the drawing is the same as the last one, but the field is not.
    for (const field of this.#all(".script-rows :is(input, textarea)"))
      if (field.value !== field.defaultValue && field !== root.ownerDocument.activeElement)
        field.value = field.defaultValue;
    this.#mark();
    // What had it is gone: without this the keyboard would start again from the top of the page.
    if (hadFocus && !hasFocus()) this.#focus(this.#at);
  }

  #describe() {
    const { script } = this;
    const about = { script, card: this.#card, canEdit: this.#canEdit };
    if (this.#scriptView.of !== script) {
      const wrong = this.problems.length;
      const count = wrong || findWarnings(script, this.#card).length;
      const kind = wrong ? "Problem" : "Warning";
      const told = { isFaulty: wrong > 0, told: word(count ? `${kind}s` : "NoProblem", { count }) };
      const next = count ? word(`Next${kind}`) : "";
      this.#scriptView = { of: script, view: scriptView(about, say), status: { ...told, next } };
    }
    const { view, status } = this.#scriptView;
    const canEdit = this.#canEdit;
    return {
      notice: { isConflict: this.hasConflict },
      palette: isReadable(script) ? this.#describePalette() : {},
      script: view,
      aside: asideView(
        { ...about, at: this.#at, about: this.#about, ways: this.#ways(), hasCopied: copied !== null },
        say,
      ),
      status: {
        ...{ ...status, message: this.#message, canEdit },
        ...{ canUndo: this.#draft.canUndo, canRedo: this.#draft.canRedo },
      },
    };
  }

  #describePalette() {
    const input = { script: this.script, card: this.#card, at: this.#at, query: this.#query };
    const isExamples = this.#tab === "examples";
    const view = isExamples ? examplesView(this.#examples ?? [], input, say) : paletteView(input, say);
    return { ...view, isExamples, query: this.#query, canEdit: this.#canEdit };
  }

  /** Where the chosen block can go. */
  #ways() {
    const block = this.#canEdit && this.#chosen;
    if (!block) return [];
    return Object.values(WAYS).filter((way) => {
      const spot = this.#stepOf(way);
      return spot && !whyNot(this.script, spot.list, [block], this.#card, this.#at);
    });
  }

  #stepOf(way) {
    const slots = slotsFor(this.script, this.#card).map(({ id }) => id);
    return step(this.script, this.#at, way, slots);
  }

  /** The chosen block; undefined when a list is. */
  get #chosen() {
    return typeof this.#at.at(-1) === "number" ? read(this.script, this.#at) : undefined;
  }

  /** Shows the chosen block, or the list, without drawing anything again. */
  #mark() {
    const at = pathText(this.#at);
    for (const each of this.#all(".script-block, .script-add"))
      each.toggleAttribute("data-chosen", each.dataset.path === at);
  }

  /** Puts the focus on what stands at a path: the handle of a block, the button of a list, or a control. */
  #focus(path) {
    const controls = this.#all(
      ":is(.script-grip, .script-add, .script-link, .script-select, .script-input)[data-path]",
    );
    const text = pathText(path);
    const found =
      controls.find((each) => each.dataset.path === text) ??
      controls.find((each) => isWithin(JSON.parse(each.dataset.path), path));
    found?.focus();
  }

  /* -------------------------------------------- */
  /*  Changing                                    */
  /* -------------------------------------------- */

  /**
   * @param {import("./script-tree.mjs").Changed} changed
   * @param {object} [more]
   * @param {Path} [more.at]          Chosen from now on.
   * @param {Path|null} [more.focus]  Null leaves the focus where it is.
   * @param {string} [more.message]
   */
  async #put({ script, path }, { at = path, focus = at, message = "" } = {}) {
    if (!this.#canEdit || !this.#draft.change(script, at)) return;
    this.#at = at;
    this.#about = null;
    this.#message = message;
    this.#onChange();
    await this.#draw();
    if (focus) this.#focus(focus);
  }

  /** After the script became another one as a whole. */
  async #settle(at = this.#at) {
    this.#at = nearest(this.script, at);
    this.#about = null;
    this.#onChange();
    await this.#draw();
  }

  /** After a script from elsewhere took the place of `old`. Nobody goes on typing in a block that is another one now. */
  #settleAfter(old) {
    const at = placeAfter(old, this.script, this.#at);
    const { activeElement } = this.#root?.ownerDocument ?? {};
    // Before the drawing, so that nothing is typed while it is made.
    if (at !== this.#at && this.#part("script").contains(activeElement)) this.#focus(at);
    return this.#settle(at);
  }

  /** Puts blocks at a spot, or says why not. */
  #insert(spot, blocks) {
    const { refused, ...changed } = put(this.script, spot, blocks, this.#card);
    return refused ? ui.notifications.warn(say(refused)) : this.#put(changed);
  }

  #move(from, spot) {
    const refused = whyNot(this.script, spot.list, [read(this.script, from)], this.#card, from);
    if (refused) return ui.notifications.warn(say(refused));
    const moved = move(this.script, from, spot);
    const place = placeName(moved.script, moved.path.slice(0, -1), say, this.#card);
    return this.#put(moved, { message: word("Moved", { place }) });
  }

  /** By `data-action` of what was pressed. */
  #actions = {
    showTab: async ({ tabId }) => {
      this.#tab = tabId;
      this.#query = "";
      await this.#draw();
      if (tabId !== "examples" || this.#examples) return null;
      this.#examples = await loadExamples(say);
      return this.#draw();
    },
    add: ({ block }) => {
      const spot = spotAt(this.script, targetOf(block, this.script, this.#at, this.#card));
      return this.#insert(spot, [newBlock(this.script, block, spot.list, this.#card)]);
    },
    addExample: ({ index }) => {
      const { script: example } = this.#examples[index];
      let next = this.script;
      let at = null;
      for (const slot of Object.keys(emptyScript())) {
        const blocks = asList(example[slot]);
        if (!blocks.length) continue;
        const refused = whyNot(next, [slot], blocks, this.#card);
        if (refused) return ui.notifications.warn(say(refused));
        const { script, path } = insert(next, spotAt(next, [slot]), blocks);
        next = script;
        at ??= path;
      }
      return this.#put({ script: next, path: at }, { message: word("ExampleAdded") });
    },
    addHere: ({ path }) => {
      this.#choose(path);
      this.#part("palette").querySelector("[data-change=search]")?.focus();
    },
    choose: ({ path }) => this.#choose(path),
    remove: ({ path = this.#at }) =>
      typeof path.at(-1) === "number" && this.#put(remove(this.script, path), { message: word("Removed") }),
    duplicate: () => this.#chosen && this.#insert(spotAt(this.script, this.#at), [this.#chosen]),
    copy: () => {
      if (!this.#chosen) return null;
      copied = this.#chosen;
      this.#message = word("Copied");
      return this.#draw();
    },
    paste: () => copied && this.#insert(spotAt(this.script, this.#at), [copied]),
    step: ({ way }) => {
      const spot = this.#chosen && this.#stepOf(way);
      return spot && this.#move(this.#at, spot);
    },
    undo: () => this.#go("undo"),
    redo: () => this.#go("redo"),
    repair: ({ path, reason }) =>
      this.#put(
        { script: repair(this.script, { path, reason }, this.#card), path: this.#at },
        { focus: nearest(this.script, path) },
      ),
    addField: ({ path }) => {
      const value = wanted(fieldAt(this.script, path), this.#placeOf(path));
      return this.#put({ script: write(this.script, path, value), path: this.#at }, { focus: path });
    },
    addItem: ({ path }) => {
      const field = fieldAt(this.script, path);
      const [item] = wanted({ ...field, initial: undefined }, this.#placeOf(path));
      const { script, path: focus } = insert(this.script, spotAt(this.script, path), [item]);
      return this.#put({ script, path: this.#at }, { focus });
    },
    drop: ({ path }) =>
      this.#put(
        { script: write(this.script, path, undefined), path: this.#at },
        { focus: typeof path.at(-1) === "number" ? path.with(-1, 0) : path },
      ),
    startAgain: () => this.#put({ script: emptyScript(), path: this.#at }),
    nextProblem: () => this.#nextProblem(),
    takeTheirs: () => {
      const old = this.script;
      this.#draft.takeTheirs();
      return this.#settleAfter(old);
    },
    keepMine: () => {
      this.#draft.keepMine();
      return this.#settle();
    },
  };

  async #go(way) {
    if (!this.#draft[STEPS[way]]) return;
    const { at } = this.#draft;
    this.#draft[way]();
    this.#message = word(way === "undo" ? "Undone" : "Redone");
    await this.#settle((way === "undo" ? at : this.#draft.at) ?? this.#at);
  }

  #choose(path, about = null) {
    if (pathText([this.#at, this.#about]) === pathText([path, about])) return null;
    if (pathText(this.#at) !== pathText(path)) this.#message = "";
    this.#at = path;
    this.#about = about;
    return this.#draw();
  }

  /** To the control that a problem or a warning is about, or else to the handle of its block. Both say the reason. */
  #nextProblem() {
    const controls = this.#all("[aria-description]:not(:disabled)");
    const found = this.#all(".script-problems > li").map((line) => {
      const holder = line.closest(".script-block, .script-slot") ?? this.#root;
      return (
        controls.find(({ dataset }) => dataset.path === line.dataset.at) ??
        holder.querySelector(":scope > .script-grip, :scope > .script-list > .script-add") ??
        this.#all(".script-grip, .script-add")[0]
      );
    });
    // As they are read: the lines of a block stand below all that is in it.
    const places = this.#all("[data-path]").filter((place) => found.includes(place));
    this.#visited = places[(places.indexOf(this.#visited) + 1) % places.length];
    this.#visited?.focus();
  }

  /* -------------------------------------------- */
  /*  Events                                      */
  /* -------------------------------------------- */

  /** Its events stay inside: whoever holds it has actions and a form of its own. */
  #listen() {
    const root = this.#root;
    const on = (name, handle) => root.addEventListener(name, handle);
    on("click", (event) => this.#onClick(event));
    on("change", (event) => {
      event.stopPropagation();
      this.#onChanged(event.target);
    });
    on("input", ({ target }) => {
      if (target.dataset.change !== "search") return;
      this.#query = target.value;
      this.#draw();
    });
    on("focusin", ({ target }) => this.#onFocus(target));
    on("keydown", (event) => {
      if (!this.#onKey(event)) return;
      event.preventDefault();
      event.stopPropagation();
    });
    on("dragstart", (event) => this.#onDragStart(event));
    on("dragover", (event) => this.#onDrag(event));
    on("dragleave", (event) => {
      if (!root.contains(event.relatedTarget)) this.#showDrop(null);
    });
    on("drop", (event) => this.#onDrop(event));
    on("dragend", () => {
      dragged = null;
      this.#showDrop(null);
    });
  }

  #act(target) {
    const { action, path, ...data } = target.dataset;
    // What was typed as this was pressed may have made something to undo, and is not drawn yet.
    if (isOff(target) && !(action in STEPS)) return;
    if (path) data.path = JSON.parse(path);
    this.#actions[action]?.(data);
  }

  #onClick(event) {
    const target = event.target.closest("[data-action]");
    if (target) {
      // Of a guest.
      if (!(target.dataset.action in this.#actions)) return;
      event.stopPropagation();
      this.#act(target);
    } else if (!event.target.closest("select, input, textarea")) {
      const block = event.target.closest(".script-block");
      if (block) this.#choose(JSON.parse(block.dataset.path));
    }
  }

  #onChanged({ dataset, value }) {
    const { change, kind } = dataset;
    if (change === "search" || !change) return;
    const path = JSON.parse(dataset.path);
    const { script } = this;
    const put = (next) => this.#put({ script: write(script, path, next), path: this.#at }, { focus: null });
    if (change === "number") put(value.trim() === "" ? null : Number(value));
    else if (change === "text") put(value);
    else if (value === "") return;
    else if (change === "choice") put(value);
    else {
      const old = read(script, path);
      if (entryOf(kind, old)?.id !== value) put(retype(old, kind, value, this.#placeOf(path)));
    }
  }

  /** What has the focus is chosen: the next block goes behind it. */
  #onFocus(target) {
    if (!this.#part("script").contains(target)) return;
    const holder = target.closest(".script-add") ?? target.closest(".script-block");
    if (!holder) return;
    const { about } = target.closest("[data-about]")?.dataset ?? {};
    this.#choose(JSON.parse(holder.dataset.path), about && !target.matches(".script-add") ? JSON.parse(about) : null);
  }

  /** @returns {boolean} whether the key was meant for the editor */
  #onKey({ key, target, shiftKey, altKey, ctrlKey, metaKey }) {
    const isCommand = ctrlKey || metaKey;
    const letter = isCommand && key.toLowerCase();
    const press = (action, data = {}) => {
      this.#actions[action](data);
      return true;
    };
    if (target.matches(".script-palette .script-input, .script-offer")) return this.#onPaletteKey(key, target);
    if (target.matches("input, textarea")) {
      // Never sends the form of whoever holds the editor.
      const isSent = key === "Enter" && target.matches("input");
      if (isSent) this.#onChanged(target);
      return isSent;
    }
    if (letter === "z") return press(shiftKey ? "redo" : "undo");
    if (letter === "y") return press("redo");
    const isGrip = target.matches(".script-grip");
    if (!isGrip && !target.matches(".script-add")) return false;
    if (letter === "v") return press("paste");
    if (WAYS[key] && !isCommand) return altKey ? press("step", { way: WAYS[key] }) : this.#walk(target, WAYS[key]);
    if (!isGrip) return false;
    if (letter === "c") return press("copy");
    if (letter === "x") return press("copy") && press("remove");
    if (letter === "d") return press("duplicate");
    if (key === "Delete" || key === "Backspace") return press("remove");
    if (key === "Enter") return press("addHere", { path: this.#at });
    return key === " ";
  }

  /** In the search and on the blocks below it. */
  #onPaletteKey(key, target) {
    const stops = this.#all(".script-palette .script-input, .script-offer");
    const at = stops.indexOf(target);
    const next = { ArrowDown: 1, ArrowUp: -1 }[key];
    if (next) stops[at + next]?.focus();
    else if (key === "Escape") this.#focus(this.#at);
    else if (key === "Enter" || (at && key === " ")) (at ? target : stops[1])?.click();
    else return false;
    return true;
  }

  /** From handle to handle, over the places where a block can be added too. */
  #walk(target, way) {
    const stops = this.#all(".script-grip, .script-add");
    const [list, block] = [target.closest(".script-list"), target.closest(".script-block")];
    if (way === "out") list.closest(".script-block")?.querySelector(".script-grip").focus();
    else if (way !== "in") stops[stops.indexOf(target) + (way === "up" ? -1 : 1)]?.focus();
    else if (target.matches(".script-grip"))
      block.querySelector(":scope .script-list :is(.script-grip, .script-add)")?.focus();
    return true;
  }

  /* -------------------------------------------- */
  /*  Dragging                                    */
  /* -------------------------------------------- */

  #onDragStart(event) {
    const target = event.target.closest?.('[draggable="true"]');
    if (!target || !this.#canEdit) return;
    event.stopPropagation();
    const { block, path } = target.dataset;
    const from = path ? JSON.parse(path) : null;
    dragged = { node: from && read(this.script, from), id: block, from, editor: this };
    // A type of our own: nothing else on the page can take it for a text.
    event.dataTransfer.setData(`application/x-${SYSTEM_ID}-block`, "");
    event.dataTransfer.effectAllowed = "copyMove";
    if (from) event.dataTransfer.setDragImage(target.parentElement, 0, 0);
  }

  /** The spot under the mouse, and whether the block is moved there or a copy of it is put there. */
  #target({ target, clientY, ctrlKey }) {
    const list =
      target.closest?.("[data-list]") ?? target.closest?.(".script-slot")?.querySelector("[data-list]") ?? null;
    if (!list || !dragged || !this.#canEdit) return null;
    const items = [...list.firstElementChild.children];
    const index = items.findIndex((item) => {
      const { top, height } = item.getBoundingClientRect();
      return clientY < top + height / 2;
    });
    const path = JSON.parse(list.dataset.list);
    const from = dragged.editor === this && !ctrlKey ? dragged.from : null;
    const spot = { list: path, index: index < 0 ? items.length : index };
    const blocks = [dragged.node ?? newBlock(this.script, dragged.id, path, this.#card)];
    const refused = whyNot(this.script, path, blocks, this.#card, from ?? undefined);
    return { spot, from, blocks, refused, mark: items[spot.index] ?? list.lastElementChild };
  }

  #onDrag(event) {
    const found = this.#target(event);
    const isFine = found && !found.refused;
    this.#showDrop(isFine ? found.mark : null);
    if (!isFine) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = found.from ? "move" : "copy";
  }

  #onDrop(event) {
    const found = this.#target(event);
    dragged = null;
    this.#showDrop(null);
    if (!found) return;
    event.preventDefault();
    event.stopPropagation();
    if (found.from) this.#move(found.from, found.spot);
    else this.#insert(found.spot, found.blocks);
  }

  #showDrop(mark) {
    for (const each of this.#all("[data-drop]")) if (each !== mark) each.removeAttribute("data-drop");
    mark?.setAttribute("data-drop", "");
  }
}
