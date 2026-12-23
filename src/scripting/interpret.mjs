/** Runs a script on plain values and returns what should happen. It changes nothing it is given. */
import { conditionStrength } from "../rules/conditions.mjs";
import { renew } from "../rules/durations.mjs";
import { hasAllWounds } from "../rules/fallen.mjs";
import { threatReadout } from "../rules/readouts.mjs";
import { effectiveDefense } from "../rules/strike.mjs";
import { poolsAfterWound } from "../rules/wounds.mjs";
import { calculate, compare } from "./operators.mjs";
import { questionId } from "./questions.mjs";
import {
  LIMITS,
  READOUTS,
  ROLL_CHANGES,
  ROLL_NUMBERS,
  ROLL_RESULTS,
  SLOTS,
  STATS,
  completeBlocks,
} from "./registry.mjs";
import { findTargetNeed } from "./target-need.mjs";
import { validateScript } from "./validate.mjs";

/**
 * @typedef {object} Unit
 * @property {string} id                Whatever the caller tells units apart by. The same id is the same unit, so an
 *   owner who targets itself, or two tokens of one actor, share their pools.
 * @property {string} type              Actor type.
 * @property {object} system            The actor's stored data as a plain object.
 * @property {Iterable<string>} conditions  Ids of the conditions it is under.
 * @property {Record<string, number>} [strengths]  Of those conditions that have a number, by id.
 * @property {Record<string, import("../rules/durations.mjs").Lasts>} [lasting]  Of those that end by themselves, by id.
 * @property {import("../rules/sides.mjs").Side} [side]
 * @property {boolean} [isFallen]       It is knocked out. Its wounds say so by themselves, the GM's mark has to be told.
 *
 * @typedef {object} Context
 * @property {string} actionType        Type of the card the script is on; "boost" for a boost's, whatever it boosts.
 * @property {boolean} [raisesFallen]  Whether that card can bring back the knocked out. Of a boost and its action, each its own.
 * @property {Unit} self
 * @property {Unit[]} targets
 * @property {Unit[]} [units]           Everyone in the fight, the user included, no goals. The fallen may be in it: they are
 *   left out of groups and counts.
 * @property {number} [round]           Missing outside a fight.
 * @property {{ unit: string, mark: string }|null} [turn]  Whose turn it is, and what tells it from all others.
 * @property {string} [boosted]         For a boost: the type of the card it boosts.
 * @property {object[]} [rolls]         After the roll: outcomes of src/rules, one per target. A maneuver has just one.
 * @property {string} [fires]           What sets the card off, "" when it is used by hand. Missing: not checked.
 * @property {Unit|null} [cause]        Of a card that fired: who did what set it off, if anybody.
 * @property {number} [eventWounds]     And how many wounds that was.
 * @property {string} [card]            Tells the card from others, for the `id` of a choice.
 * @property {{ id: string, chosen: number|number[] }[]} [answers]  To what `needsChoice` asked for so far, in order. Anything
 *   may be given: what does not fit is asked for again.
 * @property {number[][]} [faces]       What `needsRoll` asked for so far, in order. Kept with the action, a repeat gives the
 *   same result.
 *
 * @typedef {object} RunResult
 * @property {"done"|"refused"|"failed"|"needsRoll"|"needsChoice"} status  `refused`: the requirements say no, or need a target
 *   and there is none. Nothing else does: once a card has begun, a block that finds no target does nothing.
 *   `failed`: the script is invalid or ran into a limit. `needsRoll`: roll what `roll` says, put the faces in
 *   `faces[roll.index]` and run it again. `needsChoice`: the same with `choice` and `answers`. None of these returns any
 *   change, die or note.
 * @property {string|null} message      Why, when not done: what the GM wrote, or else a localization key.
 * @property {(string|number)[]|null} path  The block that ended it, when not done.
 * @property {import("./validate.mjs").Problem[]} problems  Of an invalid script.
 * @property {{ unit: string, path: string, value: number }[]} changes  Final values, one per unit and path.
 * @property {{ index: number, dice: number, sides: number }|null} roll  For `needsRoll`.
 * @property {Choice|null} choice  For `needsChoice`.
 * @property {number} asked            How many answers it has used, also when it was refused or failed.
 * @property {{ unit: string, condition: string, active: boolean, strength?: number,
 *   lasts?: import("../rules/durations.mjs").Lasts }[]} conditions  With a strength when the script gave one; otherwise it is
 *   the rules' own. Without `lasts` it has no end.
 * @property {number[]} dice            Bonus dice for the roll against each target, in the order of `targets`. A maneuver
 *   has one number. The next four are alike:
 * @property {number[]} modifier        To add to the flat modifier.
 * @property {number[]} ignoredResistance  Points of resistance that do not count.
 * @property {number[]} extraWounds     Wounds to add if the strike hits.
 * @property {number[]} abilityFactor   What to multiply the ability dice by; a weakness makes it 2 anyway.
 * @property {string[]} disarmed        Units whose armed boost is lost.
 * @property {{ unit: string, extra: number, lost: number, more: number }[]} turns  Turns that units get in this round, next turns
 *   they lose, and more actions in the turn in progress.
 * @property {string[]} raised          Units brought back: the GM's defeat mark on them has to go, wherever it is.
 * @property {{ text: string, target: number|null }[]} notes  `target` is an index, for a note inside `forEachTarget`.
 * @property {{ path: (string|number)[], unit: string }[]} skipped  Pool changes left out because the unit does not
 *   have that pool, or the amount depends on a number that does not exist, or a healing left out because the unit is
 *   knocked out and the card cannot bring it back.
 * @property {boolean} lacksTarget      A block did nothing because there is no target.
 *
 * @typedef {object} Choice
 * @property {number} index             Its place in `answers`.
 * @property {string} id                The answer repeats it, so that it is not taken for that to another question. It differs
 *   when the card, its script, the user, the unit or target it is about, or what may be chosen is another.
 * @property {(string|number)[]} path   Of the block.
 * @property {"options"|"number"} kind  `chosen` is a list of places in `options`, or a number.
 * @property {string} text              What the GM wrote about it; may be empty.
 * @property {string[]} options
 * @property {number} least             How many options, or the smallest number.
 * @property {number} most
 * @property {number|null} target       Index of the target it is about, inside `forEachTarget`.
 * @property {string|null} unit         Id of the unit it is about, inside `forEachUnit`.
 * @property {boolean} isWrong          An answer was given that the card does not offer.
 */

