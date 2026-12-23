/** The dialog before an action: one window for all its targets (docs/visual-identity.md, "Dialog"). */
import { readOptions } from "./action-options.mjs";
import { isOff, say } from "./components.mjs";
import { changesOf } from "./draw-changes.mjs";
import { firstChoices, optionsView, stepChoice } from "./options-view.mjs";
import { Question, partAt } from "./question.mjs";

export class OptionsDialog extends Question {
  /** The build may rename classes, and Foundry makes hook names from this. */
  static name = "OptionsDialog";

  static DEFAULT_OPTIONS = { actions: { step: OptionsDialog.#step } };

  /** Whatever may change what it shows. */
  static EVENTS = changesOf("Actor", "Token", "Item", "ActiveEffect", "Combat", "Combatant", "Scene");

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

  /**
   * @param {() => import("./action-options.mjs").Options} look
   * @param {(chosen: object) => import("../net/action-checks.mjs").Notice|null} check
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
    return this.#check(readOptions(this.#options, this.#choices));
  }

  /** @inheritDoc */
  _describeParts() {
    const { targets } = this.#options;
    this.#options = this.#look();
    // Who is hidden by now keeps the name it was last seen by.
    this.#options.targets.forEach((target, i) => (target.name = (target.seen ? target : targets[i]).name));
    const refused = this.#isRefused && this.#refused;
    return optionsView(this.#options, this.#choices, refused ? say(refused.key, refused.data) : "", say);
  }

  /** @inheritDoc */
  _answer() {
    this.#isRefused = Boolean(this.#refused);
    if (!this.#isRefused) return readOptions(this.#options, this.#choices);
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

  /**
   * The fields keep what was put into them. The body is not drawn for it: that would take from a text what can be undone.
   */
  #read({ name, type, checked, value }) {
    if (name) this.#choose({ [name]: type === "checkbox" ? checked : value }, ["refusal", "foot"]);
  }

  static #step(_event, target) {
    if (isOff(target)) return;
    this.#choose(stepChoice(this.#options, this.#choices, target.name));
  }

  /** What was said against the last choice may be wrong for this one. */
  #choose(chosen, parts) {
    Object.assign(this.#chosen, chosen);
    this.#isRefused = false;
    this.render({ parts });
  }
}

/**
 * @param {() => import("./action-options.mjs").Options} look  Asked again whenever something has changed. The targets stay
 *   the same ones, in the same order.
 * @param {(chosen: object) => import("../net/action-checks.mjs").Notice|null} [check]  Why these choices cannot be used.
 *   The dialog then stays open and says so.
 * @returns {Promise<object|null>} what was chosen, null when the player closed the dialog
 */
export const chooseOptions = (look, check = () => null) => new OptionsDialog(look, check).ask();
