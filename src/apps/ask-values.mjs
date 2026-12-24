/** A question with fields to fill in, and what is wrong with them said above its buttons. For the GM's own windows. */
import { say } from "./components.mjs";
import { watchNumbers } from "./number-steps.mjs";
import { footOf } from "./question-foot.mjs";
import { Question, partAt } from "./question.mjs";

/** A number as it was typed; null for what is none. */
export const numberIn = (text) => (/^\s*\d{1,6}\s*$/.test(text ?? "") ? Number(text) : null);

export class ValuesDialog extends Question {
  /** The build may rename classes, and Foundry makes hook names from this. */
  static name = "ValuesDialog";

  static PARTS = {
    head: partAt("head"),
    body: partAt("ask", { scrollable: [""] }),
    refusal: partAt("refusal"),
    foot: partAt("foot"),
  };

  #question;
  #refusal = "";

  /**
   * @param {object} question
   * @param {string} question.title   Key.
   * @param {object} question.head    For head.hbs.
   * @param {object} question.body    For ask.hbs.
   * @param {string} question.submit  On the button.
   * @param {(values: Record<string, string>) => { answer?: any, refusal?: string }} question.read
   */
  constructor(question) {
    super({ window: { title: question.title } });
    this.#question = question;
  }

  /** The fields keep what was typed: the body is drawn once. @inheritDoc */
  _describeParts() {
    const { head, body, submit } = this.#question;
    return { head, body, refusal: { text: this.#refusal }, foot: footOf(submit, say) };
  }

  /** @inheritDoc */
  _answer() {
    const { answer, refusal = "" } = this.#question.read(Object.fromEntries(new FormData(this.element)));
    if (!refusal) return answer;
    this.#refuse(refusal);
    return undefined;
  }

  /** @inheritDoc */
  _firstControl() {
    return this.element.querySelector("input") ?? super._firstControl();
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.element.addEventListener("input", () => this.#refuse(""));
    watchNumbers(this.element);
  }

  #refuse(words) {
    this.#refusal = words;
    this.render({ parts: ["refusal"] });
  }
}
