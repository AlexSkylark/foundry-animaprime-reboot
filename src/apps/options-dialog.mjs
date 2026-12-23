/** The dialog before an action: one window for all its targets (docs/visual-identity.md, "Dialog"). */
import { readOptions } from "./action-options.mjs";
import { isOff } from "./components.mjs";
import { firstChoices, optionsView, stepChoice } from "./options-view.mjs";
import { Question, partAt } from "./question.mjs";

const say = (key, data) => game.i18n.localize(key, data);

export class OptionsDialog extends Question {
  /** The build may rename classes, and Foundry makes hook names from this. */
  static name = "OptionsDialog";

  static DEFAULT_OPTIONS = { actions: { step: OptionsDialog.#step } };

  static PARTS = {
    head: partAt("head"),
    body: partAt("options", { scrollable: [""] }),
    refusal: partAt("refusal"),
    foot: partAt("foot"),
  };

  #options;
  #check;
  #choices;
  #refusal = "";

  /**
   * @param {import("./action-options.mjs").Options} options
   * @param {(chosen: object) => import("../net/action-checks.mjs").Notice|null} check
   */
  constructor(options, check) {
    super({ window: { title: `ANIMAPRIME.Dialog.Title.${options.type === "skill" ? "skill" : "action"}` } });
    this.#options = options;
    this.#check = check;
    this.#choices = firstChoices(options);
  }

  /** @inheritDoc */
  _describeParts() {
    return optionsView(this.#options, this.#choices, this.#refusal, say);
  }

  /** @inheritDoc */
  async _preparePartContext(id, context, options) {
    // Beginning of the ids by which groups find their names.
    return { ...(await super._preparePartContext(id, context, options)), rootId: this.id };
  }

  /** @inheritDoc */
  _answer() {
    const chosen = readOptions(this.#options, this.#choices);
    const refused = this.#check(chosen);
    if (!refused) return chosen;
    this.#refusal = say(refused.key, refused.data);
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
  }

  /**
   * The fields keep what was put into them. The body is not drawn for it: that would take the caret from a text, and the
   * focus from the chosen one of several radio buttons.
   */
  #read({ name, type, checked, value }) {
    if (!name) return;
    this.#choices = { ...this.#choices, [name]: type === "checkbox" ? checked : value };
    this.#changed(["refusal", "foot"]);
  }

  static #step(_event, target) {
    if (isOff(target)) return;
    this.#choices = stepChoice(this.#options, this.#choices, target.name);
    this.#changed(["body", "refusal", "foot"]);
  }

  /** What was said against the last choice may be wrong for this one. */
  #changed(parts) {
    this.#refusal = "";
    this.render({ parts });
  }
}

/**
 * @param {import("./action-options.mjs").Options} options
 * @param {(chosen: object) => import("../net/action-checks.mjs").Notice|null} [check]  Why these choices cannot be used.
 *   The dialog then stays open and says so.
 * @returns {Promise<object|null>} what was chosen, null when the player closed the dialog
 */
export const chooseOptions = (options, check = () => null) => new OptionsDialog(options, check).ask();
