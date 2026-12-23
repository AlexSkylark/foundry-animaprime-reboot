/**
 * Reads what a valid script does into items: who gets what, how much of it, and under which tests (recommended-cost.md,
 * section 3). It knows no prices. `BLOCK_READERS`, `ESTIMATES` and `TEST_READERS` have an entry for everything in the
 * registry; null means that a block is not read and only named in the advice.
 */
import { conditionStrength } from "../../rules/conditions.mjs";
import { calculate, compare } from "../operators.mjs";
import { LIMITS, STATS, completeBlocks } from "../registry.mjs";
import { CONDITION_PRICES, LIMITATIONS, TARGETS, TYPICAL } from "./prices.mjs";

/** @typedef {import("../registry.mjs").Node} Node */

/**
 * @typedef {object} Limit      A limitation, and what the test is about: a localization key and an id.
 * @property {keyof typeof LIMITATIONS} id
 * @property {string} [about]
 * @property {string} [label]
 *
 * @typedef {object} Way        One way through an `if`, or being in a group of units. The same object for all items in it.
 * @property {string} key
 * @property {number} [fork]    The `if`, when only one of its ways ever happens.
 * @property {boolean} [isElse]
 * @property {number} [most]    How many of the ways may happen, when it is not one.
 * @property {Limit[]} limits
 * @property {Set<string>} names  Conditions the test asks for, as "target.marked".
 *
 * @typedef {object} Item
 * @property {"self"|"target"|"unit"|"cause"|"roll"} who
 * @property {"pool"|"condition"|"cleanse"|"boost"|"roll"|"hand"} kind
 * @property {string} name      Id of the pool, condition, or change of the roll.
 * @property {number} amount    With a sign: below 0 is a loss. The strength of a condition; how many are removed.
 * @property {string[]} [conditions]  Those removed.
 * @property {boolean} isTypical  The amount is only known in play.
 * @property {"targets"|"units"|null} every  Whether it happens to every target, or every unit of the group.
 * @property {string} [group]
 * @property {string} [filter]  The condition that units of the group need.
 * @property {number} chance    Of a die roll of the script, or 1.
 * @property {Way[]} ways
 */

/* -------------------------------------------- */
/*  Numbers                                     */
/* -------------------------------------------- */

/** The typical value of each kind of value node; `dice` is the total of the script's last roll. Null is an unknown number. */
export const ESTIMATES = {
  number: ({ number }) => number,
  stat: ({ stat }) => TYPICAL.stats[stat],
  targetCount: () => TYPICAL.targets,
  unitCount: ({ group, condition }) => (condition ? TYPICAL.unitsWithCondition : TYPICAL.units[group]),
  round: () => TYPICAL.round,
  conditionStrength: ({ condition }) => conditionStrength(condition, true) ?? 0,
  roll: ({ result }) => TYPICAL.roll[result],
  rollFaces: ({ face }, total) => TYPICAL.rollDice * Math.min(1, Math.max(0, (7 - (estimate(face, total) ?? 7)) / 6)),
  dice: (_node, total) => total,
  eventWounds: () => TYPICAL.eventWounds,
  /** Whatever follows `chooseNumber` has the number itself instead: see `Reader.read`. */
  chosen: () => null,
  math: calculated,
  divide: calculated,
  pick: calculated,
};

const estimate = (node, total) => ESTIMATES[node.type]?.(node, total) ?? null;

function calculated({ type, operator, left, right }, total) {
  const [a, b] = [estimate(left, total), estimate(right, total)];
  return a === null || b === null ? null : calculate(operator ?? type, a, b);
}

/** The values a value or test is made of, without those that only calculate. */
function leaves(node) {
  const inner = [node.left, node.right, node.test, ...(node.tests ?? [])].filter(Boolean);
  return inner.length ? inner.flatMap(leaves) : [node];
}
const isTyped = (node) => leaves(node).every(({ type }) => type === "number");

/**
 * How likely each total of a roll is. Null when there are too many totals to go through.
 * @returns {Map<number, number>|null}
 */
function distribution(dice, sides) {
  if (dice * sides > 200) return null;
  let totals = new Map([[0, 1]]);
  for (let i = 0; i < dice; i++) {
    const next = new Map();
    for (const [total, chance] of totals)
      for (let face = 1; face <= sides; face++) next.set(total + face, (next.get(total + face) ?? 0) + chance / sides);
    totals = next;
  }
  return totals;
}

