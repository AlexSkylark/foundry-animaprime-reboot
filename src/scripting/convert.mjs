/**
 * Turns the scripts of a legacy action card into blocks. The text is read, never run, and only what is certain to mean
 * the same is converted: the forms found in a real world (WP-003 §4), with other pools, numbers and conditions.
 * Converted cards do what the legacy cards did, so a script that never ran is dropped.
 */
import { ACTION_TYPES } from "../config/constants.mjs";
import { CONDITIONS } from "../rules/conditions.mjs";
import { LIMITS, STATS, emptyScript } from "./registry.mjs";
import { validateScript } from "./validate.mjs";

/**
 * @typedef {object} Conversion
 * @property {import("./registry.mjs").Script|null} script  null when any part was not understood: half a script could
 *   take without giving. Empty when the card had none.
 * @property {{ slot: import("./registry.mjs").Slot, text: string }[]} unconverted  From where the reading stopped.
 * @property {{ slot: import("./registry.mjs").Slot, text: string }[]} dropped  Scripts that never ran.
 */

/** Which cards ran each script in the legacy system (attack-roll.js, AnimaPrime.js), a boost's with a later action. */
const RAN = {
  requirements: ACTION_TYPES,
  before: ["strike", "achievement", "boost"],
  after: ACTION_TYPES.filter((type) => type !== "boost"),
};

/** Legacy names of the numbers a script may read. The pools that came later did not exist, or no surveyed card used them. */
const STAT_OF = Object.fromEntries(
  STATS.filter(({ id }) =>
    ["strike", "charge", "threat", "focus", "progress", "focusMax", "difficulty"].includes(id),
  ).map(({ id, path }) => [path, id]),
);

/**
 * @param {{ type: string, scriptValidations?: string, scriptBeforeResolve?: string, scriptAfterResolve?: string }} card
 * @returns {Conversion}
 */
export function convertLegacyScripts({ type, scriptValidations, scriptBeforeResolve, scriptAfterResolve }) {
  if (!ACTION_TYPES.includes(type)) throw new TypeError(`"${type}" is not an action card`);
  const texts = { requirements: scriptValidations, before: scriptBeforeResolve, after: scriptAfterResolve };
  const script = emptyScript();
  const unconverted = [];
  const dropped = [];

  for (const [slot, value] of Object.entries(texts)) {
    const text = String(value ?? "").trim();
    if (!text) continue;
    if (!RAN[slot].includes(type)) {
      dropped.push({ slot, text });
      continue;
    }
    const reader = new Reader(text, slot);
    const blocks = slot === "requirements" ? readRequirements(text) : reader.statements();
    const rest = blocks ? null : slot === "requirements" ? text : reader.rest;
    if (rest) unconverted.push({ slot, text: rest });
    else script[slot] = blocks;
  }

  // Too long a text or number, too many statements, a change of what is no pool, or bonus dice after the roll.
  for (const slot of new Set(validateScript(script, { actionType: type }).map(({ path }) => path[0]))) {
    unconverted.push({ slot, text: String(texts[slot]).trim() });
  }
  return { script: unconverted.length ? null : script, unconverted, dropped };
}

/** The legacy validations: `{ "script": …, "message": … }` objects separated by commas. */
function readRequirements(text) {
  let list;
  try {
    list = JSON.parse(`[${text.replaceAll("\n", "").replaceAll("\t", "")}]`);
  } catch {
    return null;
  }
  const blocks = list.map((entry) => {
    const { script, message } = entry ?? {};
    const isKnown = typeof script === "string" && typeof message === "string" && Object.keys(entry).length === 2;
    const test = isKnown && new Reader(script, "requirements").condition();
    return test && { type: "require", test, message };
  });
  return blocks.every(Boolean) ? blocks : null;
}

const TOKEN = /[A-Za-z_$][\w$]*|\d+|"[^"\\\n\r]*"|'[^'\\\n\r]*'|[-+*/%=!<>&|^]+|\S/g;
const COMPARISON = {
  "==": "equal",
  "===": "equal",
  "!=": "notEqual",
  "!==": "notEqual",
  ">=": "atLeast",
  "<=": "atMost",
  ">": "more",
  "<": "less",
};
const ASSIGNMENT = { "+=": "add", "-=": "remove", "=": "set" };
const from = (table) => (text) => (Object.hasOwn(table, text) ? table[text] : null);

