/**
 * The recommended cost of a card (docs/recommended-cost.md): advice for the GM, never a judgement. Nothing here refuses or
 * changes a card, and whatever it is given, it answers with a number.
 */
import { ACTION_TYPES } from "../../config/constants.mjs";
import { CONDITIONS, conditionStrength } from "../../rules/conditions.mjs";
import { parseRollNotation } from "../../rules/dice.mjs";
import { GAIN } from "../../rules/maneuver.mjs";
import { TRIGGER_IDS } from "../../rules/triggers.mjs";
import { LIMITS, emptyScript } from "../registry.mjs";
import { validateScript } from "../validate.mjs";
import { Pricer, limited, namer, toLines } from "./price.mjs";
import * as PRICES from "./prices.mjs";
import { readScript } from "./read.mjs";

/**
 * What the GM told about a card, as stored with it. Everything may be missing, and what makes no sense is ignored.
 * @typedef {object} Costing
 * @property {Addition[]} [added]        What the script does not say.
 * @property {Correction[]} [corrected]  What was read wrong.
 * @property {string[]} [ticked]         Ids of `ENHANCEMENTS` and `LIMITATIONS` that hold.
 * @property {keyof typeof PRICES.MOMENTS} [moment]  How often the moment comes, of a reaction or a card that fires by itself.
 * @property {number|null} [targets]     How many targets the card has, when neither its field nor its script says.
 *
 * @typedef {object} Addition
 * @property {string} effect       Id of a pool, a condition or `BY_HAND`, or "cleanse", "dice", "modifier", "boost".
 * @property {number} [amount]     1 when missing. Below 0 for a pool that goes down.
 * @property {"self"|"target"} [who]        "target" when missing.
 * @property {"gain"|"drawback"} [as]       A gain when missing.
 * @property {boolean} [everyTarget]
 * @property {string} [often]      One of `FREQUENCIES`.
 * @property {string} [note]       The GM's own words.
 *
 * @typedef {object} Correction
 * @property {string} line         Id of the line, such as "target.threat".
 * @property {number|null} [amount]
 * @property {"gain"|"drawback"|null} [as]
 * @property {string|null} [often]
 */

/**
 * @typedef {{ key: string, data?: Record<string, unknown> }} Text  A localization key and its data; see describe.mjs.
 *
 * @typedef {object} CostLine
 * @property {string} id
 * @property {"gain"|"drawback"|"turn"|"factor"} kind
 * @property {object} source       What the text is made of: see describe.mjs.
 * @property {number|null} points  What it adds; below 0 for a drawback. Null for a factor.
 * @property {number} [factor]     Of a factor for the whole card.
 * @property {number} [total]      The gains after this factor.
 * @property {{ id: string, factor: number, data?: object }[]} factors  What the points were multiplied by already.
 * @property {number} [amount]
 * @property {string|null} [often] The GM's answer, if any.
 * @property {boolean} isTypical   The amount is a typical one: worth a look.
 * @property {boolean} isCounted   False for a gain of which another one happens instead.
 * @property {boolean} canCorrect  A `Correction` may name it.
 *
 * @typedef {object} Recommendation
 * @property {number} cost         After the category discount.
 * @property {number} recommended  Before it.
 * @property {number} discount     How much the category really took.
 * @property {keyof typeof PRICES.CATEGORIES} category  The one that counted, which several turns a round make lower.
 * @property {number} points       Before rounding to a whole number.
 * @property {CostLine[]} lines
 * @property {{ id: string, data?: object }[]} advice
 */

const round = (points) => Math.round(points * 100 + 1e-6) / 100;
const list = (value) => (Array.isArray(value) ? value : value instanceof Set ? [...value] : []).filter(Boolean);
/** Text for display. What has none, such as a damaged object, is empty instead of an exception. */
const textOf = (value) => (typeof value === "string" || typeof value === "number" ? String(value) : "");
const own = (object, key) => (typeof key === "string" && Object.hasOwn(object, key) ? object[key] : undefined);
/** A finite number within what the system can show, or the fallback. */
const numberOf = (value, fallback) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(LIMITS.result, Math.max(-LIMITS.result, value))
    : fallback;
