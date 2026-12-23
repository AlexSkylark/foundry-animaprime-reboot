import { vi } from "vitest";
import { debounce } from "./debounce.mjs";
import { SYSTEM_ID } from "../../src/config/constants.mjs";
import { sayIn } from "./language.mjs";

// Actors and Foundry's sheet without a page, for the tests of our windows. The sheet does only what ours lean on, as read
// in Foundry 14.371: who may open and edit it is asked of the document.

const LEVELS = { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 };

const read = (object, path) => path.split(".").reduce((node, key) => node?.[key], object);

export class FakeSheet {
  tabGroups = {};
  rendered = true;
  position = { left: 10, top: 20 };
  window = {};
  changeTab = vi.fn();
  constructor({ document }) {
    this.actor = document;
    this.document = document;
  }
  get isEditable() {
    return this.actor.testUserPermission(globalThis.game.user, "OWNER");
  }
  async render() {
    // As in Foundry: one that is open is not looked at again.
    if (!this.rendered && !this.isVisible) throw new Error("not visible");
    this.rendered = true;
    return this;
  }
  async close() {
    this.rendered = false;
    return this;
  }
  _configureRenderOptions() {}
  async _prepareContext() {
    return {};
  }
  async _preRender() {}
  async _onFirstRender() {}
  async _onRender() {
    if (!this.isEditable) this._toggleDisabled(true);
  }
  _onClose() {}
  _onChangeForm() {
    this.hasSubmitted = true;
  }
  _toggleDisabled(disabled) {
    this.areControlsOff = disabled;
  }
  _processFormData(_event, _form, formData) {
    return formData;
  }
  _onDropItem() {
    return "sorted";
  }
  _onSortItem() {
    return "sorted";
  }
}

export const create = vi.fn(async (data) => ({ ...data }));
export const loadTemplates = vi.fn(async () => []);
export const browse = vi.fn();
/** Of confirm-delete.mjs, which a sheet loads when somebody deletes. */
export const confirmDelete = vi.fn();
export const hooks = { on: vi.fn(), off: vi.fn(), onError: vi.fn() };
export const warn = vi.fn();
/** By what name `fromUuidSync` finds a document. */
export const documents = new Map();

/** Call before the module of a window is imported. */
export function stubFoundry() {
  class FilePicker {
    browse = browse;
  }
  vi.stubGlobal("CONST", { DOCUMENT_OWNERSHIP_LEVELS: LEVELS, SORT_INTEGER_DENSITY: 100000 });
  vi.stubGlobal("CONFIG", { specialStatusEffects: { DEFEATED: "dead" } });
  vi.stubGlobal("Hooks", hooks);
  vi.stubGlobal("ui", { notifications: { warn } });
  vi.stubGlobal("foundry", {
    abstract: { TypeDataModel: class {} },
    data: { fields: new Proxy({}, { get: () => class {} }) },
    applications: {
      api: { DialogV2: { confirm: vi.fn() }, HandlebarsApplicationMixin: (Base) => class extends Base {} },
      apps: { FilePicker: { implementation: FilePicker } },
      handlebars: { loadTemplates },
      sheets: { ActorSheetV2: FakeSheet },
    },
    documents: { Item: { implementation: { create, createDialog: create, defaultName: () => "New" } } },
    utils: { debounce, fromUuidSync: (uuid) => documents.get(uuid) ?? null, getProperty: read },
  });
}

/** Somebody looks. `useItem` and the rolls are those of the system's API. */
export function stubGame({ isGM = false, language = "en", fights = [], ...api } = {}) {
  vi.stubGlobal("game", {
    user: { isGM },
    combats: { contents: fights },
    i18n: { localize: sayIn(language) },
    [SYSTEM_ID]: api,
  });
}

export const itemsOf = (list) =>
  Object.assign(new Map(list.map((item) => [item.id, item])), {
    contents: list,
    some: (test) => list.some(test),
    map: (make) => list.map(make),
    filter: (test) => list.filter(test),
  });

const UNIT = () => ({
  ...{ health: { value: 1, max: 3 }, defense: 4, effectiveDefense: 4, powerScale: 0, enableEdit: false },
  ...{ strikeDice: 3, chargeDice: 0, threatDice: 1, reroll: 2, edgeDice: 0, guardDice: 0, turns: 1 },
  ...{ counter: { value: 0, name: "" }, isDefeated: false },
});
const SYSTEMS = {
  character: () => ({
    ...UNIT(),
    ...{ actionDice: 1, actionDiceMax: 2, race: "", profession: "", passion: "", background: "" },
    traits: { trait1: { name: "" }, trait2: { name: "" }, trait3: { name: "" } },
  }),
  adversity: UNIT,
  ally: UNIT,
  vehicle: () => ({ ...UNIT(), chargeDiceMax: 10 }),
  goal: () => ({
    ...{ difficulty: 6, progressDice: 2, repeatable: false, completed: false, completions: 0, loomingTurns: 0 },
    get progressPercent() {
      return this.difficulty > 0 ? Math.floor((this.progressDice / this.difficulty) * 100) : 0;
    },
  }),
};

