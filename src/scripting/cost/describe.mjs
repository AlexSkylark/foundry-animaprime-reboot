/** The lines and the advice of a recommendation as text. The words for effects are those of the script blocks. */
import { conditionStrength } from "../../rules/conditions.mjs";
import { BLOCKS, ROLL_CHANGES, STATS } from "../registry.mjs";

const KEY = "ANIMAPRIME.Cost.";
const SCRIPT = "ANIMAPRIME.Script.";
/** How long a condition lasts is one of the factors of its line. */
const FOR_GOOD = { length: "", lasts: "" };

/**
 * @param {import("./recommend.mjs").Recommendation} recommendation
 * @param {(key: string, data?: Record<string, string>) => string} format  As `game.i18n.format`.
 * @returns {{ lines: { id: string, text: string, factors: string[] }[], advice: string[], category: string }}
 *   In the order of the recommendation. Plain text: escape it, as a note is the GM's own.
 */
export function describeCost({ lines, advice, category }, format) {
  const factorText = ({ id, data }) => format(`${KEY}Factor.${id}`, texts(data, format));
  return {
    lines: lines.map(({ id, source, factors }) => ({
      id,
      text: lineText(source, format),
      factors: factors.map(factorText),
    })),
    advice: advice.map(({ id, data }) => format(`${KEY}Advice.${id}`, texts(data, format))),
    category: format(`${KEY}Category.${category}`),
  };
}

/** A number as the language writes it: "0.2" or "0,2". For the points and factors a view shows too. */
export const numberText = (value, format) => String(value).replace(".", format(`${KEY}decimalMark`));

const texts = (data = {}, format) =>
  Object.fromEntries(
    Object.entries(data).map(([name, value]) => [
      name,
      typeof value === "number" ? numberText(value, format) : String(value),
    ]),
  );

function lineText(source, format) {
  if (source.turn) return format(`${KEY}Line.turn`);
  if (source.roll !== undefined) return format(`${KEY}Line.roll`, { roll: source.roll });
  if (source.more !== undefined) return format(`${KEY}Line.moreTypes`, { count: numberText(source.more, format) });
  if (source.factor) {
    const factor = format(`${KEY}Factor.${source.factor}`);
    return source.label ? format(`${KEY}Line.needs`, { factor, about: format(source.label) }) : factor;
  }
  const effect = effectText(source, format);
  const text = source.group
    ? format(BLOCKS.forEachUnit.summary, {
        group: format(`${SCRIPT}Group.${source.group}`),
        condition: "",
        blocks: effect,
      })
    : effect;
  return source.note ? format(`${KEY}Line.note`, { text, note: source.note }) : text;
}

function effectText({ who, kind, name, amount, conditions }, format) {
  const unit = who === "roll" ? "" : format(`${SCRIPT}Who.${who}`);
  const count = numberText(Math.abs(amount), format);
  const change = (group, isUp) => format(`${SCRIPT}${group}.${isUp ? "add" : "remove"}`);
  const nameOf = (id) => format(`ANIMAPRIME.Condition.${id}`);
  switch (kind) {
    case "pool": {
      const pool = format(STATS.find(({ id }) => id === name).label);
      const data = { who: unit, change: change("PoolChange", amount >= 0), amount: count, pool, keep: "" };
      return format(BLOCKS.changePool.summary, data);
    }
    case "condition": {
      const isOwn = amount === (conditionStrength(name, true) ?? amount);
      const strength = isOwn ? "" : format(`${SCRIPT}Block.changeCondition.strength`, { strength: count });
      const data = {
        who: unit,
        change: change("ConditionChange", true),
        condition: nameOf(name),
        strength,
        ...FOR_GOOD,
      };
      return format(BLOCKS.changeCondition.summary, data);
    }
    case "cleanse": {
      if (!conditions) return format(`${KEY}Line.byHand`, { effect: format(`${KEY}Effect.cleanse`), amount: count });
      const condition = conditions.map(nameOf).join(", ");
      const data = { who: unit, change: change("ConditionChange", false), condition, strength: "", ...FOR_GOOD };
      return format(BLOCKS.changeCondition.summary, data);
    }
    case "boost":
      return format(BLOCKS.disarmBoost.summary, { who: unit });
    case "hand": {
      const turns = { lostTurn: "lost", extraTurn: "extra", extraAction: "more" }[name];
      if (!turns) break;
      const data = { who: unit, change: format(`${SCRIPT}TurnChange.${turns}`), amount: count };
      return format(BLOCKS.changeTurns.summary, data);
    }
    case "roll": {
      const what = format(ROLL_CHANGES.find(({ id }) => id === name).label);
      const changed = name === "abilityFactor" ? amount + 1 : amount;
      return format(BLOCKS.addDice.summary, { what, amount: numberText(changed, format) });
    }
  }
  return format(`${KEY}Line.byHand`, { effect: format(`${KEY}Effect.${name}`), amount: count });
}
