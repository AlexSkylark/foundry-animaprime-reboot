/** The dialog before an action: one window for all its targets (docs/visual-identity.md, "Dialog"). */
import { readOptions } from "./action-options.mjs";
import { isOff, say } from "./components.mjs";
import { changesOf } from "./draw-changes.mjs";
import { firstChoices, movedChoices, optionsView, stepChoice } from "./options-view.mjs";
import { Question, partAt } from "./question.mjs";

export class OptionsDialog extends Question {
  /** The build may rename classes, and Foundry makes hook names from this. */
  static name = "OptionsDialog";

  static DEFAULT_OPTIONS = { actions: { step: OptionsDialog.#step } };

  /** Whatever may change what it shows. */
  static EVENTS = [
    ...changesOf("Actor", "Token", "Item", "ActiveEffect", "Combat", "Combatant", "Scene"),
    "targetToken",
  ];

  static PARTS = {
    head: partAt("head"),
    body: partAt("options", { scrollable: [""] }),
    refusal: partAt("refusal"),
    foot: partAt("foot"),
  };

  #look;
  #check;
  #options;
  /** What the player has touched, by the name of its field. All else is as `firstChoices` has it. */
  #chosen = {};
  /** The player wants to use the choices, and cannot. */
  #isRefused = false;
  /** It was answered: that the targets are let go of now is not to be seen while it closes. */
  #isDone = false;

  /**
   * @param {() => import("./action-options.mjs").Options} look
   * @param {(chosen: object) => import("../net/action-checks.mjs").Notice|null} [check]
   */
  constructor(look, check) {
    const options = look();
    super({ window: { title: `ANIMAPRIME.Dialog.Title.${options.type === "skill" ? "skill" : "action"}` } });
    this.#look = look;
    this.#check = check;
    this.#options = options;
  }

  get #choices() {
    return { ...firstChoices(this.#options), ...this.#chosen };
  }

  /** Why the choices cannot be used. */
  get #refused() {
    return this.#check?.(readOptions(this.#options, this.#choices));
  }

  /** Looks what is so by now. */
  #refresh() {
    if (this.#isDone) return;
    const { targets } = this.#options;
    this.#options = this.#look();
    this.#chosen = movedChoices(this.#chosen, targets, this.#options.targets);
    // Who is hidden by now keeps the name it was last seen by.
    for (const target of this.#options.targets) {
      if (!target.seen) target.name = (targets.find(({ unit }) => unit === target.unit) ?? target).name;
    }
  }

  /** @inheritDoc */
  _describeParts() {
    this.#refresh();
    const refused = (this.#isRefused && this.#refused) || this.#options.refusal;
    return optionsView(this.#options, this.#choices, refused ? say(refused.key, refused.data) : "", say);
  }

  /** @inheritDoc */
  _answer() {
    // Somebody may have been marked a moment ago.
    this.#refresh();
    this.#isRefused = Boolean(this.#refused);
    if (!this.#isRefused) {
      this.#isDone = true;
      return readOptions(this.#options, this.#choices);
    }
    this.render({ parts: ["refusal"] });
    return undefined;
  }

  /** @inheritDoc */
  _firstControl() {
    return (
      this.element.querySelector('input:checked, [data-by="1"]:not([aria-disabled="true"])') ?? super._firstControl()
    );
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.element.addEventListener("input", ({ target }) => this.#read(target));
    // For what has changed while the templates were fetched.
    this.render();
  }

  /** Foundry would forget the caret, and which of several radio buttons had the focus. @inheritDoc */
  _syncPartState(id, element, before, state) {
    super._syncPartState(id, element, before, state);
    const { focused } = state;
    const field = element.querySelectorAll("input")[[...before.querySelectorAll("input")].indexOf(focused)];
    field?.focus();
    if (field?.type === "text") field.setSelectionRange(focused.selectionStart, focused.selectionEnd);
  }

  /** The fields keep what was put into them, and what can be undone: the body is not drawn for it, see `optionsView`. */
  #read({ name, type, checked, value }) {
    if (name) this.#choose({ [name]: type === "checkbox" ? checked : value });
  }

  static #step(_event, target) {
    if (isOff(target)) return;
    this.#choose(stepChoice(this.#options, this.#choices, target.name));
  }

  /** What was said against the last choice may be wrong for this one. */
  #choose(chosen) {
    Object.assign(this.#chosen, chosen);
    this.#isRefused = false;
    this.render();
  }
}

/**
 * @param {() => import("./action-options.mjs").Options} look  Asked again whenever something has changed. The targets may be
 *   others by then: what was chosen for one goes with it.
 * @param {(chosen: object) => import("../net/action-checks.mjs").Notice|null} [check]  Why these choices cannot be used.
 *   The dialog then stays open and says so.
 * @returns {Promise<object|null>} what was chosen, null when the player closed the dialog
 */
export const chooseOptions = (look, check) => new OptionsDialog(look, check).ask();