const KEY = "ANIMAPRIME.Script.Result.";

/** Ends a run from any depth. */
class End extends Error {
  constructor(status, reason, path, { message = "", roll = null, choice = null } = {}) {
    super(reason);
    Object.assign(this, { status, reason, path, text: message, roll, choice });
  }
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
/** Whether an answer, which may be anything, is one that a question allows. */
function fits(chosen, { kind, options, least, most }) {
  const isWithin = (number, from, to) => Number.isInteger(number) && number >= from && number <= to;
  if (kind === "number") return isWithin(chosen, least, most);
  return (
    Array.isArray(chosen) &&
    isWithin(chosen.length, least, most) &&
    new Set(chosen).size === chosen.length &&
    [...chosen].every((i) => isWithin(i, 0, options.length - 1))
  );
}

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
  const run = new Run(script, slot, context);
  try {
    run.blocks(blocksOf(slot), [slot]);
  } catch (end) {
    if (!(end instanceof End)) throw end;
    if (end.roll) return { ...ended("needsRoll", null, end.path), roll: end.roll };
    if (end.choice) return { ...ended("needsChoice", null, end.path), choice: end.choice };
    if (end.status !== "done")
      return { ...ended(end.status, end.text || KEY + end.reason, end.path), asked: run.asked };
  }
  // A card that will need a target is refused before anything is spent. A boost that is only being armed has no targets yet:
  // those of the action it is used with are asked for then.
  const isArming = context.actionType === "boost" && !context.boosted;
  if (slot === "requirements" && !context.targets.length && !isArming) {
    for (const later of ["before", "after"]) {
      const index = findTargetNeed(blocksOf(later));
      if (index >= 0) return ended("refused", `${KEY}noTarget`, [later, index]);
    }
  }
  return run.result();
}

/** A result without any effect. */
const ended = (status, message, path, problems = []) => ({
  ...{ status, message, path, problems, roll: null, choice: null, asked: 0, lacksTarget: false },
  ...{ changes: [], conditions: [], notes: [], skipped: [], disarmed: [], raised: [], turns: [] },
  ...Object.fromEntries(ROLL_CHANGES.map(({ id }) => [id, []])),
});