const fits = ({ actionTypes }, type) => !actionTypes || actionTypes.includes(type);

/**
 * @param {object} card
 * @param {string} card.type
 * @param {object} card.system   The card's fields.
 * @param {import("../registry.mjs").Script} [card.script]
 * @param {Costing} [card.costing]
 * @param {{ category?: string, turns?: number }|null} [owner]  Only an adversity has a category; `turns` it takes each round.
 * @returns {Recommendation}
 */
export function recommendCost(card, owner) {
  const type = ACTION_TYPES.includes(card?.type) ? card.type : "extra";
  const system = card?.system ?? {};
  const costing = card?.costing ?? {};
  const advice = [];

  // A card that fires by itself takes no turn and has its moment, like a reaction (2.7).
  const firesAlone = TRIGGER_IDS.includes(system.fires);
  const delivered = firesAlone ? "reaction" : type;
  const script = scriptOf(card?.script, { actionType: type, fires: firesAlone ? system.fires : undefined }, advice);
  // An achievement is on one goal.
  const targets = type === "achievement" ? 1 : (numberOf(system.targets, null) ?? numberOf(costing.targets, null));
  const read = readScript(script, { type, targets: targets === null ? null : Math.max(1, Math.round(targets)) });
  const boosted = list(system.actionTypes);
  const isManeuver =
    type === "maneuver" || (type === "boost" && boosted.length > 0 && boosted.every((id) => id === "maneuver"));
  const pricer = new Pricer({
    type: delivered,
    raisesFallen: system.raisesFallen === true,
    isManeuver,
    targets: read.targets,
    // What the card defines counts before what its requirements let through.
    targetSide: { friendly: "own", hostile: "enemy" }[system.targetSide] ?? read.targetSide,
  });

  const corrections = new Map(list(costing.corrected).map((correction) => [correction.line, correction]));
  const correct = (line) => corrected(line, corrections.get(line.id));
  const lines = [...toLines(read.items).map(correct), ...additionsOf(costing.added)];
  pricer.chooseWays(lines);

  // 1. The card's own numbers. Below 0 they are a drawback.
  const gains = [];
  const drawbacks = [];
  const numbers = ownNumbers(type, system, boosted, read.targets, advice);
  if (numbers) (numbers.points < 0 ? drawbacks : gains).push(numbers);

  // 2. One line for each effect.
  gains.push(...lines.filter((line) => pricer.isGain(line)).map((line) => gainLine(line, pricer)));
  const losses = lines.filter((line) => !pricer.isGain(line));
  const credits = pricer.credits(losses);
  drawbacks.push(...losses.map((line) => drawbackLine(line, pricer, credits.get(line))));

  // 3. The turn pays for part of a power.
  const free = delivered === "power" ? spendTurn(gains) : 0;

  // 4. Enhancements, then limitations for the whole card, which with those of a line never go below the least.
  const factors = [];
  // What the script says itself does not count again.
  const isRead = (id) => id === "oneTurn" && read.items.some((item) => limitIds(item).includes(id));
  const ticked = [...new Set(list(costing.ticked))].filter((id) => !isRead(id));
  const enhancement = ticked.reduce((sum, id) => {
    const enhancement = own(PRICES.ENHANCEMENTS, id);
    if (!enhancement || !fits(enhancement, type)) return sum;
    factors.push({ id, source: { factor: id }, factor: 1 + enhancement.factor, isAdded: true });
    return sum + enhancement.factor;
  }, 1);
  const idFor = namer();
  for (const { id, about, label } of limitsOfCard(type, delivered, system, costing, read.limits, ticked)) {
    const name = about ? idFor(`needs.${about}`) : id;
    const often = about ? frequencyOf(corrections.get(name)?.often) : null;
    const { factor } = PRICES.LIMITATIONS[often ?? id];
    const source = { factor: often ?? id, label };
    factors.push({ id: name, source, factor, often, canCorrect: Boolean(about) });
  }
  const isHeld = weigh(gains, factors, enhancement);
  if (isHeld) advice.push({ id: "held", data: { factor: PRICES.LEAST_FACTOR } });

  // 5. Less the drawbacks, and never below 0. 6. Rounded.
  const gained = gains.reduce((sum, { value }) => sum + value, 0);
  const lost = -drawbacks.reduce((sum, { value }) => sum + value, 0);
  const points = Math.min(LIMITS.result, round(Math.max(0, gained - lost)));
  const recommended = Math.round(points);
  // 7. The category.
  const { category, cost } = discounted(recommended, delivered, system, owner);

  if (gained > 0 && lost > gained * PRICES.MUCH_DRAWBACK) advice.push({ id: "drawbacks" });
  const printed = numberOf(system.cost, null) ?? cost;
  if (gained > 0 && printed <= 0 && !firesAlone && isEndless(type, system)) advice.push({ id: "endless" });
  if (printed > 0 && lines.some(givesCharge)) advice.push({ id: "loop" });
  for (const { type, text = "" } of read.unread) advice.push({ id: "notRead", data: { type, text: textOf(text) } });
  const known = new Set([...lines, ...factors].map(({ id }) => id));
  const unused = [...corrections.keys()].filter((line) => !known.has(line));
  for (const line of unused) advice.push({ id: "unused", data: { line: textOf(line) } });

  return {
    ...{ cost, recommended, category, points, advice },
    discount: recommended - cost,
    lines: [
      ...gains.map(shown),
      ...(free ? [{ ...PLAIN, id: "turn", kind: "turn", source: { turn: true }, points: -round(free) }] : []),
      ...factors.map(({ isAdded: _isAdded, ...factor }) => ({ ...PLAIN, ...factor, kind: "factor", points: null })),
      ...drawbacks.map(shown),
    ],
  };
}