/** Recognises a handful of JavaScript forms. Every method returns null, or false, when the text is anything else. */
class Reader {
  constructor(text, slot) {
    this.text = text;
    this.slot = slot;
    this.tokens = [...text.matchAll(TOKEN)].map((match) => ({ text: match[0], index: match.index }));
    this.next = 0;
    /** Where the statement being read began. */
    this.start = 0;
  }

  get rest() {
    return this.text.slice(this.tokens[this.start].index);
  }

  /** Consumes the given tokens, all or none. */
  take(...texts) {
    if (!texts.every((text, i) => this.tokens[this.next + i]?.text === text)) return false;
    this.next += texts.length;
    return true;
  }

  /** Consumes one token that `accept` turns into something. */
  read(accept) {
    const value = accept(this.tokens[this.next]?.text ?? "") ?? null;
    if (value !== null) this.next += 1;
    return value;
  }

  /* ---- Statements ---- */

  /** Before the roll the script ran for whoever rolled, and only a GM's client wrote to the targets. */
  get canChangeTarget() {
    return this.slot === "after";
  }

  statements() {
    const blocks = [];
    while (this.next < this.tokens.length) {
      this.start = this.next;
      const block = this.bonusDice(blocks) || this.addCondition() || this.assignment();
      if (!block || !this.statementEnds() || blocks.length === LIMITS.size) return null;
      blocks.push(block);
    }
    return blocks;
  }

  /** A semicolon, a new line or the end. */
  statementEnds() {
    if (this.take(";") || this.next === this.tokens.length) return true;
    const last = this.tokens[this.next - 1];
    return this.text.slice(last.index, this.tokens[this.next].index).includes("\n");
  }

  /** `for (let target of targets) dialogOptions.push({ bonusDice: 2 })` */
  bonusDice(previous) {
    // The entries of dialogOptions belong to the targets by position, so a second loop added nothing.
    if (previous.some(({ type }) => type === "forEachTarget")) return null;
    if (!this.take("for", "(", "let", "target", "of", "targets", ")", "dialogOptions", ".", "push", "(", "{"))
      return null;
    if (!this.take("bonusDice", ":")) return null;
    const amount = this.number();
    // The interpreter would give fewer dice than the card did.
    if (!amount || amount.number > LIMITS.dice || !this.take("}", ")")) return null;
    return { type: "forEachTarget", blocks: [{ type: "addDice", amount }] };
  }

  /** `addCondition(target, "supported")`. On `self` it threw an error. */
  addCondition() {
    if (!this.canChangeTarget || !this.take("addCondition", "(") || this.who() !== "target" || !this.take(","))
      return null;
    const condition = this.read((text) => CONDITIONS.find(({ id }) => text === `"${id}"` || text === `'${id}'`)?.id);
    if (!condition || !this.take(")")) return null;
    return { type: "changeCondition", who: "target", change: "add", condition };
  }

  /** `self.strikeDice += 1`, `self.actionDice = self.actionDiceMax` */
  assignment() {
    const pool = this.stat();
    if (!pool || (pool.who === "target" && !this.canChangeTarget)) return null;
    const change = this.read(from(ASSIGNMENT));
    const amount = change && (this.number() || this.stat());
    return amount ? { type: "changePool", who: pool.who, change, amount, pool: pool.stat } : null;
  }

  /* ---- Conditions and values ---- */

  /** The whole text as one comparison. */
  condition() {
    const count = this.take("targets", ".", "length") ? { type: "targetCount" } : null;
    const left = count ?? this.stat();
    const operator = left && this.read(from(COMPARISON));
    const right = operator && (this.number() || (count ? null : this.stat()));
    if (!right || this.next < this.tokens.length) return null;
    // A number the unit does not have never equals another here, but in JavaScript two missing ones do.
    if (!count && (operator === "notEqual" || (operator === "equal" && right.type === "stat"))) return null;
    return { type: "compare", left, operator, right };
  }

  number() {
    const number = this.read((text) => (/^(0|[1-9]\d*)$/.test(text) ? Number(text) : null));
    return number === null ? null : { type: "number", number };
  }

  stat() {
    const who = this.who();
    if (!who || !this.take(".")) return null;
    const stat = this.read(from(STAT_OF));
    return stat && { type: "stat", who, stat };
  }

  /** `target` was the first target. It did not exist in the validations. */
  who() {
    if (this.take("self")) return "self";
    if (this.take("targets", "[", "0", "]")) return "target";
    return this.slot !== "requirements" && this.take("target") ? "target" : null;
  }
}
