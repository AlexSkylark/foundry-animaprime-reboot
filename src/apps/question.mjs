/**
 * A window that asks one thing and answers once. Its body scrolls, its buttons and what speaks against an answer stay in
 * sight. Enter in a field is the gold button, on a button it presses that one; Escape and closing are "no answer".
 *
 * Foundry's DialogV2 is not used: it draws its own frame and buttons, and cannot draw one part again.
 */
import { templatePath } from "../config/constants.mjs";
import { loadComponents } from "./components.mjs";
import { DrawsChanges } from "./draw-changes.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const partAt = (name, more) => ({ template: templatePath(`dialogs/${name}.hbs`), ...more });

export class Question extends DrawsChanges(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["animaprime", "ap-window", "question"],
    window: { minimizable: false, resizable: false },
    position: { width: 480, height: "auto" },
    form: { handler: Question.#submit, closeOnSubmit: false },
    actions: { cancel: Question.#cancel },
  };

  #answered = Promise.withResolvers();
  #isAnswered = false;
  /** Where the keyboard was, to go back there. */
  #cameFrom = null;
  /** The browser window it was opened in. */
  #view = null;
  #stayInView = () => this.setPosition();

  /** Opens it. @returns {Promise<any>} null when it was closed without an answer */
  async ask() {
    await loadComponents();
    // In the browser window somebody is working in: a sheet or the chat may be popped out.
    const { windows } = foundry.applications.detached;
    const [windowId] = [...windows].find(([, detached]) => detached.window.document.hasFocus()) ?? [];
    await this.render({ force: true, ...(windowId && { window: { windowId } }) });
    return this.#answered.promise;
  }

  /** What to answer now, or undefined to stay open: then the window says why. */
  _answer() {
    return true;
  }

  /** Which control has the focus first. @returns {HTMLElement|null} */
  _firstControl() {
    return this.element.querySelector('[type="submit"]');
  }

  static async #submit() {
    if (this.#isAnswered) return;
    const answer = this._answer();
    if (answer === undefined) return;
    this.#settle(answer);
    await this.close();
  }

  /** The first answer counts. */
  #settle(answer) {
    this.#isAnswered = true;
    this.#answered.resolve(answer);
  }

  /** Foundry takes a quarter of a second to close a window: nothing in it may be pressed any more. @inheritDoc */
  close(options) {
    this.#settle(null);
    if (this.element) this.element.inert = true;
    return super.close(options);
  }

  static #cancel() {
    return this.close();
  }

  /** @inheritDoc */
  async _preparePartContext(id, context, options) {
    // Beginning of the ids by which groups find their names.
    return { ...(await super._preparePartContext(id, context, options)), rootId: this.id };
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    const { element } = this;
    const { activeElement, defaultView } = element.ownerDocument;
    this.#cameFrom = activeElement;
    element.setAttribute("role", "dialog");
    element.setAttribute("aria-label", this.title);
    // Foundry closes every window at once with Escape, and none while a button or a field of a form has the focus.
    // What is wrong is said in the window, in the language of the user, and not by the browser.
    element.noValidate = true;
    element.addEventListener("keydown", (event) => {
      // Enter that is still held down from the window before.
      if (event.key === "Enter" && event.repeat) event.preventDefault();
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      this.close();
    });
    // Foundry places a window when it is drawn and moved, not when the page gets lower.
    defaultView.addEventListener("resize", this.#stayInView);
    this.#view = defaultView;
    this._firstControl()?.focus();
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    // It may have grown over the edge.
    if (!options.isFirstRender) this.setPosition();
  }

  /** @inheritDoc */
  _onClose(options) {
    super._onClose(options);
    this.#view?.removeEventListener("resize", this.#stayInView);
    // Only when nobody has taken it by now.
    const from = this.#cameFrom;
    if (from?.isConnected && from.ownerDocument.activeElement === from.ownerDocument.body) from.focus();
  }
}