/** A card that takes no turn and has no use limit can be used again and again. */
const isEndless = (type, { useLimit }) => PRICES.FREE_CARDS.includes(type) && numberOf(useLimit?.times, null) === null;
const givesCharge = ({ who, name, amount, isCounted }) =>
  who === "self" && name === "charge" && amount > 0 && isCounted;

const limitIds = ({ ways }) => ways.flatMap(({ limits }) => limits.map(({ id }) => id));

/** A line without what only the calculation needs. */
const shown = ({ value: _value, limits: _limits, isResource: _isResource, ...line }) => line;

/** What a line has unless it says otherwise. */
const PLAIN = { factors: [], isTypical: false, isCounted: true, canCorrect: false };

/** The script if it can be read. A damaged one is said so and left out: it would not run either. */
function scriptOf(script, place, advice) {
  if (script === undefined || script === null) return emptyScript();
  if (!validateScript(script, place).length) return script;
  advice.push({ id: "badScript" });
  return emptyScript();
}

const frequencyOf = (often) => (PRICES.FREQUENCIES.includes(often) ? often : null);
const sideOf = (as) => (as === "gain" || as === "drawback" ? as : undefined);

function corrected(line, correction) {
  if (!correction) return { ...line, canCorrect: true };
  const amount = numberOf(correction.amount, null);
  return {
    ...line,
    ...{ canCorrect: true, amount: amount ?? line.amount, isTypical: line.isTypical && amount === null },
    ...{ as: sideOf(correction.as), often: frequencyOf(correction.often) },
  };
}