/**
 * An actor with its tokens.
 * @param {object} of
 * @param {string} of.type
 * @param {number} [of.level]        What the player may do with it.
 * @param {number} [of.disposition]  Of all its tokens, or of its prototype when there is none.
 * @param {"linked"|"unlinked"|"none"|"split"} [of.tokens]  "split": linked ones on both sides.
 */
export function makeActor({ type, level = 3, disposition = 1, tokens = "linked", system = {}, items = [], ...more }) {
  const values = Object.defineProperties(SYSTEMS[type](), Object.getOwnPropertyDescriptors(system));
  values._source = values;
  const isToken = tokens === "unlinked";
  const actor = {
    ...{ name: "Hero", img: "hero.webp", type, uuid: "Actor.hero", documentName: "Actor", pack: null, isToken },
    ...{ system: values, items: itemsOf(items), appliedEffects: [], effects: [], statuses: new Set() },
    level,
    prototypeToken: { disposition, actorLink: !isToken },
    testUserPermission: (user, wanted) => user.isGM || actor.level >= LEVELS[wanted],
    get isOwner() {
      return actor.testUserPermission(globalThis.game.user, "OWNER");
    },
    toggleStatusEffect: vi.fn(),
    update: vi.fn(async (changes) => {
      const { system: whole, ...rest } = changes;
      for (const [path, value] of Object.entries(rest)) {
        const keys = path.split(".");
        const last = keys.pop();
        read(actor, keys.join(".") || "self")[last] = value;
      }
      Object.assign(values, whole);
    }),
    ...more,
  };
  actor.self = actor;
  actor._source = { img: actor.img, name: actor.name, system: values };
  const tokenOf = (id, side) => ({
    ...{ id, uuid: `Token.${id}`, documentName: "Token", name: "Masked", disposition: side, hidden: false },
    ...{ actor, baseActor: actor, parent: null },
  });
  const sides = { none: [], split: [1, -1] }[tokens] ?? [disposition];
  actor.tokens = sides.map((side, i) => tokenOf(`t${i}`, side));
  actor.token = isToken ? actor.tokens[0] : null;
  actor.getDependentTokens = () => actor.tokens;
  for (const item of items) Object.assign(item, { parent: actor, actor });
  documents.set(actor.uuid, actor);
  return actor;
}

const itemOf = (type, system, id = type) => ({
  ...{ id, uuid: `Item.${id}`, name: `A ${type}`, type, img: `${type}.webp`, sort: 5, system },
  sheet: { render: vi.fn() },
});
/** A card of its own, a basic one, a trait and a resistance. */
export const makeItems = () => [
  itemOf("strike", { basic: false, cost: 0, description: "", hasScripts: true }),
  itemOf("achievement", { basic: true, cost: 0, description: "", hasScripts: false }),
  itemOf("skill", { rating: 3 }),
  itemOf("resistance", { rating: 2 }),
];

/** The actions of a window with those it inherits, as Foundry merges them. */
export function actionsOf(Sheet) {
  const { DEFAULT_OPTIONS } = Sheet;
  const above = Object.getPrototypeOf(Sheet);
  return { ...("DEFAULT_OPTIONS" in above ? actionsOf(above) : {}), ...DEFAULT_OPTIONS?.actions };
}

/** What a click finds, in the row of an item that is alone in its list or stands among others. */
export const targetOf = (dataset = {}, itemIds = [dataset.itemId]) => ({
  dataset,
  closest() {
    const rows = itemIds.map((itemId) => ({ dataset: { ...dataset, itemId } }));
    for (const row of rows) row.parentElement = { children: rows };
    return rows.find((row) => row.dataset.itemId === dataset.itemId);
  },
  getAttribute: () => null,
  focus() {},
});

/** Until the queue of changes is empty. */
export const settled = () => new Promise((resolve) => setImmediate(resolve));

/** Which parts one drawing draws. */
export async function drawnBy(sheet, isFirstRender = false) {
  const options = { isFirstRender, parts: Object.keys(sheet.constructor.PARTS) };
  await sheet._preRender(await sheet._prepareContext(options), options);
  return options.parts;
}
