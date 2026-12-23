import { vi } from "vitest";
import { debounce } from "./debounce.mjs";

// The little of ApplicationV2 our questions rest on, as read in Foundry 14.371: first render, parts, submit and close. An
// element is a set of listeners and whatever `querySelector` is told to find.

export class FakeWindow {
  static count = 0;
  constructor(options = {}) {
    this.given = options;
    this.id = `app-${(FakeWindow.count += 1)}`;
    this.isOpen = false;
    this.setPosition = vi.fn();
    this.focused = [];
    this.found = {};
    this.listeners = {};
    this.page = { activeElement: null, body: {}, defaultView: { ...listening(this, "page") } };
    this.element = {
      ...listening(this, "own"),
      ownerDocument: this.page,
      setAttribute: (name, value) => (this.attributes = { ...this.attributes, [name]: value }),
      querySelector: (selector) => ({ focus: () => this.focused.push(selector) }),
    };
    FakeWindow.last = this;
  }

  get title() {
    return this.given.window.title;
  }

  async _prepareContext() {
    return {};
  }
  async _preRender() {}
  async _onFirstRender() {}
  async _onRender() {}
  _syncPartState() {}
  _onClose() {}

  /** What each part was drawn from, by name, and which were drawn the last time. */
  drawn = {};
  async render({ parts = Object.keys(this.constructor.PARTS), force, window } = {}) {
    if (!this.isOpen && !force) return this;
    if (window) this.openedIn = window.windowId;
    const options = { parts, isFirstRender: !this.isOpen, force };
    this.isOpen = true;
    const context = await this._prepareContext(options);
    await this._preRender(context, options);
    for (const id of options.parts) this.drawn[id] = await this._preparePartContext(id, context, options);
    this.lastParts = options.parts;
    if (options.isFirstRender) await this._onFirstRender(context, options);
    await this._onRender(context, options);
    return this;
  }

  /** Resolves when the window has been drawn away, which takes Foundry a quarter of a second. */
  closing = Promise.resolve();
  async close() {
    await this.closing;
    if (!this.isOpen) return;
    this.isOpen = false;
    this._onClose({});
  }

  /* What a user does. */
  async submit() {
    await optionsOf(this).form.handler.call(this);
    await settled();
  }
  async click(action, target = {}) {
    optionsOf(this).actions[action].call(this, {}, { getAttribute: () => null, ...target });
    await settled();
  }
  async input(target) {
    for (const listener of this.listeners["own input"]) listener({ target });
    await settled();
  }
  press(key, more = {}) {
    const event = { key, ...more, preventDefault: vi.fn(), stopPropagation: vi.fn() };
    for (const listener of this.listeners["own keydown"]) listener(event);
    return event;
  }
}

/** Foundry's hooks: who listens, by event. */
export class FakeHooks {
  static events = new Map();
  static on(event, listener) {
    this.events.set(event, [...(this.events.get(event) ?? []), listener]);
  }
  static off(event, listener) {
    this.events.set(
      event,
      this.events.get(event).filter((one) => one !== listener),
    );
  }
  static callAll(event, ...given) {
    for (const listener of this.events.get(event) ?? []) listener(...given);
  }
  static get count() {
    return [...this.events.values()].flat().length;
  }
}

/** The options of a class with those of the classes above it, as Foundry merges them. */
function optionsOf({ constructor }) {
  const own = [];
  for (let one = constructor; one; one = Object.getPrototypeOf(one))
    if (Object.hasOwn(one, "DEFAULT_OPTIONS")) own.unshift(one.DEFAULT_OPTIONS);
  const actions = Object.assign({}, ...own.map((options) => options.actions));
  return Object.assign({}, ...own, { actions });
}

const listening = (window, whose) => ({
  addEventListener: (type, listener) => (window.listeners[`${whose} ${type}`] ??= new Set()).add(listener),
  removeEventListener: (type, listener) => window.listeners[`${whose} ${type}`]?.delete(listener),
});

export const settled = () => new Promise((resolve) => setTimeout(resolve));

/** For `vi.stubGlobal("foundry", …)`, before the window's file is imported. */
export const fakeFoundry = ({ utils, ...more } = {}) => ({
  ...{ abstract: { TypeDataModel: class {} }, data: { fields: new Proxy({}, { get: () => class {} }) } },
  applications: {
    api: { ApplicationV2: FakeWindow, HandlebarsApplicationMixin: (Base) => class extends Base {} },
    handlebars: { loadTemplates: vi.fn() },
    detached: { windows: new Map() },
  },
  utils: { debounce, ...utils },
  ...more,
});
