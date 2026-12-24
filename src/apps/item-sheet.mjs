/**
 * The windows of items: CardSheet for the seven types of card, TraitSheet for traits and resistances. Which fields there are
 * is in item-fields.mjs, what is typed and not stored yet in item-draft.mjs, the recommended cost in card-cost.mjs, the text
 * that the automation makes for the boxes of a card in card-text.mjs.
 *
 * Who may change what: the item of an actor goes by the padlock of its sheet, as the sheet does (visual-identity.md, G11);
 * all others go by Foundry's permissions. That is `isEditable`. Who may not change it gets no fields, and storing asks again.
 *
 * Nothing is stored while one types: a window has Save and Cancel. The fields are drawn once and filled by `#fill`; the
 * card, the cost and the rest are drawn again from what is typed.
 *
 * The script of a card is changed in the editor of script-editor.mjs, for a GM, loaded when its tab is first opened. It
 * keeps its page, its way back and what to do when the script is changed elsewhere; the draft here gets each of its scripts.
 */
import { ACTION_TYPES, templatePath } from "../config/constants.mjs";
import { trustedValue } from "../documents/trust.mjs";
import { UNTRAINED_DICE } from "../rules/skill.mjs";
import { actionCard, loadComponents, say } from "./components.mjs";
import { DrawsChanges } from "./draw-changes.mjs";
import { Draft, read, textOf } from "./item-draft.mjs";
import { faceView, factsOf, fieldRows, firesField, nextGain } from "./item-fields.mjs";
import { watchNumbers } from "./number-steps.mjs";
import { watchPress } from "./press.mjs";
import { suggest } from "./suggest.mjs";
import { gapOf, isFresh, knownNames, matching } from "./trait-names.mjs";
import { openWindow } from "./windows.mjs";

const { DialogV2, HandlebarsApplicationMixin } = foundry.applications.api;