/**
 * The context as it is once the changes of a run are made, for whatever runs next.
 * @param {Context} context
 * @param {RunResult} result
 * @returns {Context}
 */
export function advance(context, { changes, conditions, raised }) {
  const update = (unit) => {
    const system = structuredClone(unit.system);
    for (const change of changes) {
      if (change.unit !== unit.id) continue;
      const keys = change.path.split(".").slice(1);
      const last = keys.pop();
      keys.reduce((data, key) => data[key], system)[last] = change.value;
    }
    const held = conditionsOf(unit);
    for (const change of conditions) {
      if (change.unit !== unit.id) continue;
      if (change.active) held.set(change.condition, { strength: change.strength, lasts: change.lasts ?? null });
      else held.delete(change.condition);
    }
    const isFallen = Boolean(unit.isFallen) && !raised.includes(unit.id);
    const each = (pick) => Object.fromEntries(Array.from(held, ([id, condition]) => [id, pick(condition)]));
    return {
      ...{ ...unit, system, conditions: [...held.keys()], isFallen },
      ...{ strengths: each(({ strength }) => strength), lasting: each(({ lasts }) => lasts) },
    };
  };
  const { self, targets, units = [], cause } = context;
  const next = { ...context, self: update(self), targets: targets.map(update), units: units.map(update) };
  return cause ? { ...next, cause: update(cause) } : next;
}

/** Conditions of a unit: the strength, undefined when it is not known, and how long they last, null without end. */
const conditionsOf = ({ conditions, strengths, lasting }) =>
  new Map(
    Array.from(conditions, (id) => [
      id,
      { strength: numberAt(strengths, id) ?? undefined, lasts: lasting?.[id] ?? null },
    ]),
  );

/* -------------------------------------------- */
/*  One run                                     */
/* -------------------------------------------- */

/** Executes valid, completed blocks against working copies of the units' numbers. */
class Run {
  constructor(script, slot, context) {
    const { actionType, boosted, raisesFallen = false, self, targets, units, round = null, rolls, faces } = context;
    const { cause = null, eventWounds = null, turn = null, answers = [], card = null } = context;
    Object.assign(this, { slot, raisesFallen, self, targets, fighters: units ?? [], round, rolls: rolls ?? [], faces });
    Object.assign(this, { script, card, cause, eventWounds, turn, answers });
    /** How many answers were used, and the number chosen last. */
    this.asked = 0;
    this.chosen = null;
    /** A maneuver has one roll, whoever its targets are. */
    this.hasOneRoll = (boosted ?? actionType) === "maneuver";
    this.steps = 0;
    /** Index of the target at hand inside `forEachTarget`. */
    this.current = null;
    /** The unit in question inside `forEachUnit`. */
    this.member = null;
    /** Working copies by unit id. */
    this.units = new Map();
    /** Amounts by id of ROLL_CHANGES, for each roll. */
    this.rollChanges = Object.fromEntries(
      ROLL_CHANGES.map(({ id }) => [id, Array(this.hasOneRoll ? 1 : targets.length).fill(0)]),
    );
    /** Times this run rolled dice of its own, and what the last ones add up to. */
    this.rolled = 0;
    this.total = null;
    this.notes = [];
    this.skipped = [];
    this.lacksTarget = false;
    this.disarmed = new Set();
    this.raised = new Set();
    /** Turns given and lost, by unit id. */
    this.turns = new Map();
  }

  /* ---- Control flow ---- */

  blocks(list, path) {
    list.forEach((block, i) => this.block(block, [...path, i]));
  }

  block(block, path) {
    this.step(path);
    try {
      this.execute(block, path);
    } catch (end) {
      // Refused after a die, a card would cost nothing and could be tried until the die is good.
      if (end.reason !== "noTarget" || this.slot === "requirements") throw end;
      this.lacksTarget = true;
      // What follows must not take the last number for this one.
      if (block.type === "rollDice") this.total = null;
      if (block.type === "chooseNumber") this.chosen = null;
    }
  }

