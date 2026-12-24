/**
 * The recommended cost in the window of a card: what the box beside the card, the one beside its script and the tab show, and what the Gamemaster
 * says about a line. The calculation is in here, so this is a file of its own that only a GM's client loads. It is advice:
 * nothing refuses or changes a card. No Foundry and no DOM; words come through `say(key, data)`.
 *
 * What the GM says is `system.costing` (src/scripting/README.md, "The recommended cost"). The controls are named after the
 * place in it: "corrected|target.threat|amount", "added|0|effect", "ticked|notSelf", "moment", "targets".
 */
import { CONDITIONS } from "../rules/conditions.mjs";
import { describeCost, numberText } from "../scripting/cost/describe.mjs";
import * as PRICES from "../scripting/cost/prices.mjs";
import { recommendCost } from "../scripting/cost/recommend.mjs";
import { STATS } from "../scripting/registry.mjs";

const KEY = "ANIMAPRIME.Item.Cost.";
const COST = "ANIMAPRIME.Cost.";
const list = (value) => (Array.isArray(value) ? value : []);

/** A number somebody typed: "1.5", "1,5" and "−2" too. Null for nothing, undefined for what is no number. */
export function amountOf(typed) {
  const text = typed.trim().replace("−", "-").replace(",", ".");
  if (!text) return null;
  return /^-?\d{1,6}(\.\d+)?$/.test(text) ? Number(text) : undefined;
}

const NEW_LINE = { effect: "other", amount: 1, who: "target", as: "gain", everyTarget: false, often: null, note: "" };

/** The whole of it, whatever is stored. */
const complete = (costing) => ({
  added: list(costing?.added),
  corrected: list(costing?.corrected),
  ticked: list(costing?.ticked),
  moment: costing?.moment ?? "often",
  targets: costing?.targets ?? null,
});

/**
 * The costing after a control was changed.
 * @param {object} costing
 * @param {string} name    Of the control.
 * @param {string|boolean} typed
 * @returns {object|null}  A new one, or null when the number makes no sense.
 */
export function changeCosting(costing, name, typed) {
  const next = complete(costing);
  const [part, which, key] = name.split("|");
  const isNumber = key === "amount" || part === "targets";
  const value = isNumber ? amountOf(typed) : typed === "" && key !== "note" ? null : typed;
  if (value === undefined) return null;
  if (part === "ticked") next.ticked = [...next.ticked.filter((id) => id !== which), ...(typed ? [which] : [])];
  else if (part === "added")
    next.added = next.added.map((line, i) => (i === Number(which) ? { ...line, [key]: value } : line));
  else if (part === "corrected") {
    const old = next.corrected.find(({ line }) => line === which);
    const line = { line: which, amount: null, as: null, often: null, ...old, [key]: value };
    next.corrected = next.corrected.filter((it) => it !== old);
    // One that says nothing is none.
    if (line.amount !== null || line.as || line.often) next.corrected.push(line);
  } else {
    if (part === "targets" && value !== null && (value < 1 || !Number.isInteger(value))) return null;
    next[part] = value;
  }
  return next;
}

export const addLine = (costing) => ({ ...complete(costing), added: [...complete(costing).added, NEW_LINE] });

/** Without an addition ("added|0") or a correction ("corrected|target.threat"). */
export function removeLine(costing, name) {
  const next = complete(costing);
  const [part, which] = name.split("|");
  if (part === "added") next.added = next.added.filter((_line, i) => i !== Number(which));
  else next.corrected = next.corrected.filter(({ line }) => line !== which);
  return next;
}

/** The recommended cost of a card. Null while its script has a problem, for then nobody knows what the card does. */
export function recommendedFor({ type, system }, owner) {
  const { cost, advice } = recommendCost({ type, system, script: system.script, costing: system.costing }, owner);
  return advice.some(({ id }) => id === "badScript") ? null : cost;
}

/* -------------------------------------------- */
/*  What is shown                               */
/* -------------------------------------------- */

const signed = (value, say) => numberText(value, say).replace("-", "−");

const choice = (options, chosen) => options.map((option) => ({ ...option, isChosen: option.value === (chosen ?? "") }));

function choices(say) {
  const word = (key) => say(KEY + key);
  const asRead = { value: "", label: word("AsRead") };
  const often = PRICES.FREQUENCIES.map((value) => ({ value, label: say(`${COST}Factor.${value}`) }));
  const as = ["gain", "drawback"].map((value) => ({ value, label: word(`As.${value}`) }));
  const effect = [
    ...[
      "other",
      ...Object.keys(PRICES.BY_HAND).filter((id) => id !== "other"),
      "cleanse",
      "dice",
      "modifier",
      "boost",
    ].map((value) => ({ value, label: say(`${COST}Effect.${value}`) })),
    ...Object.keys(PRICES.POOLS).map((value) => ({ value, label: say(STATS.find(({ id }) => id === value).label) })),
    ...CONDITIONS.filter(({ id }) => id in PRICES.CONDITION_PRICES).map(({ id }) => ({
      value: id,
      label: say(`ANIMAPRIME.Condition.${id}`),
    })),
  ];
  const who = ["self", "target"].map((value) => ({ value, label: word(`Who.${value}`) }));
  return { asRead, often, as, effect, who };
}