const KEY = "ANIMAPRIME.Item.";
const COSTING = "system.costing";
const SCRIPT = "system.script";
const COST = "system.cost";
const OWN_COST = "system.ownCost";
const FIRES = "system.fires";
const RATING = "system.rating";
/** The field of a trait: the draft holds its level, the item its dice. The owner wants no level below 1. */
const LEVEL = { integer: true, min: 1 };
/** The script editor needs more room than a card, and the window keeps one size, whatever tab is open. */
const SIZE_FOR_GM = { width: 1120, height: 800 };
const FACES = [1, 2, 3, 4, 5, 6].map((face) => `system.gain.r${face}`);
/** Longer than this, what somebody else wrote meanwhile is not repeated below the field. */
const SHORT = 80;
/** The boxes that the automation can fill, and where it is stored whose words they hold. */
const COMPOSED = {
  "system.effect": "system.ownText.effect",
  "system.additionalEffect": "system.ownText.additionalEffect",
};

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
      loadScript: ItemWindow.#loadScript,
      useCost: ItemWindow.#useCost,
      useText: ItemWindow.#useText,
      correctLine: ItemWindow.#correctLine,
      addLine: ItemWindow.#addLine,
      removeLine: ItemWindow.#removeLine,
    },
  };

  #draft = new Draft(
    (path) => {
      const stored = read(this.document._source, path);
      return this.#isLevel(path) ? stored - UNTRAINED_DICE : stored;
    },
    (path) => (this.#isLevel(path) ? LEVEL : this.#fieldAt(path)),
  );

  /** card-cost.mjs, once it is there. */
  #cost = null;
  #hasNoCost = false;
  /** Of the cost: the lines being corrected, and numbers that make no sense, by the name of their control. */
  #open = new Set();
  #wrong = new Map();

  /** card-text.mjs, once a card with automation made it worth loading. */
  #text = null;
  #isTextAsked = false;
  /** The own words a box held before it went back to those of the automation, by its path. */
  #kept = new Map();

  /** The `ScriptEditor` of script-editor.mjs, once its tab was opened. */
  #editor = null;
  #hasNoEditor = false;

  #isSaving = false;
  #isAsking = false;
  #isDrawing = false;
  /** See press.mjs. */
  #afterPress;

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
    if (!game.user.isGM) for (const id of ["tabs", "summary", "script", "total", "cost"]) delete parts[id];
    return parts;
  }

  /** @inheritDoc */
  _describeParts() {
    const { document, isCard, isEditable: canEdit } = this;
    const { type, _source: stored } = document;
    const { isGM } = game.user;
    const { name, img, system } = canEdit ? this.#applied : stored;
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
          ? { rows: fieldRows((path) => this.#fieldAt(path), isGM, say, type) }
          : { facts: factsOf(type, system, say) }),
      },
      foot: { canEdit, info: this.#info(canEdit), save: word(isCard ? "SaveCard" : "Save") },
      ...(isCard && { preview: { canEdit, card: actionCard({ name, img, type, system }, say) } }),
      ...(isCard && isGM && this.#describeForGM(type, system, canEdit)),
    };
  }

  #isLevel(path) {
    return path === RATING && this.document.type === "skill";
  }

  /** The field of the model. Undefined for what the model does not have. */
  #fieldAt(path) {
    const { schema, system } = this.document;
    return path.startsWith("system.") ? system.schema.getField(path.slice("system.".length)) : schema.getField(path);
  }

  #describeForGM(type, system, canEdit) {
    const old = ["scriptValidations", "scriptBeforeResolve", "scriptAfterResolve"];
    const view = { canEdit, canKeep: Boolean(this.#fieldAt(COSTING)), open: this.#open, wrong: this.#wrong };
    const missing = { isMissing: true, hasFailed: this.#hasNoCost };
    return {
      tabs: ["card", "script", "cost"].map((id) => ({ id, label: word(`Tab.${id}`) })),
      script: {
        ...{ id: this.id, hasOld: old.some((key) => system[key]), hasFailed: this.#hasNoEditor },
        ...this.#describeFires(system, canEdit),
      },
      ...(this.#cost?.costView({ type, system }, this.#owner, view, say) ?? {
        summary: missing,
        total: missing,
        cost: missing,
      }),
    };
  }

  /** What of the unit the recommended cost goes by. */
  get #owner() {
    const { actor } = this.document;
    return actor?.type === "npc" ? { category: trustedValue(actor, "category") } : null;
  }

  /** What sets the card off: a field, or its words for who may only read. */
  #describeFires({ fires }, canEdit) {
    const field = firesField((path) => this.#fieldAt(path), say);
    if (!field) return {};
    if (canEdit) return { rows: [{ fields: [field] }] };
    return {
      facts: [{ label: field.label, text: field.options.find(({ value }) => value === fires)?.label ?? fires }],
    };
  }

  /** The line at the foot. */
  #info(canEdit) {
    if (this.#editor?.hasConflict) return word("Script.Conflict");
    if (canEdit) return this.#hasTyped ? word("NotSaved") : this.#hasNews ? word("News") : "";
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
    this.#afterPress = watchPress(this.element);
    watchNumbers(this.element);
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
    if (this.#editor) {
      await this.#editor.mount(this.element.querySelector(".item-sheet__editor"));
      // A part of this window, wherever it stands: Foundry draws it there.
      const total = this.element.querySelector('[data-application-part="total"]');
      if (total) this.#editor.receiveGuest(total);
      this.#editor.canEdit = isEditable;
      this.#editor.card = this.#card;
      await this.#editor.receive(this.#storedScript);
    }
    if (!isEditable) return;
    this._toggleDisabled(false);
    this.#fill();
    this.#wantText();
  }

  /** Whoever may only read still changes the tab. The script editor decides about its own controls. @inheritDoc */
  _toggleDisabled(disabled) {
    const own = [...this.element.querySelectorAll(".item-sheet__editor :is(button, input, select, textarea)")];
    const off = own.filter((control) => control.disabled);
    super._toggleDisabled(disabled);
    for (const control of own) control.disabled = off.includes(control);
    const reading = ["tab", "openCost", "loadCost", "loadScript"].map((action) => `[data-action="${action}"]`);
    for (const button of this.element.querySelectorAll(reading.join())) button.disabled = false;
  }

  /** @inheritDoc */
  changeTab(tab, group, options) {
    super.changeTab(tab, group, options);
    // Foundry may put it off until the window is drawn, and calls this again then.
    if (this.tabGroups.primary === "script" && !this.#editor) ItemWindow.#loadScript.call(this);
  }

  /**
   * Soon, and once: not within the event of a control, as the browser moves the keyboard focus only after it, and not while
   * a control is pressed.
   */
  #drawSoon() {
    if (this.#isDrawing) return;
    this.#isDrawing = true;
    const draw = () => {
      this.#isDrawing = false;
      if (this.rendered) this.render();
    };
    this.#afterPress(() => this.element?.ownerDocument.defaultView.requestAnimationFrame(draw));
  }

  /** Writes what is typed or stored into the fields. A field that says it already is left alone, with its cursor. */
  #fill() {
    const [view, made, cost] = [this.#textView(), this.#madeTexts(), this.#madeCost];
    for (const box of this.element.querySelectorAll("[data-field]")) {
      const { field: path } = box.dataset;
      const paths = path === "system.gain" ? FACES : [path];
      const states = paths.map((one) => this.#draft.state(one));
      if (path === COST) this.#fillCost(box, states[0], cost);
      if (path in COMPOSED) {
        states[0].typed = made.get(path) ?? states[0].typed;
        box.querySelector("textarea").readOnly = made.has(path);
      }
      if (path === "system.gain") this.#fillFaces(box, states);
      else fillControl(box, states[0]);

      const problem = states[0].problem;
      const told = box.querySelector(".office__problem");
      write(told, problem ? word(`Wrong.${problem.key}`, problem.data) : "");
      const theirs = box.querySelector(".office__theirs");
      theirs.hidden = !states.some(({ isOverwriting }) => isOverwriting);
      write(theirs.firstElementChild, theirs.hidden ? "" : theirsText(box, states[0].stored));
      const proposal = box.querySelector("[data-proposal]");
      if (proposal) this.#fillProposal(proposal, path, view, !made.has(path), textOf(states[0].typed));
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
    if (field === COST && this.#fieldAt(OWN_COST)) this.#draft.type(OWN_COST, true);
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
    this.#focusTab();
  }

  /** The name of the tab that is open. */
  #focusTab() {
    this.element.querySelector(`.tabs [data-tab="${this.tabGroups.primary}"]`)?.focus();
  }

  static #useCost(_event, target) {
    if (!this.isEditable) return;
    this.#draft.type(OWN_COST, false);
    if (this.#madeCost !== null) this.#draft.forget(COST);
    else this.#draft.type(COST, target.dataset.cost);
    // The button goes away.
    this.#focusTab();
    this.#drawSoon();
  }

  /**
   * The recommended cost while the card takes it by itself. Null when the cost is the GM's own, or there is no saying: then
   * what is stored stays. Like the texts below it is no part of the draft.
   */
  get #madeCost() {
    if (!this.#cost || !this.isCard || !this.isEditable) return null;
    const { type, _source: stored } = this.document;
    const recommended = (system) => this.#cost.recommendedFor({ type, system }, this.#owner);
    const isOwn = this.#draft.value(OWN_COST) ?? this.#draft.value(COST) !== recommended(stored.system);
    return isOwn ? null : recommended(this.#draft.applied(stored).system);
  }

  /** The number in its field, and below it whether it is the recommended one, or the way back to that. */
  #fillCost(box, state, cost) {
    const isMade = cost !== null;
    if (isMade) state.typed = cost;
    const below = box.querySelector("[data-priced]");
    if (!below) return;
    box.toggleAttribute("data-automatic", isMade);
    const { type, _source: stored } = this.document;
    const found = this.#cost?.recommendedFor({ type, system: this.#draft.applied(stored).system }, this.#owner) ?? null;
    const [told, button] = below.children;
    told.hidden = !isMade;
    button.hidden = isMade || found === null;
    button.dataset.cost = found ?? "";
    write(button, button.hidden ? "" : word("Cost.Back", { cost: found }));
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
  /*  The text of the automation                  */
  /* -------------------------------------------- */

  #textView() {
    return this.#text && this.isCard ? this.#text.textView(this.#draft.value(SCRIPT), this.#card, say) : null;
  }

  /** Loads card-text.mjs, once, when a GM has a card with automation open that can be changed. */
  async #wantText() {
    const { isCard, isEditable } = this;
    if (this.#isTextAsked || !isCard || !isEditable || !game.user.isGM || !hasBlocks(this.#draft.value(SCRIPT))) return;
    this.#isTextAsked = true;
    // Its looks are those of this window.
    this.#text = await openWindow("card-text", "office");
    if (this.#text && this.rendered && this.isEditable) await this.render();
  }

  /**
   * The boxes that say what the automation does, with the text to stand there: null leaves what is stored, while there is
   * none to be had. They are no part of the draft, so that to open a card is not to change it.
   * @returns {Map<string, string|null>}
   */
  #madeTexts() {
    const view = this.#textView();
    if (!view) return new Map();
    const { _source: stored } = this.document;
    const before = this.#text.textView(read(stored, SCRIPT), this.#cardWith(stored.system), say);
    const isOwn = (path) => {
      const [said, held] = [COMPOSED[path], path].map((one) => this.#draft.value(one));
      return this.#text.isOwnText(said, textOf(held), this.#text.textFor(before, path));
    };
    const paths = Object.keys(COMPOSED).filter((path) => this.#fieldAt(path) && !isOwn(path));
    return new Map(paths.map((path) => [path, this.#text.textFor(view, path)]));
  }

  /** The item as it would be stored. */
  get #applied() {
    const item = this.#draft.applied(this.document._source);
    for (const [path, text] of this.#madeTexts()) if (text !== null) item.system[path.split(".").at(-1)] = text;
    item.system.cost = this.#madeCost ?? item.system.cost;
    return item;
  }

  /** Adds the recommended cost to what is stored, when the card takes it by itself. */
  #settleCost(changes) {
    const { system } = this.document._source;
    const cost = this.#madeCost;
    if (cost === null) return;
    if (cost !== system.cost) changes[COST] = cost;
    // Said for the first time, but that alone is nothing to store.
    if (system.ownCost !== false && Object.keys(changes).length) changes[OWN_COST] = false;
  }

  /** Whether the automatic cost or text is no longer what is stored, though nobody has typed anything. */
  get #hasNews() {
    if (!this.isCard) return false;
    const changes = {};
    this.#settleCost(changes);
    this.#settleTexts(changes);
    return [COST, ...Object.keys(COMPOSED)].some((path) => path in changes);
  }

  /** Adds the texts of the automation to what is stored, and whose words each box holds. */
  #settleTexts(changes) {
    const { _source: stored } = this.document;
    const [hasText, made] = [Boolean(this.#textView()), this.#madeTexts()];
    for (const [path, said] of Object.entries(COMPOSED)) {
      if (!this.#fieldAt(path)) continue;
      const text = made.get(path) ?? null;
      if (text !== null && text !== textOf(read(stored, path))) changes[path] = text;
      // Without the text at hand, for a player say, whoever writes into such a box makes it their own.
      const isOwn = hasText ? !made.has(path) : path in changes && read(stored, said) === false ? true : null;
      if (isOwn !== null && isOwn !== read(stored, said)) changes[said] = isOwn;
    }
  }

  /** What stands below a box: whose words it holds, what the automation says, and the ways from one to the other. */
  #fillProposal(block, path, view, isOwn, typed) {
    const shown = this.#text?.proposalView(view, path, { isOwn, typed, hasKept: this.#kept.has(path) }, say);
    block.hidden = !shown?.isShown;
    if (block.hidden) return;
    const part = (name) => block.querySelector(`[data-${name}]`);
    write(part("label"), shown.label);
    write(part("text"), shown.text);
    write(part("note"), shown.note);
    part("left-out").hidden = !shown.leftOut.length;
    write(part("lines"), shown.leftOut.join("\n"));
    part("own").hidden = !shown.canOwn;
    part("follow").hidden = !shown.canFollow;
    part("back").hidden = !shown.canUndo;
  }

  /**
   * From the words of the automation to words of one's own, which begin as those; back; and to one's own as they were:
   * nothing is lost without a way back.
   */
  static #useText(_event, target) {
    const box = target.closest("[data-field]");
    const { field: path } = box.dataset;
    if (!this.isEditable || !(path in COMPOSED)) return;
    const willOwn = !("follow" in target.dataset);
    const held = textOf(this.#madeTexts().get(path) ?? this.#draft.typed(path));
    if (willOwn) {
      this.#draft.type(path, ("back" in target.dataset && this.#kept.get(path)) || held);
      this.#kept.delete(path);
    } else {
      this.#kept.set(path, held);
      this.#draft.forget(path);
    }
    this.#draft.type(COMPOSED[path], willOwn);
    // The button that was pressed goes away.
    box.querySelector("textarea").focus();
    this.#drawSoon();
  }

  /* -------------------------------------------- */
  /*  The script                                  */
  /* -------------------------------------------- */

  get #storedScript() {
    return read(this.document._source, SCRIPT);
  }

  /** What of the card decides which blocks fit, and what its text goes by. */
  get #card() {
    const { system } = this.#draft.applied(this.document._source);
    return this.#cardWith({ ...system, cost: this.#madeCost ?? system.cost });
  }

  #cardWith({ fires, targetSide, targets, cost, actionTypes }) {
    return {
      ...{ actionType: this.document.type, fires: fires ?? "", hasEffect: Boolean(this.#fieldAt("system.effect")) },
      ...{ targetSide, targets, cost, actionTypes },
    };
  }

  static async #loadScript() {
    const module = await openWindow("script-editor");
    if (!this.rendered || this.#editor) return;
    this.#hasNoEditor = !module;
    if (module) {
      this.#editor = new module.ScriptEditor({
        script: this.#storedScript,
        card: this.#card,
        canEdit: this.isEditable,
        onChange: () => {
          this.#takeScript();
          this.#drawSoon();
        },
      });
    }
    await this.render();
  }

  #takeScript() {
    if (this.#editor?.isChanged) this.#draft.type(SCRIPT, this.#editor.script);
    else this.#draft.forget(SCRIPT);
  }

  /** What to store. Not the script while the GM has to choose between two of them. */
  #changes() {
    const changes = this.#draft.changes();
    if (RATING in changes && this.#isLevel(RATING)) changes[RATING] += UNTRAINED_DICE;
    if (this.#editor?.hasConflict) delete changes[SCRIPT];
    // All its parts are in it, so nothing of the old one stays.
    else if (changes[SCRIPT]) changes[SCRIPT] = structuredClone(this.#editor.send());
    // While the GM has to choose between two scripts, neither may speak.
    if (this.isCard && !this.#editor?.hasConflict) {
      this.#settleCost(changes);
      this.#settleTexts(changes);
    }
    return changes;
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
    const editor = this.#editor;
    let changes;
    try {
      await editor?.receive(this.#storedScript);
      changes = this.#changes();
      if (Object.keys(changes).length) await this.document.update(changes);
      if (editor) {
        await editor.receive(this.#storedScript);
        editor.finishTyping();
        this.#takeScript();
      }
      if (editor && (SCRIPT in changes || FIRES in changes) && !editor.isChanged && editor.problems.length)
        ui.notifications.warn(word("Script.Faulty", { name: this.document.name }));
    } finally {
      this.#isSaving = false;
    }
    if (editor?.hasConflict) {
      this.changeTab("script", "primary");
      await this.render();
      this.element.querySelector('[data-action="takeTheirs"]')?.focus();
    }
    // A module may refuse a change without a word.
    else if (isAnyLeft(changes, draft.changes())) ui.notifications.warn(`${KEY}Refused`, { localize: true });
    // What was typed while it was being stored is not: the foot says so.
    else if (!this.#hasTyped) await this.close();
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
    this.#kept.clear();
  }

  /**
   * Asks when something typed would be lost, but not when the item is gone or the browser window it stood in. Escape closes
   * all windows, and Foundry then opens its main menu when none has closed: a window that stays never answers that.
   */
  async close(options = {}) {
    const isGone = options.renderContext?.startsWith("delete") || !this.element?.ownerDocument.defaultView;
    if (this.rendered && this.#hasTyped && !isGone && !(await this.#mayForget()))
      return options.closeKey ? new Promise(() => {}) : this;
    return super.close(options);
  }

  async #mayForget() {
    if (this.#isAsking) return false;
    this.#isAsking = true;
    try {
      const { escapeHTML } = foundry.utils;
      const { windowId } = this.window;
      return await DialogV2.confirm({
        window: { title: `${KEY}Forget.Title` },
        content: `<p>${escapeHTML(word("Forget.Text", { name: this.document.name }))}</p>`,
        yes: { label: `${KEY}Forget.Yes`, icon: "fa-solid fa-trash" },
        no: { label: `${KEY}Forget.No`, icon: "fa-solid fa-pencil" },
        // Beside this window when it is popped out.
        ...(windowId && { renderOptions: { window: { windowId } } }),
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
    this.#editor = null;
    this.#hasNoEditor = false;
    this.#isDrawing = false;
    this.tabGroups.primary = "card";
  }
}

export class CardSheet extends ItemWindow {
  /** The build may rename classes, and Foundry makes ids and the names of hooks from this. */
  static name = "CardSheet";

  static DEFAULT_OPTIONS = { position: { width: 860, height: 720 } };

  constructor(options) {
    super(game.user.isGM ? { ...options, position: { ...SIZE_FOR_GM, ...options.position } } : options);
  }

  static PARTS = {
    layout: { ...part("layout"), root: true },
    head: part("head"),
    tabs: { template: templatePath("components/tabs.hbs") },
    fields: part("fields"),
    preview: part("preview"),
    summary: part("summary"),
    script: part("script"),
    // The same box, in the column beside the script.
    total: part("summary"),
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

  /** The name of a trait can be chosen from those that are known. One that nobody has named yet is to be written over. @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if (this.document.type !== "skill" || !this.isEditable) return;
    const box = this.element.querySelector('input[name="name"]');
    if (!box || box.role === "combobox") return;
    const known = knownNames(usedNames(), say("TYPES.Item.skill"));
    const find = (text) =>
      matching(known, text).map(({ name, group }) => ({ name, note: say(`ANIMAPRIME.TraitNames.${group}`) }));
    suggest(box, { find, take: takeName, label: say("ANIMAPRIME.TraitNames.Label") });
    if (!options.isFirstRender || !isFresh(box.value, say("TYPES.Item.skill"))) return;
    box.focus();
    box.select();
  }
}

/** The names of all traits in the world that this user may read. Everybody knows what the characters can do. */
function usedNames() {
  const mayRead = (one) => one.type === "character" || one.testUserPermission(game.user, "OBSERVER");
  const items = [...game.actors.filter(mayRead).flatMap(({ items: own }) => [...own]), ...game.items.filter(mayRead)];
  return items.filter(({ type }) => type === "skill").map(({ name }) => name);
}

/** As if it had been typed. What a name leaves open is marked, to be written over. */
function takeName(box, name) {
  box.value = name;
  for (const event of ["input", "change"]) box.dispatchEvent(new Event(event, { bubbles: true }));
  const gap = gapOf(name);
  if (gap) box.setSelectionRange(...gap);
}

/* -------------------------------------------- */

/** Whether something that was sent to be stored is still to be stored, just as it was. */
const isAnyLeft = (sent, left) =>
  Object.keys(sent).some((path) => path in left && JSON.stringify(left[path]) === JSON.stringify(sent[path]));

const hasBlocks = (script) => ["requirements", "before", "after"].some((slot) => script?.[slot]?.length);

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