/** Whether a test of numbers and dice holds. */
function holds(node, total) {
  switch (node.type) {
    case "not":
      return !holds(node.test, total);
    case "all":
      return node.tests.every((test) => holds(test, total));
    case "any":
      return node.tests.some((test) => holds(test, total));
    default: {
      const [left, right] = [estimate(node.left, total), estimate(node.right, total)];
      return left !== null && right !== null && compare(node.operator, left, right);
    }
  }
}

/**
 * The chance of each branch and of none, when only the script's dice decide.
 * @param {Node[]} tests
 * @param {Map<number, number>|null} totals  Null when nothing was rolled, or too much.
 * @returns {number[]|null}
 */
function chancesOf(tests, totals) {
  const used = tests.flatMap(leaves);
  const rolls = used.some(({ type }) => type === "dice");
  if (!used.every(({ type }) => type === "dice" || type === "number") || (rolls && !totals)) return null;
  const chances = Array(tests.length + 1).fill(0);
  for (const [total, chance] of rolls ? totals : [[0, 1]]) {
    const first = tests.findIndex((test) => holds(test, total));
    chances[first < 0 ? tests.length : first] += chance;
  }
  return chances;
}

/* -------------------------------------------- */
/*  Tests                                       */
/* -------------------------------------------- */

/**
 * What a comparison says as sums of numbers that are at least 0: "threat > 2" is threat − 3. Empty when it multiplies
 * unknown numbers or is no such sum.
 * @returns {{ constant: number, terms: Map<string, number> }[]}
 */
function sumsOf({ left, operator, right }) {
  const [a, b] = [sumOf(left), sumOf(right)];
  if (!a || !b) return [];
  const [up, down] = [plus(a, b, -1), plus(b, a, -1)];
  const less = (sum) => ({ ...sum, constant: sum.constant - 1 });
  return { atLeast: [up], more: [less(up)], atMost: [down], less: [less(down)], equal: [up, down], notEqual: [] }[
    operator
  ];
}

const plus = (a, b, factor) => {
  const terms = new Map(a.terms);
  for (const [key, count] of b.terms) terms.set(key, (terms.get(key) ?? 0) + factor * count);
  for (const [key, count] of terms) if (!count) terms.delete(key);
  return { constant: a.constant + factor * b.constant, terms };
};

function sumOf(node) {
  if (node.type === "number") return { constant: node.number, terms: new Map() };
  if (node.type === "stat") return { constant: 0, terms: new Map([[`${node.who}.${node.stat}`, 1]]) };
  if (node.type === "targetCount") return { constant: 0, terms: new Map([["targets", 1]]) };
  if (node.type !== "math" || node.operator === "multiply") return null;
  const [left, right] = [sumOf(node.left), sumOf(node.right)];
  return left && right && plus(left, right, node.operator === "add" ? 1 : -1);
}

const isSum = ({ constant, terms }, wanted, expected) =>
  constant === expected && terms.size === 2 && Object.entries(wanted).every(([key, n]) => terms.get(key) === n);

/** One more wound would defeat the user; its threat is at least its defense. Together they are Last Breath (2.6). */
const isLastWound = (test) =>
  test.type === "compare" && sumsOf(test).some((sum) => isSum(sum, { "self.wounds": 1, "self.woundsMax": -1 }, 1));
const isFullOfThreat = (test) =>
  test.type === "compare" &&
  test.operator !== "equal" &&
  sumsOf(test).some((sum) => isSum(sum, { "self.threat": 1, "self.defense": -1 }, 0));

const MOST = Object.fromEntries(STATS.filter(({ most }) => most).map(({ id, most }) => [id, most]));
MOST.focus = "focusMax";

/**
 * Whether a comparison only asks if the card can do its work: there is enough of what it takes, or room for what it
 * gives, or the numbers it moves about are not already in order. That is no limitation.
 * @param {Node} test
 * @param {Map<string, number>} moved  How much the script raises ("+self.focus") and lowers ("-self.focus") each number.
 */
