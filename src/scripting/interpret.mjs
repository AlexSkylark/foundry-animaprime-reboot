/** Runs a script on plain values and returns what should happen. It changes nothing it is given. */
import { calculate, compare } from "./operators.mjs";
import { LIMITS, ROLL_NUMBERS, ROLL_RESULTS, SLOTS, STATS, completeBlocks } from "./registry.mjs";
import { findTargetNeed } from "./target-need.mjs";
import { validateScript } from "./validate.mjs";

/**
 * @typedef {object} Unit
 * @property {string} id                Whatever the caller tells units apart by. The same id is the same unit, so an
 *   owner who targets itself, or two tokens of one actor, share their pools.
 * @property {string} type              Actor type.
 * @property {object} system            The actor's stored data as a plain object.
 * @property {Iterable<string>} conditions  Ids of the conditions it is under.
 *
 * @typedef {object} Context
 * @property {string} actionType        Type of the card the script is on; "boost" for a boost's, whatever it boosts.
 * @property {Unit} self
 * @property {Unit[]} targets
 * @property {object[]} [rolls]         After the roll: outcomes of src/rules, one per target. A maneuver has just one.
 *
 * @typedef {object} RunResult
 * @property {"done"|"refused"|"failed"} status  `refused`: the script says no, or needs a target and there is none.
 *   `failed`: the script is invalid or ran into a limit. Neither returns any change, die or note.
 * @property {string|null} message      Why, when not done: what the GM wrote, or else a localization key.
 * @property {(string|number)[]|null} path  The block that ended it, when not done.
 * @property {import("./validate.mjs").Problem[]} problems  Of an invalid script.
 * @property {{ unit: string, path: string, value: number }[]} changes  Final values, one per unit and path.
 * @property {{ unit: string, condition: string, active: boolean }[]} conditions
 * @property {number[]} dice            Bonus dice for the roll against each target, in the order of `targets`.
 * @property {{ text: string, target: number|null }[]} notes  `target` is an index, for a note inside `forEachTarget`.
 * @property {{ path: (string|number)[], unit: string }[]} skipped  Pool changes left out because the unit does not
 *   have that pool, or the amount depends on a number that does not exist.
 */

const KEY = "ANIMAPRIME.Script.Result.";

/** Ends a run from any depth. */
class End extends Error {
  constructor(status, reason, path, message = "") {
    super(reason);
    Object.assign(this, { status, reason, path, text: message });
  }
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const byId = (list, id) => list.find((item) => item.id === id);

/** The number at a dotted path, null when there is none. */
function numberAt(data, path) {
  const value = path.split(".").reduce((inner, key) => inner?.[key], data);
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  return clamp(Math.trunc(value), -LIMITS.result, LIMITS.result);
}

/**
 * Runs one slot of a script.
 * @param {unknown} script
 * @param {import("./registry.mjs").Slot} slot
 * @param {Context} context
 * @returns {RunResult}
 */
export function runScript(script, slot, context) {
  if (!Object.hasOwn(SLOTS, slot)) throw new TypeError(`"${slot}" is not a script slot`);
  const problems = validateScript(script, context);
  if (problems.length) return ended("failed", problems[0].reason, problems[0].path, problems);

  const blocksOf = (name) =>
    Object.hasOwn(script, name) ? completeBlocks(script[name], { slot: name, actionType: context.actionType }) : [];
  const run = new Run(slot, context);
  try {
    run.blocks(blocksOf(slot), [slot]);
  } catch (end) {
    if (!(end instanceof End)) throw end;
    if (end.status !== "done") return ended(end.status, end.text || KEY + end.reason, end.path);
  }
  // A card that will need a target is refused before anything is spent. A boost's blocks run with the action it boosts,
  // which has targets of its own.
  if (slot === "requirements" && !context.targets.length && context.actionType !== "boost") {
    for (const later of ["before", "after"]) {
      const index = findTargetNeed(blocksOf(later));
      if (index >= 0) return ended("refused", `${KEY}noTarget`, [later, index]);
    }
  }
  return run.result();
}

/** A result without any effect. */
const ended = (status, message, path, problems = []) => {
  return { status, message, path, problems, changes: [], conditions: [], dice: [], notes: [], skipped: [] };
};

/**
 * The context as it is once the changes of a run are made, for whatever runs next.
 * @param {Context} context
 * @param {RunResult} result
 * @returns {Context}
 */
export function advance(context, { changes, conditions }) {
  const update = (unit) => {
    const system = structuredClone(unit.system);
    for (const change of changes) {
      if (change.unit !== unit.id) continue;
      const keys = change.path.split(".").slice(1);
      const last = keys.pop();
      keys.reduce((data, key) => data[key], system)[last] = change.value;
    }
    const active = new Set(unit.conditions);
    for (const change of conditions) {
      if (change.unit === unit.id) active[change.active ? "add" : "delete"](change.condition);
    }
    return { ...unit, system, conditions: [...active] };
  };
  return { ...context, self: update(context.self), targets: context.targets.map(update) };
}

/* -------------------------------------------- */
/*  One run                                     */
/* -------------------------------------------- */

/** Executes valid, completed blocks against working copies of the units' numbers. */
class Run {
  constructor(slot, { actionType, self, targets, rolls = [] }) {
    this.place = { slot, actionType };
    this.self = self;
    this.targets = targets;
    this.rolls = rolls;
    this.steps = 0;
    /** Index of the target at hand inside `forEachTarget`. */
    this.current = null;
    /** Working copies by unit id. */
    this.units = new Map();
    this.dice = targets.map(() => 0);
    this.notes = [];
    this.skipped = [];
  }

  /* ---- Control flow ---- */

  blocks(list, path) {
    list.forEach((block, i) => this.block(block, [...path, i]));
  }