  execute(block, path) {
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
      case "forEachUnit": {
        const outer = this.member;
        for (const unit of this.group(block)) {
          this.step(path);
          this.member = unit;
          this.blocks(block.blocks, [...path, "blocks"]);
        }
        this.member = outer;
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
      case "choose":
        return this.choose(block, path);
      case "chooseNumber":
        this.chosen = this.chooseNumber(block, path);
        return;
      case "stop":
        throw new End("done", "stopped", path);
      case "require":
        if (this.test(block.test, path)) return;
        throw new End("refused", "requirementNotMet", path, { message: block.message.trim() });
      case "changePool":
        return this.changePool(block, path);
      case "transferPool":
        return this.transferPool(block, path);
      case "addDice":
        return this.changeRoll(block.what, this.value(block.amount, path) ?? 0);
      case "rollDice":
        return this.rollDice(this.value(block.dice, path), this.value(block.sides, path), path);
      case "changeCondition":
        return this.changeCondition(block, path);
      case "disarmBoost":
        this.disarmed.add(this.unit(block.who, path).id);
        return;
      case "changeTurns":
        return this.changeTurns(this.unit(block.who, path), block.change, this.value(block.amount, path), path);
      case "note":
        return this.note(block.text.trim());
      default:
        throw new Error(`The block "${block.type}" is in the registry but the interpreter does not know it`);
    }
  }

  /** What is chosen runs in the order of the script. */
  choose({ text, branches, least, most }, path) {
    const upTo = clamp(most, 0, branches.length);
    const atLeast = clamp(least, 0, upTo);
    const options = branches.map(({ name }) => name.trim());
    const isOpen = atLeast < upTo || (upTo > 0 && upTo < branches.length);
    const question = { kind: "options", text, options, least: atLeast, most: upTo };
    const chosen = isOpen ? this.ask(question, path) : [...options.keys()].slice(0, upTo);
    for (const [i, name] of options.entries()) {
      if (!chosen.includes(i)) continue;
      if (isOpen) this.note(name);
      this.blocks(branches[i].blocks, [...path, "branches", i, "blocks"]);
    }
  }

  /** @returns {number|null}  Never below 0. Where the least is more than the most, the most counts. */
  chooseNumber({ text, least, most }, path) {
    const [from, to] = [this.value(least, path), this.value(most, path)];
    if (from === null || to === null) return null;
    const upTo = Math.max(0, to);
    const atLeast = clamp(from, 0, upTo);
    if (atLeast === upTo) return upTo;
    return this.ask({ kind: "number", text, options: [], least: atLeast, most: upTo }, path);
  }

  /** The answer to a question, if there is one and it fits. */
  ask(question, path) {
    if (this.asked === LIMITS.choices) throw new End("failed", "tooManyChoices", path);
    const index = this.asked++;
    const answer = this.answers[index];
    const unit = this.member?.id ?? null;
    // The whole script: what a choice brings may be in blocks that come after it.
    const about = [this.card, this.self.id, this.targets[this.current]?.id, unit];
    const id = questionId([...about, path, question, this.script]);
    if (answer?.id === id && fits(answer.chosen, question)) return answer.chosen;
    const more = { target: this.current, unit, isWrong: Boolean(answer) };
    const choice = { index, id, path, ...question, text: question.text.trim(), ...more };
    throw new End("needsChoice", "needsChoice", path, { choice });
  }

  step(path) {
    this.steps += 1;
    if (this.steps > LIMITS.steps) throw new End("failed", "tooManySteps", path);
  }

  /* ---- Operations ---- */

  changePool({ who, change, amount, pool, keep }, path) {
    const unit = this.unit(who, path);
    const before = this.read(unit, pool);
    const by = this.value(amount, path);
    if (before === null || by === null) return this.skip(unit, path);
    const wanted = change === "set" ? by : change === "add" ? before + by : before - by;
    const isHealing = pool === "wounds" && (wanted < before || (change === "set" && wanted === before));
    const isRaising = isHealing && this.hasFallen(unit);
    if (isRaising && !this.raisesFallen) return this.skip(unit, path);
    const { most } = byId(STATS, pool);
    const limit = (most && this.read(unit, most)) ?? LIMITS.result;
    // What is already above its limit stays there until something lowers it.
    const after = clamp(wanted, 0, Math.max(limit, before));
    unit.numbers.set(pool, after);
    if (pool === "wounds" && after > before) this.applyWound(unit, keep);
    if (isRaising && !this.hasAllWounds(unit)) this.raise(unit);
  }