function isOnlyFeasible(test, moved) {
  if (test.operator === "equal") return false;
  const nonZero = test.operator === "notEqual" && test.right.type === "number" && test.right.number === 0;
  const [sum] = sumsOf(nonZero ? { ...test, operator: "more" } : test);
  if (!sum) return false;
  const terms = [...sum.terms];
  if (terms.length === 1) return terms[0][1] === 1 && (moved.get(`-${terms[0][0]}`) ?? 0) >= -sum.constant;
  const isMoved = ([key]) => moved.has(`+${key}`) || moved.has(`-${key}`);
  if (terms.length !== 2) return false;
  if (terms.every(isMoved)) return true;
  const stat = terms.find(([, count]) => count === -1)?.[0];
  const [who, name] = stat?.split(".") ?? [];
  const raised = moved.get(`+${stat}`);
  return raised > 0 && sum.terms.get(`${who}.${MOST[name]}`) === 1 && -sum.constant <= Math.max(1, raised);
}

const product = (limits) => limits.reduce((total, { id }) => total * LIMITATIONS[id].factor, 1);
/** The mildest of several limitations: only one of them has to be met. */
const mildest = (lists) => lists.reduce((best, limits) => (product(limits) > product(best) ? limits : best));

/** The limitations each kind of test is. `one` reads another test the same way. */
export const TEST_READERS = {
  compare(test, moved) {
    const values = [test.left, test.right].flatMap(leaves);
    const kinds = new Set(values.map(({ type }) => type));
    if (kinds.has("roll") || kinds.has("rollFaces")) return [{ id: "roll", about: "roll" }];
    if ([...kinds].every((type) => type === "number" || type === "targetCount")) return [];
    if (isOnlyFeasible(test, moved)) return [];
    // What can change says more than what it is compared with, such as a maximum.
    const isPool = ({ stat }) => STATS.some(({ id, pool }) => pool && id === stat);
    const { type, who, stat, condition } = values.find(isPool) ?? values.find((value) => value.type !== "number");
    if (type === "conditionStrength") return [aboutCondition(who, condition)];
    const label = type === "stat" ? STATS.find(({ id }) => id === stat).label : undefined;
    return [{ id: "sometimes", about: stat ? `${who}.${stat}` : type, label }];
  },
  hasCondition: ({ who, condition }) => [aboutCondition(who, condition)],
  /** Only goals have progress and a countdown, so asking for one says nothing new. */
  isType({ who, actorType }, moved) {
    const isNeeded = ["progress", "countdown"].some(
      (stat) => moved.has(`+${who}.${stat}`) || moved.has(`-${who}.${stat}`),
    );
    if (actorType === "goal" && isNeeded) return [];
    return [{ id: "onlyKind", about: `${who}.${actorType}`, label: `TYPES.Actor.${actorType}` }];
  },
  isOnSide: () => [],
  threatReads: ({ who }) => [{ id: "sometimes", about: `${who}.threat`, label: labelOf("threat") }],
  roll: () => [{ id: "roll", about: "roll" }],
  all: ({ tests }, moved) => limitsOf(tests, moved),
  any: ({ tests }, moved) => mildest(tests.map((test) => limitsOf([test], moved))),
  not: ({ test }, moved) => TEST_READERS[test.type]?.(test, moved) ?? [],
};

const labelOf = (stat) => STATS.find(({ id }) => id === stat).label;
const aboutCondition = (who, condition) => ({
  id: "anyCondition",
  about: `${who}.${condition}`,
  label: `ANIMAPRIME.Condition.${condition}`,
});

/** The limitations of tests that all have to hold. */
function limitsOf(tests, moved) {
  const all = tests.flatMap(allOf);
  const pair = [isLastWound, isFullOfThreat];
  const isLastBreath = pair.every((is) => all.some(is));
  const others = isLastBreath ? all.filter((test) => !pair.some((is) => is(test))) : all;
  return [
    ...(isLastBreath ? [{ id: "lastBreath", about: "lastBreath" }] : []),
    ...others.flatMap((test) => TEST_READERS[test.type]?.(test, moved) ?? []),
  ];
}
const allOf = (test) => (test.type === "all" ? test.tests.flatMap(allOf) : [test]);

const conditionsIn = (node) =>
  leaves(node)
    .filter(({ type }) => type === "hasCondition")
    .map(({ who, condition }) => `${who}.${condition}`);

/* -------------------------------------------- */
/*  Blocks                                      */
/* -------------------------------------------- */