/** The GM's additions as lines. */
function additionsOf(added) {
  return list(added).flatMap((addition, i) => {
    const { effect, who, as, everyTarget, often, note } = addition;
    const isRoll = effect === "dice" || effect === "modifier";
    const kinds = {
      pool: own(PRICES.POOLS, effect),
      condition: own(PRICES.CONDITION_PRICES, effect),
      hand: own(PRICES.BY_HAND, effect),
      cleanse: effect === "cleanse",
      boost: effect === "boost",
      roll: isRoll,
    };
    const kind = Object.keys(kinds).find((id) => kinds[id]);
    if (!kind) return [];
    const amount =
      numberOf(addition.amount, null) ?? (kind === "condition" ? conditionStrength(effect, true) : null) ?? 1;
    // How many conditions a cleanse removes says enough about it: which ones is in the GM's note.
    const conditions = CONDITIONS.slice(0, Math.max(1, Math.round(Math.abs(amount)))).map(({ id }) => id);
    return {
      ...{ id: `added.${i}`, who: isRoll ? "roll" : who === "self" ? "self" : "target", kind, name: effect },
      ...{ amount: kind === "pool" || isRoll ? amount : Math.abs(amount), conditions, isTypical: false },
      ...{ every: everyTarget || isRoll ? "targets" : null, chance: 1, ways: [], isCounted: true },
      ...{ as: sideOf(as) ?? "gain", often: frequencyOf(often), note: typeof note === "string" ? note : "" },
    };
  });
}

/** What a line is about, for its text. */
const sourceOf = ({ who, kind, name, amount, conditions, group, id, note }) => ({
  ...{ who, kind, name, amount: round(amount), group },
  ...(kind === "cleanse" && { conditions: id.startsWith("added") ? undefined : conditions }),
  ...(note && { note }),
});

const costLine = (line, kind, points) => ({
  ...{ ...PLAIN, id: line.id, kind, source: sourceOf(line), points: round(points), amount: round(line.amount) },
  ...{ often: line.often ?? null, isTypical: line.isTypical, isCounted: line.isCounted },
  ...{ canCorrect: Boolean(line.canCorrect) },
});

const limitFactors = (ids) => ids.map((id) => ({ id, factor: PRICES.LIMITATIONS[id].factor }));

function drawbackLine(line, pricer, credit) {
  const value = -credit;
  const factors = limitFactors(pricer.limits({ ...line, as: "drawback" }));
  return { ...costLine(line, "drawback", value), value, factors };
}

/** `value` is the exact worth, with `limits` in it already, so that those of the card can go on from there. */
function gainLine(line, pricer) {
  const limits = pricer.limits(line);
  const value = line.isCounted ? pricer.worth(line) : 0;
  const shares = pricer.factors(line).map((share) => ({ ...share, factor: round(share.factor) }));
  const factors = [...shares, ...limitFactors(limits)];
  return {
    ...{ ...costLine(line, "gain", value), factors, value, limits },
    isResource: pricer.isResource(line),
  };
}

/** Takes the free points from the resources, in proportion. @returns {number} how many there were */
function spendTurn(gains) {
  const resources = gains.filter(({ isResource }) => isResource);
  const sum = resources.reduce((total, { value }) => total + value, 0);
  const free = Math.min(PRICES.TURN_ALLOWANCE, sum);
  for (const line of resources) line.value *= 1 - free / (sum || 1);
  return free;
}

/** Applies the factors of the card one after another and writes down where each one leads. */
function weigh(gains, factors, enhancement) {
  const isBelow = (limits) =>
    limits.reduce((all, id) => all * PRICES.LIMITATIONS[id].factor, 1) < PRICES.LEAST_FACTOR - 1e-9;
  const starts = gains.map(({ value, limits = [] }) => ({ value: value / limited(limits), limits }));
  let added = 0;
  const limits = [];
  const totalNow = (more) =>
    starts.reduce((sum, line) => sum + line.value * more * limited([...line.limits, ...limits]), 0);
  for (const factor of factors) {
    if (factor.isAdded) added += factor.factor - 1;
    else limits.push(factor.source.factor);
    factor.total = round(totalNow(1 + added));
  }
  gains.forEach((line, i) => {
    line.value = starts[i].value * enhancement * limited([...starts[i].limits, ...limits]);
  });
  return starts.some((line) => line.value && isBelow([...line.limits, ...limits]));
}

