/** What of a token the windows go by. It also moves, and that is none of their business. */
const TOKEN_FIELDS = ["disposition", "actorId", "actorLink", "hidden", "name", "texture"];
/** @param {object} changed  Of a token, as the hook gives it. */
export const isShown = (changed) => TOKEN_FIELDS.some((field) => field in changed);

/** The hooks of all changes to documents of these kinds. @param {...string} names */
export const changesOf = (...names) =>
  names.flatMap((name) => ["create", "update", "delete"].map((event) => event + name));

/**
 * Draws again only the parts of a window whose content changed. What a part's template gets is compared with what it got
 * when it was last drawn, so a window may ask to be drawn after any event and nothing happens when it does not matter to it.
 *
 * The window describes its parts in `_describeParts`, as plain data with every text in place. Which tab is open is no
 * content: Foundry changes tabs without drawing. Add it in `_preparePartContext`.
 */
export const DrawsChanges = (Base) =>
  class extends Base {
    /** Hooks after which it looks whether something has changed, for as long as it is open. */
    static EVENTS = [];

    /** What each part was last drawn from, as text. */
    #drawn = new Map();

    /** Many changes at once are drawn once. A window that is closed by then stays so. */
    #look = foundry.utils.debounce(() => this.render(), 20);

    #lookAtToken = (_token, changed) => {
      if (isShown(changed)) this.#look();
    };

    /** @param {"on"|"off"} way */
    #listen(way) {
      for (const event of this.constructor.EVENTS)
        Hooks[way](event, event === "updateToken" ? this.#lookAtToken : this.#look);
    }

    /** @inheritDoc */
    async _onFirstRender(context, options) {
      await super._onFirstRender(context, options);
      this.#listen("on");
    }

    /** @inheritDoc */
    _onClose(options) {
      super._onClose(options);
      this.#listen("off");
    }

    /**
     * What the template of each part gets, by its name in PARTS.
     * @returns {Record<string, object>}
     */
    _describeParts() {
      return {};
    }

    /** @inheritDoc */
    async _prepareContext(options) {
      return Object.assign(await super._prepareContext(options), { described: this._describeParts() });
    }

    /** @inheritDoc */
    async _preRender(context, options) {
      await super._preRender(context, options);
      if (options.isFirstRender) this.#drawn.clear();
      options.parts = options.parts.filter((id) => {
        const content = JSON.stringify(context.described[id] ?? null);
        if (this.#drawn.get(id) === content) return false;
        this.#drawn.set(id, content);
        return true;
      });
    }

    /** @inheritDoc */
    async _preparePartContext(id, context, _options) {
      return context.described[id] ?? {};
    }

    /** @inheritDoc */
    _preSyncPartState(id, newElement, priorElement, state) {
      super._preSyncPartState(id, newElement, priorElement, state);
      const { activeElement } = priorElement.ownerDocument;
      if (priorElement.contains(activeElement)) state.focused = activeElement;
    }

    /**
     * Foundry gives the focus back to a control with the same name. A button without one is found by its action and its
     * item: otherwise the keyboard starts again from the top.
     * @inheritDoc
     */
    _syncPartState(id, newElement, priorElement, state) {
      super._syncPartState(id, newElement, priorElement, state);
      const { focused } = state;
      if (!focused || newElement.contains(newElement.ownerDocument.activeElement)) return;
      const selector = selectorOf(focused);
      if (selector) newElement.querySelector(selector)?.focus();
    }
  };

/**
 * Gives the keyboard focus to the first of these that is there and can be used, unless somebody has it by now: a control that goes, and a
 * window that closes, drop it.
 * @param {HTMLElement|null} element
 * @param {...string} selectors
 */
export function focusIn(element, ...selectors) {
  const { activeElement, body } = element?.ownerDocument ?? {};
  if (!element || (activeElement && activeElement !== body)) return;
  for (const selector of selectors) {
    const found = selector && element.querySelector(selector);
    if (found && !found.disabled) return void found.focus();
  }
}

/**
 * Finds the control that was drawn in the place of this one: by its name, else by its action and its item.
 * @param {HTMLElement} control
 * @returns {string}  "" when it has neither.
 */
export function selectorOf(control) {
  if (control.name) return `[name="${CSS.escape(control.name)}"]`;
  const { action } = control.dataset;
  const { itemId } = control.closest("[data-item-id]")?.dataset ?? {};
  return action ? `${itemId ? `[data-item-id="${itemId}"] ` : ""}[data-action="${action}"]` : "";
}
