/**
 * What somebody has typed into the window of an item and not stored yet. No Foundry and no DOM in here.
 *
 * Only what was typed is remembered, together with what was stored at that moment. So whatever somebody else changes
 * meanwhile shows at once in the other fields, is not overwritten when this is stored, and is told where both changed the
 * same field.
 */
import { parseRollNotation } from "../rules/dice.mjs";

/** Follows a path like "system.gain.r1". */
export const read = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);

const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** A stored value as it stands in a field to write in, which knows one kind of line break. */
export const textOf = (value) => (value === null || value === undefined ? "" : String(value).replace(/\r\n?/g, "\n"));

/** What fits into a number field here. It is far above anything in play, and keeps typing errors out. */
const DIGITS = /^\d{1,6}$/;
/** Where a number may be below 0, it may also be written with its sign. */
const SIGNED = /^[+-]?\d{1,6}$/;

/**
 * What a typed value means.
 * @param {string} path
 * @param {unknown} typed  Text, or what a tick, a list or a table holds.
 * @param {object} field   Of the model.
 * @returns {{ value: unknown } | { problem: { key: string, data?: object } }}
 */
export function understood(path, typed, field) {
  if (typeof typed !== "string") return { value: typed };
  // Foundry stores texts without the space around them.
  const text = typed.trim();
  if (path === "name") return text ? { value: text } : { problem: { key: "Name" } };
  if (path === "system.roll") {
    try {
      parseRollNotation(text);
      return { value: text };
    } catch {
      return { problem: { key: "Roll" } };
    }
  }
  if (!field.integer) return { value: text };
  if (!text && field.nullable) return { value: null };
  const least = field.min ?? 0;
  const number = text.replace("−", "-");
  if ((least < 0 ? SIGNED : DIGITS).test(number) && Number(number) >= least) return { value: Number(number) };
  return { problem: { key: field.nullable ? "NumberOrNone" : "Number", data: { least } } };
}

export class Draft {
  /** @type {Map<string, { typed: unknown, before: string }>} `before` is what was stored when it was typed, as JSON. */
  #typed = new Map();
  /** Fields whose problems are told: not while somebody is still in the middle of a number. */
  #told = new Set();
  #stored;
  #fieldAt;

  /**
   * @param {(path: string) => unknown} stored   What the document holds now.
   * @param {(path: string) => object|undefined} fieldAt  The field of the model. What the model does not have is not stored.
   */
  constructor(stored, fieldAt) {
    this.#stored = stored;
    this.#fieldAt = fieldAt;
  }

  type(path, typed) {
    const stored = this.#stored(path);
    const isBack = typeof typed === "string" ? typed === textOf(stored) : isSame(typed, stored);
    if (isBack) return this.forget(path);
    const before = this.#typed.get(path)?.before ?? JSON.stringify(stored ?? null);
    this.#typed.set(path, { typed, before });
    if (!this.#problem(path)) this.#told.delete(path);
  }

  /** From now on, what is wrong with it is told. */
  tell(path) {
    this.#told.add(path);
  }

  /** Back to what is stored. */
  forget(path) {
    this.#typed.delete(path);
    this.#told.delete(path);
  }

  clear() {
    this.#typed.clear();
    this.#told.clear();
  }

  /** What the field shows. */
  typed(path) {
    const found = this.#typed.get(path);
    return found ? found.typed : this.#stored(path);
  }

  #understood(path) {
    return understood(path, this.#typed.get(path).typed, this.#fieldAt(path) ?? {});
  }

  #problem(path) {
    return this.#understood(path).problem ?? null;
  }

  /** What the field means: as typed, or as stored while that makes no sense. */
  value(path) {
    const { value = this.#stored(path) } = this.#typed.has(path) ? this.#understood(path) : {};
    return value;
  }

  /**
   * @returns {{ typed: unknown, problem: { key: string, data?: object }|null, isOverwriting: boolean, stored: unknown }}
   *   `isOverwriting`: somebody else has changed it since, and storing would undo that.
   */
  state(path) {
    const typed = this.typed(path);
    const stored = this.#stored(path);
    const drafted = this.#typed.get(path);
    if (!drafted) {
      const { problem = null } = understood(path, textIfShown(typed), this.#fieldAt(path) ?? {});
      return { typed, problem, isOverwriting: false, stored };
    }
    const isOverwriting = drafted.before !== JSON.stringify(stored ?? null) && !isSame(this.value(path), stored);
    return { typed, problem: this.#told.has(path) ? this.#problem(path) : null, isOverwriting, stored };
  }

  /** Paths that hold something wrong, in the order in which they were typed. */
  get wrong() {
    return [...this.#typed.keys()].filter((path) => this.#problem(path));
  }

  get isDirty() {
    return this.wrong.length > 0 || Object.keys(this.changes()).length > 0;
  }

  /** What to store: path to value. Nothing that is wrong, nothing that is stored already. */
  changes() {
    const changes = {};
    for (const path of this.#typed.keys()) {
      if (!this.#fieldAt(path) || this.#problem(path)) continue;
      const value = this.value(path);
      if (!isSame(value, this.#stored(path))) changes[path] = value;
    }
    return changes;
  }

  /** The item as it would be. @param {{ name: string, img: string, system: object }} source  As it is stored. */
  applied({ name, img, system }) {
    const item = structuredClone({ name, img, system });
    for (const path of this.#typed.keys()) {
      const keys = path.split(".");
      const last = keys.pop();
      let node = item;
      for (const key of keys) node = node[key] ??= {};
      node[last] = this.value(path);
    }
    return item;
  }
}

/** Only what is written by hand can be wrong as it is stored. */
const textIfShown = (value) => (value !== null && typeof value === "object" ? value : textOf(value));