  /** What the giver does not have, nobody gets. */
  transferPool({ from, to, amount, pool }, path) {
    const [giver, taker] = [this.unit(from, path), this.unit(to, path)];
    const [held, own] = [this.read(giver, pool), this.read(taker, pool)];
    const wanted = this.value(amount, path);
    if (held === null || wanted === null) return this.skip(giver, path);
    if (own === null) return this.skip(taker, path);
    const moved = clamp(wanted, 0, Math.max(0, Math.min(held, LIMITS.result - own)));
    if (giver === taker) return;
    giver.numbers.set(pool, held - moved);
    taker.numbers.set(pool, own + moved);
  }

  raise(unit) {
    unit.isFallen = false;
    this.raised.add(unit.id);
  }

  /** What a wound takes besides health. A pool the unit does not have stays unknown. */
  applyWound(unit, keep) {
    if (keep === "everything") return;
    if (keep === "nothing" || keep === "threat") unit.active.clear();
    // The rules name a pool by its field: "counter" for "counter.value".
    const held = STATS.filter(({ id, pool }) => pool && this.read(unit, id) !== null);
    const fieldOf = ({ path }) => path.split(".")[0];
    const left = poolsAfterWound(Object.fromEntries(held.map((stat) => [fieldOf(stat), this.read(unit, stat.id)])));
    for (const stat of held) {
      const isLost = stat.id !== "threat" || keep === "nothing" || keep === "conditions";
      if (isLost) unit.numbers.set(stat.id, left[fieldOf(stat)]);
    }
  }

  /** How the rules take a condition: whether the unit has it, or its strength. */
  held(unit, condition) {
    return unit.active.has(condition) && (unit.active.get(condition).strength ?? true);
  }

  /** With a strength, a condition that is there takes it. Of a strength or a time below 1 there is nothing to add. */
  changeCondition({ who, change, condition, strength, lasts, length }, path) {
    const unit = this.unit(who, path);
    if (change === "remove") return void unit.active.delete(condition);
    const held = unit.active.get(condition);
    const number = strength === null ? undefined : this.value(strength, path);
    const time = lasts === null ? undefined : this.value(length, path);
    if (number === null || time === null) return this.skip(unit, path);
    if (number < 1 || time < 1) return;
    // The turn in which it is given does not count.
    const mark = lasts === "turns" && this.turn?.unit === unit.id ? { last: this.turn.mark } : {};
    const given = lasts === null ? null : { [lasts]: time, ...mark };
    unit.active.set(condition, {
      strength: number ?? held?.strength,
      lasts: held ? renew(held.lasts, given) : given,
    });
  }

  changeTurns(unit, change, amount, path) {
    const isOutOfTurn = change === "more" && this.turn?.unit !== unit.id;
    if (amount === null || unit.type === "goal" || isOutOfTurn) return this.skip(unit, path);
    if (amount < 1) return;
    const turns = this.turns.get(unit.id) ?? { unit: unit.id, extra: 0, lost: 0, more: 0 };
    this.turns.set(unit.id, { ...turns, [change]: turns[change] + amount });
  }

  /** Inside `forEachTarget` it is for the roll against the target at hand, elsewhere for every roll. */
  changeRoll(what, amount) {
    const { isLargest } = byId(ROLL_CHANGES, what);
    this.rollChanges[what] = this.rollChanges[what].map((number, i) => {
      if (!this.hasOneRoll && this.current !== null && this.current !== i) return number;
      return isLargest ? Math.max(number, amount) : number + amount;
    });
  }

  rollDice(dice, sides, path) {
    this.total = dice === null || sides === null || sides < 1 ? null : 0;
    if (this.total === null || dice < 1) return;
    const index = this.rolled++;
    if (dice > LIMITS.dice || index >= LIMITS.rolls) throw new End("failed", "tooManyDice", path);
    // They come back from stored data: whatever is damaged is rolled again.
    const faces = Array.isArray(this.faces) ? this.faces[index] : null;
    const isFace = (face) => Number.isInteger(face) && face >= 1 && face <= sides;
    if (!Array.isArray(faces) || faces.length !== dice || ![...faces].every(isFace))
      throw new End("needsRoll", "needsRoll", path, { roll: { index, dice, sides } });
    this.total = faces.reduce((sum, face) => sum + face, 0);
  }