/** The limitations of the whole card: from its requirements, its fields, and the GM. */
function limitsOfCard(type, delivered, system, costing, requirements, ticked) {
  const { times, per } = system.useLimit ?? {};
  const moment = delivered === "reaction" ? own(PRICES.MOMENTS, costing.moment) : null;
  const ids = [
    ...(type === "maneuver" && !system.basicManeuver ? ["noStyles"] : []),
    ...(moment ? [moment] : []),
    ...(times === 1 && per === "fight" ? ["oncePerFight"] : []),
    ...ticked.filter((id) => own(PRICES.LIMITATIONS, id)?.isTicked && fits(PRICES.LIMITATIONS[id], type)),
  ];
  return [...requirements, ...ids.map((id) => ({ id }))];
}

/** Points for the roll, the strike-dice limit, the range and the gain table. Null when they are those of a basic card. */
function ownNumbers(type, system, boosted, targets, advice) {
  const prices = PRICES.OWN_NUMBERS[type];
  if (!prices) return null;
  let points;
  // The dice a basic card has too: free against one target, but against more they count for each of them.
  let basic = 0;
  const source = {};
  if (type === "boost") {
    const more = (boosted.length || prices.any) - 1;
    points = more * prices.moreTypes;
    source.more = more;
  } else {
    const { dice, modifier } = rollOf(system.roll, prices, advice);
    points = (dice - prices.baseDice) * prices.dice;
    basic = Math.min(dice, prices.baseDice) * prices.dice;
    source.roll = textOf(system.roll);
    if (type === "maneuver") points += gainTable(system.gain ?? {}, prices);
    else {
      const above = numberOf(system.sdl, prices.baseLimit) - prices.baseLimit;
      points += modifier * prices.modifier + above * (above > 0 ? prices.limitAbove : prices.limitBelow);
      if (system.range === "long") points += prices.longRange;
    }
  }
  const factor = type === "strike" ? targets.enemy : 1;
  // What the card gives up is not multiplied.
  const value = (points > 0 ? points * factor : points) + basic * (factor - 1);
  if (Math.abs(value) < 1e-9) return null;
  const id = targets.number ? "targets" : "allTargets";
  return {
    ...{ ...PLAIN, id: "numbers", kind: value < 0 ? "drawback" : "gain", source, points: round(value), value },
    factors: factor === 1 ? [] : [{ id, data: { number: targets.number }, factor }],
  };
}

function rollOf(roll, prices, advice) {
  try {
    const { dice, modifier } = parseRollNotation(roll);
    // A minus counts as nothing, as in the rules.
    return { dice: Math.min(LIMITS.result, dice), modifier: Math.min(LIMITS.result, Math.max(0, modifier)) };
  } catch {
    advice.push({ id: "badRoll" });
    return { dice: prices.baseDice, modifier: 0 };
  }
}

/** What the faces of a maneuver are worth: fewer blank ones, more that give charge. */
function gainTable(gain, { blankFaces, blankFace, chargeFace, noChargeFace }) {
  const faces = [1, 2, 3, 4, 5, 6].map((face) => gain[`r${face}`]);
  const charges = faces.filter((face) => face === GAIN.CHARGE).length;
  const blanks = faces.filter((face) => face !== GAIN.CHARGE && face !== GAIN.STRIKE).length;
  return (blankFaces - blanks) * blankFace + (charges ? (charges - 1) * chargeFace : noChargeFace);
}

/** Takes off what the owner's category takes off, but not below the least of a card that could be used without end. */
function discounted(recommended, type, system, owner) {
  const { category, turns } = owner ?? {};
  const names = Object.keys(PRICES.CATEGORIES);
  const more = Math.max(0, Math.round(numberOf(turns, 1)) - 1) * PRICES.CATEGORY_STEP_FOR_TURN;
  const name = names[Math.max(0, names.indexOf(category) - more)];
  const least = Math.min(recommended, isEndless(type, system) ? PRICES.LEAST_FREE_CARD : 0);
  return { category: name, cost: Math.max(least, recommended - PRICES.CATEGORIES[name]) };
}