  block(block, path) {
    this.step(path);
    switch (block.type) {
      case "if": {
        const taken = block.branches.findIndex(({ test }) => this.test(test, path));
        if (taken >= 0) return this.blocks(block.branches[taken].blocks, [...path, "branches", taken, "blocks"]);
        return this.blocks(block.else, [...path, "else"]);
      }
      case "forEachTarget": {
        const outer = this.current;
        for (let i = 0; i < this.targets.length; i++) {
          this.step(path);
          this.current = i;
          this.blocks(block.blocks, [...path, "blocks"]);
        }
        this.current = outer;
        return;
      }
      case "repeat": {
        const times = this.value(block.times, path) ?? 0;
        if (times > LIMITS.repeats) throw new End("failed", "tooManyRepeats", path);
        for (let i = 0; i < times; i++) {
          this.step(path);
          this.blocks(block.blocks, [...path, "blocks"]);
        }
        return;
      }
      case "stop":
        throw new End("done", "stopped", path);
      case "require":
        if (this.test(block.test, path)) return;
        throw new End("refused", "requirementNotMet", path, block.message.trim());
      case "changePool":
        return this.changePool(block, path);
      case "addDice":
        return this.addDice(this.value(block.amount, path) ?? 0);
      case "changeCondition": {
        const { active } = this.unit(block.who, path);
        if (block.change === "add") active.add(block.condition);
        else active.delete(block.condition);
        return;
      }
      case "note":
        return this.note(block.text.trim());
      default:
        throw new Error(`The block "${block.type}" is in the registry but the interpreter does not know it`);
    }
  }

  step(path) {
    this.steps += 1;
    if (this.steps > LIMITS.steps) throw new End("failed", "tooManySteps", path);
  }

  /* ---- Operations ---- */

  changePool({ who, change, amount, pool }, path) {
    const unit = this.unit(who, path);
    const before = this.read(unit, pool);
    const by = this.value(amount, path);
    if (before === null || by === null) {
      this.skipped.push({ path, unit: unit.id });
      return;
    }
    const after = change === "set" ? by : change === "add" ? before + by : before - by;
    unit.numbers.set(pool, clamp(after, 0, LIMITS.result));
  }

  /** Inside `forEachTarget` the dice are for the target at hand, elsewhere for every roll. */
  addDice(amount) {
    this.dice = this.dice.map((dice, i) => (this.current === null || this.current === i ? dice + amount : dice));
  }

  note(text) {
    const target = this.current;
    if (!text || this.notes.some((note) => note.text === text && note.target === target)) return;
    this.notes.push({ text, target });
  }

  /* ---- Values and tests ---- */

  /** @returns {number|null}  null when it depends on a number the unit or roll does not have. */
  value(node, path) {
    switch (node.type) {
      case "number":
        return node.number;
      case "stat":
        return this.read(this.unit(node.who, path), node.stat);
      case "targetCount":
        return this.targets.length;
      case "roll":
        return numberAt(this.roll, byId(ROLL_NUMBERS, node.result).path);
      case "math": {
        const left = this.value(node.left, path);
        const right = this.value(node.right, path);
        return left === null || right === null ? null : calculate(node.operator, left, right);
      }
      default:
        throw new Error(`The value "${node.type}" is in the registry but the interpreter does not know it`);
    }
  }

  /** @returns {boolean} */
  test(node, path) {
    switch (node.type) {
      case "compare": {
        const left = this.value(node.left, path);
        const right = this.value(node.right, path);
        return left !== null && right !== null && compare(node.operator, left, right);
      }
      case "hasCondition":
        return this.unit(node.who, path).active.has(node.condition);
      case "isType":
        return this.unit(node.who, path).type === node.actorType;
      case "roll":
        return this.roll?.[byId(ROLL_RESULTS, node.result).path] === true;
      case "all":
        return node.tests.every((test) => this.test(test, path));
      case "any":
        return node.tests.some((test) => this.test(test, path));
      case "not":
        return !this.test(node.test, path);
      default:
        throw new Error(`The test "${node.type}" is in the registry but the interpreter does not know it`);
    }
  }

  /* ---- Units ---- */

  /** Outside `forEachTarget`, "the target" is the first one. */
  unit(who, path) {
    const unit = who === "self" ? this.self : this.targets[this.current ?? 0];
    if (!unit) throw new End("refused", "noTarget", path);
    if (!this.units.has(unit.id)) {
      const { id, type, system, conditions } = unit;
      this.units.set(id, {
        id,
        type,
        system,
        numbers: new Map(),
        held: new Set(conditions),
        active: new Set(conditions),
      });
    }
    return this.units.get(unit.id);
  }

  read(unit, stat) {
    return unit.numbers.get(stat) ?? numberAt(unit.system, byId(STATS, stat).path);
  }

  /** The outcome against the target at hand. A maneuver has one roll, whoever the target is. */
  get roll() {
    return this.rolls[this.place.actionType === "maneuver" ? 0 : (this.current ?? 0)];
  }

  /** @returns {RunResult} */
  result() {
    const changes = [];
    const conditions = [];
    for (const { id, system, numbers, held, active } of this.units.values()) {
      for (const [stat, value] of numbers) {
        const { path } = byId(STATS, stat);
        if (value !== numberAt(system, path)) changes.push({ unit: id, path: `system.${path}`, value });
      }
      for (const condition of active) if (!held.has(condition)) conditions.push({ unit: id, condition, active: true });
      for (const condition of held) if (!active.has(condition)) conditions.push({ unit: id, condition, active: false });
    }
    const dice = this.dice.map((count) => clamp(count, 0, LIMITS.dice));
    return { ...ended("done", null, null), changes, conditions, dice, notes: this.notes, skipped: this.skipped };
  }
}
