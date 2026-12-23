/** Turns the items of a script into lines: puts together what belongs together, finds out who is helped, and prices it. */
import { conditionStrength } from "../../rules/conditions.mjs";
import * as PRICES from "./prices.mjs";

/** @typedef {import("./read.mjs").Item} Item */

/** @typedef {Item & { id: string, as?: "gain"|"drawback", often?: string, isCounted: boolean }} Line */

/** @param {PRICES.Price} price  For `count` of it; parts of one are in proportion. */
export function priceOf(price, count) {
  if (typeof price === "number") return price * count;
  const { first, then } = price;
  const whole = Math.min(first.length, Math.floor(count));
  const reached = whole ? first[whole - 1] : 0;
  const next = whole < first.length ? first[whole] - reached : then;
  return reached + next * (count - whole);
}

/** The same thing for the same unit in the same case is one line, and the last word on a condition counts. */
export function toLines(items) {
  const lines = new Map();
  for (const item of items) {
    const { who, name, group, every, chance, ways } = item;
    const key = JSON.stringify([who, name, group, every, chance, ways.map((way) => way.key)]);
    const line = lines.get(key);
    if (!line) lines.set(key, { ...item, isCounted: true });
    else if (item.kind === "cleanse") {
      line.conditions = [...new Set([...line.conditions, ...item.conditions])];
      line.amount = line.conditions.length;
    } else {
      const isSum = item.kind === "pool" || item.kind === "hand" || (item.kind === "roll" && name !== "abilityFactor");
      line.amount = isSum ? line.amount + item.amount : Math.max(line.amount, item.amount);
      line.isTypical ||= item.isTypical;
    }
  }
  const idFor = namer();
  // Bonus dice are never below 0 in total, so a script cannot take dice away.
  const isNothing = ({ name, amount, isTypical }) => (!amount && !isTypical) || (name === "dice" && amount < 0);
  return [...lines.values()]
    .filter((line) => !isNothing(line))
    .map((line) => ({ ...line, id: idFor(`${line.who}.${line.name}`) }));
}

/** Names things by what they are about: "self.threat", and "self.threat#2" for the next one. */
export function namer() {
  const seen = new Map();
  return (name) => {
    const nth = (seen.get(name) ?? 0) + 1;
    seen.set(name, nth);
    return nth > 1 ? `${name}#${nth}` : name;
  };
}

const SIDE_OF_GROUP = { enemies: "enemy", allies: "own", side: "own" };

/** Whether a change is good for the unit it happens to. */
function helps({ kind, name, amount, conditions }) {
  const isHarmful = (id) => Boolean(PRICES.CONDITION_PRICES[id]?.isHarmful);
  if (kind === "pool") return amount > 0 !== Boolean(PRICES.POOLS[name].isBetterLow);
  if (kind === "condition") return !isHarmful(name);
  if (kind === "cleanse") return conditions.some(isHarmful);
  return kind !== "boost" && name !== "lostTurn";
}

/** Prices lines for one card. */
export class Pricer {
  /** @param {{ type: string, raisesFallen: boolean, isManeuver: boolean, targets: object, targetSide: "own"|"enemy"|null }} card */
  constructor(card) {
    Object.assign(this, card);
  }

  /** Whether a line is good for the user's side. A target's side is unknown: whatever happens to it is meant to be good. */
  isGain(line) {
    const { who, kind, name, amount, as, group } = line;
    if (as) return as === "gain";
    if (kind === "roll") return amount >= 0;
    const pool = kind === "pool" ? PRICES.POOLS[name] : {};
    if (pool.isGainEitherWay) return true;
    if (pool.isSpentWhenLowered) return amount >= 0;
    // Who sets off a card is seldom a friend.
    const side = { self: "own", target: this.targetSide, unit: SIDE_OF_GROUP[group], cause: "enemy" }[who];
    return side ? (side === "own") === helps(line) : true;
  }

  /** Whether the turn of a power can pay for it. */
  isResource(line) {
    if (line.kind === "hand") return Boolean(PRICES.BY_HAND[line.name].isResource);
    return line.kind === "pool" && Boolean(PRICES.POOLS[line.name].isResource) && helps(line);
  }

  /** The price of the change itself. */
  price(line) {
    const { kind, name, conditions } = line;
    const count = Math.abs(line.amount);
    switch (kind) {
      case "pool": {
        const { help, harm = help } = PRICES.POOLS[name];
        // Its healing brings back who is knocked out.
        if (name === "wounds" && helps(line) && this.raisesFallen) return PRICES.BY_HAND.revive.price * count;
        return priceOf(helps(line) ? help : harm, count);
      }
      case "condition":
        // One without a number of its own costs the same whatever strength it is given.
        return (PRICES.CONDITION_PRICES[name]?.price ?? 0) * (count / (conditionStrength(name, true) ?? (count || 1)));
      case "cleanse":
        return priceOf(PRICES.CLEANSE, Math.min(count, conditions.length));
      case "boost":
        return PRICES.DISARM;
      case "roll":
        return priceOf(name === "dice" && this.isManeuver ? PRICES.MANEUVER_DIE : PRICES.ROLL_PRICES[name], count);
      case "hand":
        return priceOf(PRICES.BY_HAND[name].price, count);
    }
  }