/** `this` is the Reader. Each returns the items of the block. */
export const BLOCK_READERS = {
  if: readIf,
  forEachTarget({ blocks }, place) {
    // A boost has no targets of its own: its loop counts once.
    if (this.type === "boost") return this.read(blocks, place);
    return this.read(blocks, { ...place, loops: [...place.loops, { who: "target", count: this.targets.own }] });
  },
  forEachUnit({ group, condition, blocks }, place) {
    const ways = condition
      ? [...place.ways, way(`only ${condition}`, [aboutCondition("unit", condition)])]
      : place.ways;
    const count = ESTIMATES.unitCount({ group });
    return this.read(blocks, { ...place, ways, group, loops: [...place.loops, { who: "unit", count }] });
  },
  repeat({ times, blocks }, place) {
    const count = Math.min(LIMITS.repeats, estimate(times, this.average) ?? 0);
    if (count <= 0) return [];
    const isTypical = place.isTypical || !isTyped(times);
    return this.read(blocks, { ...place, isTypical, times: place.times * count });
  },
  /** What is worth most is what will be chosen. */
  choose({ branches, most }, place) {
    const fork = this.forks++;
    return branches.flatMap(({ blocks }, i) =>
      this.read(blocks, { ...place, ways: [...place.ways, { ...way(`${fork}:${i}`), fork, most: Math.max(0, most) }] }),
    );
  },
  /** See `Reader.read`. */
  chooseNumber: () => [],
  /** Nothing after it is read: see `Reader.read`. */
  stop: () => [],
  /** Limits the whole card: see `requirementsOf`. */
  require: () => [],
  changePool({ who, change, amount, pool }, place) {
    const value = estimate(amount, this.average) ?? 0;
    const by = { add: value, remove: -value, set: value - TYPICAL.stats[pool] }[change];
    const isTypical = change === "set" || !isTyped(amount);
    return [this.item(place, { who, kind: "pool", name: pool, amount: by * place.times, isTypical })];
  },
  /** A loss and a gain. What the giver lacks cannot be told here. */
  transferPool({ from, to, amount, pool }, place) {
    if (from === to) return [];
    const by = Math.max(0, estimate(amount, this.average) ?? 0) * place.times;
    const part = (who, sign) => ({ who, kind: "pool", name: pool, amount: sign * by, isTypical: !isTyped(amount) });
    return [this.item(place, part(from, -1)), this.item(place, part(to, 1))];
  },
  addDice({ what, amount }, place) {
    const value = estimate(amount, this.average) ?? 0;
    const by = what === "abilityFactor" ? Math.max(1, value) - 1 : value * place.times;
    return [this.item(place, { who: "roll", kind: "roll", name: what, amount: by, isTypical: !isTyped(amount) })];
  },
  rollDice({ dice, sides }) {
    const count = Math.min(LIMITS.dice, Math.max(0, Math.round(estimate(dice, this.average) ?? 0)));
    const faces = Math.max(0, Math.round(estimate(sides, this.average) ?? 0));
    this.average = (count * (faces + 1)) / 2;
    this.totals = distribution(count, faces);
    return [];
  },
  changeCondition({ who, change, condition, strength, lasts, length }, place) {
    if (change === "remove") {
      // A free flag the card itself asks for is spent, which is neither good nor bad for anybody.
      if (CONDITION_PRICES[condition]?.isFlag && who === "self" && this.required.has(`self.${condition}`)) return [];
      const ways = place.ways.filter(({ names }) => !names.has(`${who}.${condition}`));
      const removed = { who, kind: "cleanse", name: "cleanse", conditions: [condition], amount: 1 };
      return [this.item({ ...place, ways }, removed)];
    }
    const amount = strength ? (estimate(strength, this.average) ?? 0) : (conditionStrength(condition, true) ?? 1);
    if (amount < 1) return [];
    const isTypical = Boolean(strength) && !isTyped(strength);
    const time = lasts ? (estimate(length, this.average) ?? 0) : Infinity;
    if (time < 1) return [];
    const ways = time < 2 ? [...place.ways, way("one turn", [{ id: "oneTurn" }])] : place.ways;
    return [this.item({ ...place, ways }, { who, kind: "condition", name: condition, amount, isTypical })];
  },
  disarmBoost({ who }, place) {
    return [this.item(place, { who, kind: "boost", name: "boost", amount: 1 })];
  },
  changeTurns({ who, change, amount }, place) {
    const number = (estimate(amount, this.average) ?? 0) * place.times;
    if (number <= 0) return [];
    const name = { extra: "extraTurn", lost: "lostTurn", more: "extraAction" }[change];
    return [this.item(place, { who, kind: "hand", name, amount: number, isTypical: !isTyped(amount) })];
  },
  note: null,
};

