/** A script being worked on: what is stored, what was changed since, the way back, and changes made elsewhere. Pure. */
import { emptyScript } from "../scripting/registry.mjs";
import { isRecord, read } from "./script-tree.mjs";

/** @typedef {import("./script-tree.mjs").Path} Path */

const MOST_STEPS = 200;

/** Whether two pieces of plain data say the same, in whatever order their fields are. */
export function isSame(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && isSame(a[key], b[key]));
}

/**
 * The place to go on from after the script became another one: the chosen block where it stands unchanged, otherwise the
 * list around it. Another block may have its place now, and nobody chose that one.
 * @param {object} old
 * @param {object} next
 * @param {Path} at
 * @returns {Path}
 */
export function placeAfter(old, next, at) {
  const isBlock = typeof at.at(-1) === "number";
  return isBlock && !isSame(read(old, at), read(next, at)) ? at.slice(0, -1) : at;
}

/** A copy with all three slots, as a card stores it. What is no script stays as it is, for the editor to say so. */
const whole = (script) =>
  isRecord(script) ? { ...emptyScript(), ...structuredClone(script) } : (script ?? emptyScript());

export class ScriptDraft {
  /** Each step is a script and the place that was chosen then. */
  #steps;
  #now = 0;
  #stored;
  /** What was given away to be stored, until it is. */
  #sent = null;

  /** Stored elsewhere while there were changes here. The GM chooses: `keepMine` or `takeTheirs`. */
  conflict = null;

  constructor(stored) {
    this.#stored = whole(stored);
    this.#steps = [{ script: this.#stored, at: null }];
  }

  get script() {
    return this.#steps[this.#now].script;
  }

  /** The place chosen at the last change. @returns {Path|null} */
  get at() {
    return this.#steps[this.#now].at;
  }

  get isChanged() {
    return !isSame(this.script, this.#stored);
  }

  get canUndo() {
    return this.#now > 0;
  }

  get canRedo() {
    return this.#now < this.#steps.length - 1;
  }

  /** @returns {boolean} whether it changes anything */
  change(script, at = this.at) {
    if (isSame(script, this.script)) return false;
    this.#steps = [...this.#steps.slice(0, this.#now + 1), { script, at }].slice(-MOST_STEPS);
    this.#now = this.#steps.length - 1;
    return true;
  }

  undo() {
    if (this.canUndo) this.#now -= 1;
  }

  redo() {
    if (this.canRedo) this.#now += 1;
  }

  /** The script to be stored. When it arrives as stored, it is no change from elsewhere. */
  send() {
    this.#sent = this.script;
    return this.#sent;
  }

  /** Whether this is another script than the one last known to be stored. */
  isNews(stored) {
    return !isSame(whole(stored), this.#stored);
  }

  /**
   * Tells what is stored now.
   * @returns {"same"|"taken"|"conflict"}  `taken`: it was changed elsewhere, nothing was here, so it stands here too.
   */
  receive(stored) {
    if (!this.isNews(stored)) return "same";
    const next = whole(stored);
    const { isChanged } = this;
    const isSent = this.#sent !== null && isSame(next, this.#sent);
    const isOurs = isSent || isSame(next, this.script);
    if (isSent) this.#sent = null;
    this.#stored = next;
    this.conflict = null;
    if (isOurs) return "same";
    if (!isChanged) {
      this.change(next);
      return "taken";
    }
    this.conflict = next;
    return "conflict";
  }

  /** Goes on with what is here. Storing it replaces the other one. */
  keepMine() {
    this.conflict = null;
  }

  /** Can be undone. */
  takeTheirs() {
    const theirs = this.conflict;
    this.conflict = null;
    if (theirs) this.change(theirs);
  }
}