  skip({ id }, path) {
    this.skipped.push({ path, unit: id });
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
      case "rollFaces": {
        const least = this.value(node.face, path);
        const dice = this.roll?.dice;
        return least === null || !dice ? null : dice.filter(({ face }) => face !== null && face >= least).length;
      }
      case "dice":
        return this.total;
      case "chosen":
        return this.chosen;
      case "eventWounds":
        return this.eventWounds;
      case "unitCount":
        return this.group(node).length;
      case "round":
        return this.round;
      case "conditionStrength":
        return conditionStrength(node.condition, this.held(this.unit(node.who, path), node.condition));
      case "math":
      case "divide":
      case "pick": {
        const left = this.value(node.left, path);
        const right = this.value(node.right, path);
        return left === null || right === null ? null : calculate(node.operator ?? node.type, left, right);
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
      case "isOnSide":
        return this.unit(node.who, path).side === this.self.side;
      case "threatReads": {
        const unit = this.unit(node.who, path);
        const [threat, defense] = [this.read(unit, "threat"), this.read(unit, "defense")];
        if (threat === null || defense === null) return false;
        const [shielded, unguarded] = ["shielded", "unguarded"].map((id) => this.held(unit, id));
        const { level } = threatReadout(threat, effectiveDefense(defense, { shielded, unguarded }));
        return level >= READOUTS.findIndex(({ id }) => id === node.readout);
      }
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
    if (who === "unit") return this.member;
    const unit = { self: this.self, cause: this.cause }[who] ?? this.targets[this.current ?? 0];
    if (who === "cause" && !this.cause) throw new End("refused", "noCause", path);
    if (!unit) throw new End("refused", "noTarget", path);
    return this.workingCopy(unit);
  }

  workingCopy(unit) {
    if (!this.units.has(unit.id)) {
      const { id, type, side, system, isFallen = false } = unit;
      const [held, active] = [conditionsOf(unit), conditionsOf(unit)];
      this.units.set(id, { id, type, side, system, isFallen, numbers: new Map(), held, active });
    }
    return this.units.get(unit.id);
  }

  /** The units of a group that still stand, as they are now. */
  group({ group, condition }) {
    const isIn = {
      enemies: ({ side }) => side !== this.self.side,
      allies: ({ side, id }) => side === this.self.side && id !== this.self.id,
      side: ({ side }) => side === this.self.side,
      everyone: () => true,
    }[group];
    return this.fighters
      .filter(isIn)
      .map((unit) => this.workingCopy(unit))
      .filter((unit) => !this.hasFallen(unit) && (condition === null || unit.active.has(condition)));
  }

  hasFallen(unit) {
    return unit.isFallen || this.hasAllWounds(unit);
  }

  /** Never of who has no wounds to take, such as a goal. */
  hasAllWounds(unit) {
    return hasAllWounds({ wounds: this.read(unit, "wounds"), maxWounds: this.read(unit, "woundsMax") });
  }

  read(unit, stat) {
    return unit.numbers.get(stat) ?? numberAt(unit.system, byId(STATS, stat).path);
  }

  /** The outcome against the target at hand. */
  get roll() {
    return this.rolls[this.hasOneRoll ? 0 : (this.current ?? 0)];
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
      for (const [condition, { strength, lasts }] of active) {
        const before = held.get(condition);
        if (before && before.strength === strength && before.lasts === lasts) continue;
        conditions.push({ unit: id, condition, active: true, ...(strength && { strength }), ...(lasts && { lasts }) });
      }
      for (const condition of held.keys())
        if (!active.has(condition)) conditions.push({ unit: id, condition, active: false });
    }
    const rollChanges = ROLL_CHANGES.map(({ id, least, most }) => [
      id,
      this.rollChanges[id].map((amount) => clamp(amount, least, most)),
    ]);
    return {
      ...ended("done", null, null),
      ...{
        changes,
        conditions,
        notes: this.notes,
        skipped: this.skipped,
        disarmed: [...this.disarmed],
        raised: [...this.raised],
        turns: [...this.turns.values()],
        asked: this.asked,
        lacksTarget: this.lacksTarget,
      },
      ...Object.fromEntries(rollChanges),
    };
  }
}