const way = (key, limits = [], names = []) => ({ key, limits, names: new Set(names) });

function readIf({ branches, else: otherwise }, place) {
  const fork = this.forks++;
  const tests = branches.map(({ test }) => test);
  const chances = chancesOf(tests, this.totals);
  const ways = [...branches, { blocks: otherwise }];
  if (chances) {
    return ways.flatMap(({ blocks }, i) => {
      if (!chances[i]) return [];
      const chance = place.chance * chances[i];
      return this.read(blocks, { ...place, chance, ways: [...place.ways, way(`${fork}:${i}`)] });
    });
  }
  const limits = tests.map((test) => limitsOf([test], this.moved));
  // "Otherwise" is that none of them holds, which limits as much as any of them.
  limits.push(mildest(limits));
  return ways.flatMap(({ blocks, test }, i) => {
    const names = (test ? [test] : tests).flatMap(conditionsIn);
    const isElse = i === branches.length;
    return this.read(blocks, {
      ...place,
      ways: [...place.ways, { ...way(`${fork}:${i}`, limits[i], names), fork, isElse }],
    });
  });
}

const stops = (blocks) => blocks.some(({ type }) => type === "stop");
/** An `if` that ends the script in all its ways but one, with what follows moved into that one. */
function withRest(block, rest) {
  const { branches, else: otherwise } = block;
  const open = branches.filter(({ blocks }) => !stops(blocks));
  const isElseOpen = !stops(otherwise);
  if (open.length + isElseOpen > 1) return null;
  const add = (branch) => (open.includes(branch) ? { ...branch, blocks: [...branch.blocks, ...rest] } : branch);
  return { ...block, branches: branches.map(add), else: isElseOpen ? [...otherwise, ...rest] : otherwise };
}

/** The same blocks with the number itself wherever they look at the one that was chosen, until another one is. */
function withChosen(node, number) {
  if (Array.isArray(node)) {
    const next = node.findIndex((inner) => inner?.type === "chooseNumber");
    return node.map((inner, i) => (next < 0 || i <= next ? withChosen(inner, number) : inner));
  }
  if (!node || typeof node !== "object") return node;
  if (node.type === "chosen") return { type: "number", number };
  return Object.fromEntries(Object.entries(node).map(([key, inner]) => [key, withChosen(inner, number)]));
}

class Reader {
  forks = 0;
  /** The script's last roll: its average and how likely each total is. */
  average = null;
  totals = null;

  constructor({ type, targets, required, moved }) {
    Object.assign(this, { type, targets, required, moved });
  }

  /** @returns {Item[]} */
  read(blocks, place) {
    const items = [];
    for (const [i, block] of blocks.entries()) {
      if (block.type === "stop") break;
      const joined = block.type === "if" && i < blocks.length - 1 ? withRest(block, blocks.slice(i + 1)) : null;
      if (block.type === "chooseNumber") {
        // As much as the card allows.
        const number = Math.max(0, Math.trunc(estimate(block.most, this.average) ?? 0));
        const isTypical = place.isTypical || !isTyped(block.most);
        return [...items, ...this.read(withChosen(blocks.slice(i + 1), number), { ...place, isTypical })];
      }
      const read = BLOCK_READERS[block.type];
      if (read) items.push(...read.call(this, joined ?? block, place));
      if (joined) break;
    }
    return items;
  }

  /** An item at its place: what does not change with the loops around it happens once for each round of them. */
  item({ loops, group, ways, chance, isTypical }, item) {
    const isRoll = item.who === "roll";
    const own = loops.findIndex(({ who }) => who === (isRoll ? "target" : item.who));
    const hasRepeats = ["pool", "roll", "hand"].includes(item.kind);
    const rounds = hasRepeats ? loops.reduce((total, { count }, i) => (i === own ? total : total * count), 1) : 1;
    const amount = Math.min(LIMITS.result, Math.max(-LIMITS.result, item.amount * rounds));
    // A change of the roll made outside the loop is for every roll of the card.
    const every = isRoll || (own >= 0 && item.who === "target") ? "targets" : own >= 0 ? "units" : null;
    return {
      ...{ ...item, amount, every, chance, ways },
      isTypical: Boolean(item.isTypical || isTypical),
      ...(item.who === "unit" && { group }),
    };
  }
}