/** The limitations and enhancements that only the GM can tell, for this type of card. */
function ticksOf(type, ticked, say) {
  const fits = ([, { actionTypes }]) => !actionTypes || actionTypes.includes(type);
  const one = ([id], factor) => ({
    name: `ticked|${id}`,
    label: say(`${COST}Factor.${id}`),
    factor,
    isOn: ticked.includes(id),
  });
  return [
    ...Object.entries(PRICES.LIMITATIONS)
      .filter(([, { isTicked }]) => isTicked)
      .filter(fits)
      .map((it) => one(it, `× ${numberText(it[1].factor, say)}`)),
    ...Object.entries(PRICES.ENHANCEMENTS)
      .filter(fits)
      .map((it) => one(it, `+ ${numberText(it[1].factor, say)}`)),
  ];
}

/**
 * @param {object} card
 * @param {string} card.type
 * @param {object} card.system  As it is typed, with `script` and `costing`.
 * @param {{ category?: string }|null} owner  Of an NPC.
 * @param {object} view
 * @param {boolean} view.canEdit
 * @param {boolean} view.canKeep         Whether the model has a place for what the GM says.
 * @param {ReadonlySet<string>} view.open  Ids of the lines that are being corrected.
 * @param {ReadonlyMap<string, string>} view.wrong  Numbers that make no sense, by the name of their control.
 * @param {(key: string, data?: object) => string} say
 * @returns {{ summary: object, total: object, cost: object }}  What the box beside the card, the one beside its script
 *   and the tab are drawn from.
 */
export function costView({ type, system }, owner, { canEdit, canKeep, open, wrong }, say) {
  const word = (key, data) => say(KEY + key, data);
  const costing = complete(system.costing);
  const found = recommendCost({ type, system, script: system.script, costing }, owner);
  const words = describeCost(found, say);
  const { asRead, often, as, effect, who } = choices(say);
  const number = (value) => numberText(value, say);
  const amount = (name, value) => ({
    name,
    value: wrong.get(name) ?? (value === null || value === undefined ? "" : number(value)),
    problem: wrong.has(name) ? word("WrongNumber") : "",
  });

  const lines = found.lines.map((line, i) => {
    const { id, kind, points, factor, total, isTypical, isCounted } = line;
    const isFactor = kind === "factor";
    const correction = costing.corrected.find((it) => it.line === id);
    const canCorrect = canEdit && line.canCorrect;
    const isOpen = canCorrect && open.has(id);
    return {
      id,
      text: words.lines[i].text,
      points: isFactor ? `× ${number(factor)}` : signed(points, say),
      total: isFactor && total !== undefined ? word("Then", { total: number(total) }) : "",
      details: line.factors.map((share, n) => `× ${number(share.factor)} ${words.lines[i].factors[n]}`),
      notes: [
        ...(kind === "drawback" ? [word("Drawback")] : []),
        ...(isCounted ? [] : [word("NotCounted")]),
        ...(correction ? [word("Corrected")] : []),
      ],
      isGuess: isTypical && isCounted,
      canCorrect,
      isOpen,
      ...(isOpen && {
        amount: isFactor ? null : amount(`corrected|${id}|amount`, correction?.amount),
        as: isFactor ? null : { name: `corrected|${id}|as`, options: choice([asRead, ...as], correction?.as) },
        often: { name: `corrected|${id}|often`, options: choice([asRead, ...often], correction?.often) },
      }),
    };
  });

  const { cost, recommended, discount, points } = found;
  const { requirements, before, after } = system.script ?? {};
  const hasScript = [requirements, before, after].some((slot) => slot?.length);
  const guesses = lines.filter(({ isGuess }) => isGuess).length;
  const warnings = [
    ...(guesses ? [word("Guesses", { count: guesses })] : []),
    ...(hasScript ? [] : [word("NoScript")]),
  ];
  const numbers = {
    cost: String(cost),
    // Both, so that what the category takes off is seen.
    before: discount ? word("Before", { cost: recommended, category: words.category, discount }) : "",
  };
  // Only here does nothing else say how many targets there are.
  const isOpenTo =
    costing.targets !== null || found.lines.some(({ factors }) => factors.some(({ id }) => id === "allTargets"));
  const hasTargets = system.targets !== undefined || type === "achievement";

  const use = canEdit && system.cost !== cost ? word("Use", { cost }) : "";

  return {
    summary: { ...numbers, warnings },
    total: { ...numbers, warnings, use },
    cost: {
      ...numbers,
      ...{ warnings, lines, canEdit },
      points: word("Rounded", { points: number(points), cost: recommended }),
      advice: words.advice.map((text, i) => {
        const { id, data } = found.advice[i];
        return { text, remove: canEdit && id === "unused" ? `corrected|${data.line}` : "" };
      }),
      ticks: ticksOf(type, costing.ticked, say),
      moment:
        type === "reaction" &&
        choice(
          Object.keys(PRICES.MOMENTS).map((value) => ({ value, label: say(`${COST}Moment.${value}`) })),
          costing.moment,
        ),
      targets: !hasTargets && isOpenTo && amount("targets", costing.targets),
      added: costing.added.map((line, i) => ({
        name: `added|${i}`,
        number: i + 1,
        effect: choice(effect, line.effect),
        amount: amount(`added|${i}|amount`, line.amount),
        who: choice(who, line.who ?? "target"),
        as: choice(as, line.as ?? "gain"),
        often: choice([{ value: "", label: say(`${COST}Factor.always`) }, ...often.slice(1)], line.often),
        everyTarget: Boolean(line.everyTarget),
        note: line.note ?? "",
      })),
      use,
      isNotKept: !canKeep,
    },
  };
}