  /** What is multiplied besides limitations, each with an id for its text. */
  factors(line) {
    const { kind, name, every, group, chance } = line;
    const factors = [];
    const isOwn = helps(line) && kind !== "roll";
    // Only a strike rolls once for each target. A boost has none of its own.
    const isForTargets = kind === "roll" ? this.type === "strike" : this.type !== "boost";
    if (every === "targets" && isForTargets) {
      const { number, own, enemy } = this.targets;
      factors.push({ id: number ? "targets" : "allTargets", data: { number }, factor: isOwn ? own : enemy });
    }
    if (every === "units") {
      const isAgainst = group === "enemies" || (group === "everyone" && !isOwn);
      factors.push({ id: "units", factor: isAgainst ? PRICES.TARGETS.enemy.at(-1) : PRICES.TYPICAL.units[group] });
    }
    const isBesideRoll = (kind !== "roll" || name === "extraWounds") && !PRICES.BY_HAND[name]?.isPlain;
    const delivery = PRICES.FREE_CARDS.includes(this.type) ? this.type : "beside";
    if (isBesideRoll) factors.push({ id: delivery, factor: PRICES.DELIVERY[this.type] });
    if (chance < 1) factors.push({ id: "chance", factor: chance });
    return factors.filter(({ factor }) => factor !== 1);
  }

  /** The limitations of a line alone. `often` is the GM's word on how often its tests hold. */
  limits(line, ways = line.ways) {
    const { who, kind, name, often } = line;
    const tests = often ? [often] : ways.flatMap(({ limits }) => limits.map(({ id }) => id));
    if (kind === "roll" && name === "extraWounds") tests.push("roll");
    const couldBeOther = kind === "condition" || kind === "cleanse" || name === "wounds" || name === "revive";
    if (who === "self" && couldBeOther && this.isGain(line)) tests.push("onlySelf");
    return tests.filter((id) => PRICES.LIMITATIONS[id].factor !== 1);
  }

  /** Points of a gain before anything that is for the whole card. */
  worth(line, ways) {
    const before = this.factors(line).reduce((total, { factor }) => total * factor, this.price(line));
    return before * limited(this.limits(line, ways));
  }

  /** How sure a drawback is to happen: only the tests, as it is not multiplied by anything else. */
  sureness(line) {
    const tests = this.limits({ ...line, as: "drawback" });
    return tests.reduce((total, id) => total * PRICES.LIMITATIONS[id].factor, 1);
  }

  /**
   * Points each drawback pays back. The ceilings are for the whole card, and the surest drawbacks fill them first, so that the
   * order of the blocks does not matter.
   * @param {Line[]} lines
   * @returns {Map<Line, number>}
   */
  credits(lines) {
    const paid = new Map();
    const surest = [...lines].sort((a, b) => this.sureness(b) - this.sureness(a));
    return new Map(surest.map((line) => [line, this.credit(line, paid)]));
  }

  /** Points one drawback pays back. `paid` holds how much of each the card has paid already. */
  credit(line, paid) {
    const { who, kind, name, conditions, every, group, chance } = line;
    let count = Math.abs(line.amount) * chance;
    if (every === "targets" && this.type !== "boost") count *= this.targets.own;
    if (every === "units") count *= PRICES.TYPICAL.units[group];
    if (PRICES.BY_HAND[name]?.isPlain) return count;
    const tests = this.sureness(line);
    if (kind === "cleanse") {
      const prices = conditions.map((id) => PRICES.CONDITION_PRICES[id]?.price ?? 0);
      const each = prices.reduce((total, price) => total + price, 0) / conditions.length;
      return each * count * PRICES.CREDIT_SHARE * tests;
    }
    if (kind !== "pool") return this.price(line) * (count / (Math.abs(line.amount) || 1)) * PRICES.CREDIT_SHARE * tests;
    const { help, credit, allyCredit, boostCredit } = PRICES.POOLS[name];
    const price = (who === "self" ? null : allyCredit) ?? (this.type === "boost" ? boostCredit : null) ?? credit;
    const key = `${name}${price === allyCredit ? " ally" : ""}`;
    const already = paid.get(key) ?? 0;
    paid.set(key, already + count);
    if (price === undefined) return priceOf(help, count) * PRICES.CREDIT_SHARE * tests;
    return (priceOf(price, already + count) - priceOf(price, already)) * tests;
  }

  /**
   * Of the ways of an `if` only one happens. When several hold a gain, the dearest counts, and at its full price when one of
   * them is "otherwise", as then there always is one. Marks the lines of the others.
   * @param {Line[]} lines
   */
  chooseWays(lines) {
    const forks = lines.flatMap(({ ways }) => ways.map(({ fork }) => fork)).filter((fork) => fork !== undefined);
    // From the inside out: an inner one is met later and has a higher number.
    for (const fork of [...new Set(forks)].sort((a, b) => b - a)) {
      const wayOf = (line) => line.ways.find((way) => way.fork === fork);
      const inside = lines.filter((line) => line.isCounted && wayOf(line) && this.isGain(line));
      const without = (line) => line.ways.map((way) => (way.fork === fork ? { ...way, limits: [] } : way));
      const hasElse = inside.some((line) => wayOf(line).isElse && this.worth(line));
      const worth = new Map();
      for (const line of inside) {
        const { key } = wayOf(line);
        worth.set(key, (worth.get(key) ?? 0) + this.worth(line, hasElse ? without(line) : line.ways));
      }
      const { most = 1 } = lines.flatMap(({ ways }) => ways).find((way) => way.fork === fork);
      const dearest = [...worth].filter(([, points]) => points).sort((a, b) => b[1] - a[1]);
      if (dearest.length <= most) continue;
      const counted = dearest.slice(0, most).map(([key]) => key);
      for (const line of inside) {
        if (!counted.includes(wayOf(line).key)) line.isCounted = false;
        else if (hasElse) line.ways = without(line);
      }
    }
  }
}

/** The factor of limitations together, which never goes below the least. */
export const limited = (ids) =>
  Math.max(
    PRICES.LEAST_FACTOR,
    ids.reduce((total, id) => total * PRICES.LIMITATIONS[id].factor, 1),
  );