/** Every test that has to hold for the card to be used. One inside an `if` holds only sometimes, so it is left out. */
function requirementsOf(blocks) {
  const tests = [];
  for (const block of blocks) {
    if (block.type === "stop") break;
    if (block.type === "require") tests.push(block.test);
    if (block.type === "forEachTarget" || block.type === "forEachUnit") tests.push(...requirementsOf(block.blocks));
  }
  return tests;
}

/** The most targets the requirements allow; Infinity without a word about it. */
function mostTargets(tests) {
  const most = tests
    .filter(({ type }) => type === "compare")
    .flatMap(sumsOf)
    .filter(({ terms }) => terms.size === 1 && terms.get("targets") === -1)
    .map(({ constant }) => Math.max(1, constant));
  return Math.min(Infinity, ...most);
}

/** The side of the target, if the requirements say. */
function sideOfTarget(tests) {
  const asks = (test) => test.type === "isOnSide" && test.who === "target";
  if (tests.some(asks)) return "own";
  return tests.some((test) => test.type === "not" && asks(test.test)) ? "enemy" : null;
}

/** How a number of targets counts: `enemy` is a factor for what harms, `own` how often what helps is given. */
export function countTargets(number) {
  const { enemy, ownWhenUnknown } = TARGETS;
  const isKnown = number < 99;
  return {
    number: isKnown ? number : null,
    enemy: isKnown ? enemy[Math.min(number, enemy.length) - 1] : enemy.at(-1),
    own: isKnown ? number : ownWhenUnknown,
  };
}

/** Nodes the script holds that the reading has no entry for: a block marked null, or anything new. */
function unread(node, found = []) {
  if (Array.isArray(node)) node.forEach((inner) => unread(inner, found));
  else if (node && typeof node === "object") {
    if (
      typeof node.type === "string" &&
      !(BLOCK_READERS[node.type] || ESTIMATES[node.type] || TEST_READERS[node.type])
    ) {
      found.push(node);
    }
    Object.values(node).forEach((inner) => unread(inner, found));
  }
  return found;
}

/**
 * @param {import("../registry.mjs").Script} script  Valid for the card.
 * @param {object} card
 * @param {string} card.type
 * @param {number|null} [card.targets]  How many targets it has, if the card or the GM says; 99 or more is all.
 * @returns {{ items: Item[], limits: Limit[], targets: ReturnType<typeof countTargets>, targetSide: "own"|"enemy"|null,
 *   unread: Node[] }}  `limits` are those of the requirements, for the whole card.
 */
export function readScript(script, { type, targets = null }) {
  const slot = (id) => completeBlocks(script[id] ?? [], { slot: id });
  const requirements = requirementsOf(slot("requirements")).flatMap(allOf);
  const count = countTargets(targets ?? mostTargets(requirements));
  const required = new Set(requirements.filter(({ type }) => type === "hasCondition").flatMap(conditionsIn));
  const slots = [slot("before"), slot("after")];
  const place = { loops: [], ways: [], times: 1, chance: 1, isTypical: false };
  const readAll = (moved) => {
    const reader = new Reader({ type, targets: count, required, moved });
    return slots.flatMap((blocks) => {
      // Each slot has dice of its own.
      Object.assign(reader, { average: null, totals: null });
      return reader.read(blocks, place);
    });
  };

  // What the script moves tells which tests only ask whether it can, so it is read twice.
  const moved = new Map();
  for (const { who, kind, name, amount } of readAll(new Map())) {
    const key = `${amount < 0 ? "-" : "+"}${who}.${name}`;
    if (kind === "pool" && amount) moved.set(key, (moved.get(key) ?? 0) + Math.abs(amount));
  }
  return {
    items: readAll(moved),
    limits: limitsOf(
      requirements.filter((test) => !leaves(test).every(({ type }) => type === "number")),
      moved,
    ),
    targets: count,
    targetSide: sideOfTarget(requirements),
    unread: unread([script.requirements ?? [], script.before ?? [], script.after ?? []]),
  };
}
