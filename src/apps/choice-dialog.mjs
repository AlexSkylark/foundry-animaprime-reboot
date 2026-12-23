/** The dialog in which a script of a card asks its user to pick or to name an amount (`choose`, `chooseNumber`). */
import { choiceView, readChoice } from "./choice-view.mjs";
import { Question, partAt } from "./question.mjs";

const say = (key, data) => game.i18n.localize(key, data);

export class ChoiceDialog extends Question {
  /** The build may rename classes, and Foundry makes hook names from this. */
  static name = "ChoiceDialog";

  static PARTS = {
    head: partAt("head"),
    body: partAt("choice", { scrollable: [""] }),
    refusal: partAt("refusal"),
    foot: partAt("foot"),
  };

  #ask;
  #refusal;

  /** @param {import("../net/scripted-action.mjs").Ask} ask */
  constructor(ask) {
    super({ window: { title: "ANIMAPRIME.Choice.Title" } });
    this.#ask = ask;
    this.#refusal = ask.isWrong ? say("ANIMAPRIME.Choice.Changed") : "";
  }

  /** @inheritDoc */
  _describeParts() {
    return choiceView(this.#ask, this.#refusal, say);
  }

  /** The fields keep what was chosen: the body is drawn once. @inheritDoc */
  _answer() {
    const chosen = readChoice(this.#ask, new FormData(this.element).getAll("choice"));
    if (chosen !== null) return chosen;
    this.#refuse(say("ANIMAPRIME.Choice.DoesNotFit"));
    return undefined;
  }

  /** @inheritDoc */
  _firstControl() {
    return this.element.querySelector('[name="choice"]') ?? super._firstControl();
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.element.addEventListener("input", () => this.#refuse(""));
  }

  #refuse(words) {
    this.#refusal = words;
    this.render({ parts: ["refusal"] });
  }
}

/** @param {import("../net/scripted-action.mjs").Ask} ask  @returns {Promise<number|number[]|null>} null to stop */
export const chooseFor = (ask) => new ChoiceDialog(ask).ask();
