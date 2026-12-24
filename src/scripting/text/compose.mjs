/**
 * The text of a card, put together from what its script does: rules as they are printed on a card, for players. Pure; every
 * word comes from `ANIMAPRIME.CardText`. How it is meant, and which block goes to which box: README.md, "The text of a card".
 */
import { innerOf } from "../questions.mjs";
import { completeBlocks } from "../registry.mjs";
import { validateScript } from "../validate.mjs";
import { Speaker, Untold, areAlike, isPlain } from "./say.mjs";

/** The slots with effects, in the order they run. */
const RUN = ["before", "after"];
/** Cards whose effects stand around a roll, so that each has to say on which side of it. */
const TIMED = ["maneuver", "strike", "achievement"];
/** Which slot runs straight after the requirements, with nothing paid or rolled in between but the cost. */
const FIRST = {
  maneuver: "before",
  strike: "before",
  achievement: "before",
  power: "after",
  extra: "after",
  reaction: "after",
};
/** Blocks that only prepare what the next one says: a number to choose, dice to roll. */
const LEADS = ["chooseNumber", "rollDice"];
/** Blocks that leave what a requirement has made sure of as it is. */
const HARMLESS = ["changeCondition", "addDice", "rollDice", "chooseNumber", "note", "disarmBoost", "changeTurns"];
/** Clauses joined to one sentence, and how long they may get together. */
const JOINED = 3;
const LENGTH = 170;

/**
 * @typedef {object} Card
 * @property {string} type
 * @property {object} script
 * @property {boolean} hasEffect   Whether the type has a box "Effect" beside "Also".
 * @property {string} [fires]      What sets it off.
 * @property {"any"|"friendly"|"hostile"} [targetSide]
 * @property {number} [targets]    Of a strike: how many it may have.
 * @property {number} [cost]       Charge it costs.
 * @property {string[]} [actionTypes]  Of a boost: what it goes with.
 *
 * @typedef {object} LeftOut
 * @property {string} slot
 * @property {number} index   Of the block in its slot.
 * @property {string} type    Of the block.
 * @property {string} reason  A key under `ANIMAPRIME.CardText.Untold`.
 *
 * @typedef {object} Box
 * @property {"effect"|"also"} id
 * @property {string} text       "" when the script gives this box nothing.
 * @property {LeftOut[]} untold  Blocks that the text leaves out.
 *
 * @typedef {object} CardText
 * @property {Box[]} boxes   Those the type of card has, in their order.
 * @property {string} folded  What the requirements ask and the text says in another way, "a hostile target", "spend 1
 *   FOCUS die": as a sentence of its own, for whoever wants to check the script against it. "" when there is none.
 */

/** A clause as a sentence: with its capital and its full stop. */
const closed = (t, clause) => t("Sentence", { text: clause.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()) });

const isOne = ({ type, left, operator, right }) =>
  type === "compare" &&
  operator === "equal" &&
  [left, right].some((side) => side.type === "targetCount") &&
  [left, right].some((side) => side.type === "number" && side.number === 1);

/** The side of the target that a test asks for, or null. */
const sideIn = (test) => {
  const inner = test.type === "not" ? test.test : test;
  if (inner.type !== "isOnSide" || inner.who !== "target") return null;
  return test.type === "not" ? "hostile" : "friendly";
};

/** How much of a pool a test makes sure the user has, as `[pool, amount]`, or null. */
function sureIn({ type, left, operator, right }) {
  if (type !== "compare") return null;
  const isOwn = (side) => side.type === "stat" && side.who === "self";
  const [stat, bound, way] = isOwn(left)
    ? [left, right, operator]
    : [right, left, { atMost: "atLeast", less: "more" }[operator]];
  if (!isOwn(stat) || bound.type !== "number" || !["atLeast", "more", "equal"].includes(way)) return null;
  return [stat.stat, bound.number + (way === "more" ? 1 : 0)];
}

const holdsStop = (block) => block.type === "stop" || innerOf(block).some(({ blocks }) => blocks.some(holdsStop));

/** The tests that all have to hold for a card to be used, as far as they stand at the top of its requirements. */
const leavesOf = (test) => (test.type === "all" ? test.tests.flatMap(leavesOf) : [test]);

/** A test without the leaves that the text says in another way. Null when nothing is left of it. */
function without(test, said) {
  if (said.has(test)) return null;
  if (test.type !== "all") return test;
  const tests = test.tests.map((each) => without(each, said)).filter(Boolean);
  return tests.length ? { ...test, tests } : null;
}

/**
 * What of a pool the user is sure to have when a block takes it: then that is a price, "spend", and not "up to".
 * @returns {{ prices: Set<object>, spent: Map<string, number> }}
 */
function findPrices(blocks, sure, cost) {
  const left = new Map(sure);
  if (left.has("charge")) left.set("charge", left.get("charge") - cost);
  const [prices, spent] = [new Set(), new Map()];
  for (const block of blocks) {
    const { type, amount, pool } = block;
    const isGiven = type === "transferPool" && block.from === "self" && block.to !== "self";
    const isTaken = type === "changePool" && block.who === "self" && block.change === "remove" && pool !== "wounds";
    if (isGiven || isTaken) {
      const wanted = amount.type === "number" ? amount.number : Infinity;
      if (wanted > 0 && (left.get(pool) ?? 0) >= wanted) {
        prices.add(block);
        left.set(pool, left.get(pool) - wanted);
        spent.set(pool, (spent.get(pool) ?? 0) + wanted);
      } else left.delete(pool);
    } else if (type === "changePool" && block.change === "add" && pool !== "wounds") continue;
    else if (!HARMLESS.includes(type)) left.clear();
  }
  return { prices, spent };
}

/**
 * What the requirements say that the text says in another way: one target ("a target"), its side ("a hostile target"), and
 * what the card then spends ("spend 1 FOCUS die").
 */
function readRequirements(blocks, card, first) {
  const leaves = blocks.filter(({ type }) => type === "require").flatMap(({ test }) => leavesOf(test));
  const asked = leaves.map(sideIn).find(Boolean) ?? null;
  const given = card.targetSide ?? "any";
  const sure = new Map();
  for (const [pool, amount] of leaves.map(sureIn).filter(Boolean))
    sure.set(pool, Math.max(amount, sure.get(pool) ?? 0));
  const { prices, spent } = findPrices(first, sure, card.cost ?? 0);
  const isPaid = (leaf) => {
    const [pool, amount] = sureIn(leaf) ?? [];
    return pool !== undefined && spent.get(pool) === amount && (pool !== "charge" || !card.cost);
  };
  return {
    prices,
    given,
    side: given === "any" ? (asked ?? "any") : given,
    isSingle: leaves.some(isOne),
    /** Leaves that go when the text names the target, and those that go in any case. */
    aimed: new Set(leaves.filter((leaf) => isOne(leaf) || (sideIn(leaf) && [asked, "any"].includes(given)))),
    // A card that fires by itself pays nothing it has not got: then it does not fire, and the text has to say so.
    paid: new Set(card.fires ? [] : leaves.filter(isPaid)),
  };
}

/**
 * The blocks of a slot that the text is about, with what has to hold for each to run at all.
 * @returns {{ slot: string, index: number, block: object, guards: object[], untold?: string }[]}
 */
function entriesOf(slot, blocks) {
  const entries = [];
  const guards = [];
  let isUnsure = false;
  for (const [index, block] of blocks.entries()) {
    const entry = { slot, index, block, guards: [...guards] };
    // Nothing after it runs.
    if (block.type === "stop") break;
    const isWayOut =
      block.type === "if" &&
      block.branches.length === 1 &&
      !block.else.length &&
      block.branches[0].blocks.length === 1 &&
      block.branches[0].blocks[0].type === "stop";
    if (isWayOut && !isUnsure) guards.push(block.branches[0].test);
    else if (block.type === "note") entries.push({ ...entry, untold: "note" });
    else if (isUnsure) entries.push({ ...entry, untold: "afterStop" });
    else if (holdsStop(block)) {
      entries.push({ ...entry, untold: "stop" });
      isUnsure = true;
    } else entries.push(entry);
  }
  return entries;
}

/** Whether two blocks of a slot give or take conditions in the same way, and run in the same case: "POISONED and HEXED". */
const isOneClause = (one, next) =>
  areAlike(one.block, next.block) &&
  one.untold === next.untold &&
  one.guards.length === next.guards.length &&
  one.guards.every((test, i) => test === next.guards[i]);

/** The pools that a block changes, with what is inside it. */
const poolsOf = (block) => [
  ...(["changePool", "transferPool"].includes(block.type) ? [block.pool] : []),
  ...innerOf(block).flatMap(({ blocks }) => blocks.flatMap(poolsOf)),
];

/**
 * How many units, blocks that are said together, go into the first box: the first one, and all up to the last that changes
 * a pool which one before it in that box changes too. In the order in which they run, so what stands between them comes along.
 */
function firstBoxOf(units) {
  const pools = units.map((unit) => unit.flatMap(({ block, untold }) => (untold ? [] : poolsOf(block))));
  let count = Math.min(1, units.length);
  for (let end = 0; end < count; end++)
    count = Math.max(count, pools.findLastIndex((own) => own.some((pool) => pools[end].includes(pool))) + 1);
  return count;
}

/**
 * The texts for the boxes of a card. Null for a script that would not run: such a card has no text.
 * @param {Card} card
 * @param {(key: string, data?: object) => string} format  As `game.i18n.format`.
 * @returns {CardText|null}
 */
export function composeCardText(card, format) {
  const { type, script, fires = "" } = card;
  if (validateScript(script, { actionType: type, fires }).length) return null;
  const blocksOf = (slot) => completeBlocks(script[slot] ?? [], { slot, actionType: type, fires });
  const slots = Object.fromEntries(["requirements", ...RUN].map((slot) => [slot, blocksOf(slot)]));
  const read = readRequirements(slots.requirements, card, slots[FIRST[type]] ?? []);
  const first = write(card, slots, read, format, true);
  // What only the name of the target would have said has to be said after all.
  const { boxes, said } = first.isAimed || !read.aimed.size ? first : write(card, slots, read, format, false);
  return { boxes, folded: foldedText(card, said, format) };
}

/** The requirements that the text says in another way, said as they are. */
function foldedText({ type, fires = "" }, said, format) {
  if (!said.size) return "";
  // The target without the name of its side: that it has one may be what is asked.
  const speaker = new Speaker({ type, fires, isSingle: false, side: "any", boosts: [], prices: new Set() }, format);
  speaker.isFired = Boolean(fires);
  const sentences = speaker.require({ test: { type: "all", tests: [...said] } });
  return sentences.map((sentence) => closed(speaker.t.bind(speaker), speaker.sentence(sentence))).join(" ");
}

function write(card, slots, read, format, isFolding) {
  const { type, hasEffect, fires = "" } = card;
  const isSingle = read.isSingle || Boolean(fires) || (type === "strike" && card.targets === 1);
  const speaker = new Speaker(
    // The side that only a requirement gives is not in the name of the target when the requirement itself is said.
    {
      type,
      fires,
      isSingle,
      side: isFolding ? read.side : read.given,
      boosts: [...(card.actionTypes ?? [])],
      prices: read.prices,
    },
    format,
  );
  const t = (key, data) => speaker.t(key, data);
  // What a boost does it does before the roll of its action: nobody has to be told, unless it does something after it too.
  const isTimed = TIMED.includes(type) || (type === "boost" && slots.after.length > 0);

  /**
   * A block of the script itself, or conditions in a row that are one clause: what it cannot say leaves it out as a whole,
   * and is kept for the GM.
   */
  const guarded = (entries, untold) => {
    const entryOf = (block) => entries.find((each) => each.block === block);
    const guard = (blocks, say) => guardedSay(blocks.map(entryOf), untold, say);
    return Object.assign(guard, { joins: (one, next) => isOneClause(entryOf(one), entryOf(next)) });
  };
  const guardedSay = (own, untold, say) => {
    const [entry] = own;
    const { block } = entry;
    const leave = (reason) => {
      untold.push(...own.map(({ slot, index, block: { type: id } }) => ({ slot, index, type: id, reason })));
      return [];
    };
    if (entry.untold) return leave(entry.untold);
    const { isAimed } = speaker;
    try {
      // In the order in which they are read: what has to hold, then what happens.
      const open = entry.guards.map((test) => speaker.items(test, true));
      const made = say();
      if (!entry.guards.length) return made;
      return open.includes(false) ? [] : speaker.under(made, open.flat(), false);
    } catch (error) {
      if (!(error instanceof Untold)) throw error;
      speaker.isAimed = isAimed;
      // Whatever speaks of its number later has nothing to point at.
      if (block.type === "chooseNumber") speaker.chosen = { isLost: true };
      if (block.type === "rollDice") speaker.dice = { isLost: true };
      return leave(error.reason);
    }
  };

  /** The sentences of blocks that run one after another. Of a card with a roll, the first says on which side of it. */
  const sentencesOf = (entries, untold) =>
    RUN.flatMap((slot) => {
      const own = entries.filter((entry) => entry.slot === slot);
      if (!own.length) return [];
      if (speaker.slot !== slot) Object.assign(speaker, { slot, chosen: null, dice: null });
      const made = speaker.sentences(
        own.map(({ block }) => block),
        guarded(own, untold),
      );
      for (const sentence of made) sentence.slot = slot;
      // Before the roll is where a card begins, so only its first sentence may have to say so. After it, the first that does
      // not speak of the roll says so for those that follow.
      const first =
        slot === "before" ? made.slice(0, 1).find((each) => !each.isTimed) : made.find((each) => !each.isTimed);
      if (first && isTimed) first.when = t(`When.${slot}.${type}`);
      return made;
    });

  /** Requirements that stand side by side are one sentence. */
  const needed = (entries, untold) => {
    const made = speaker.sentences(
      entries.map(({ block }) => block),
      guarded(entries, untold),
    );
    const out = [];
    for (const sentence of made) {
      const before = out.at(-1);
      const isBare = (one) =>
        one?.needs && !one.tests?.length && !one.each?.length && !one.needs.some((item) => item.any);
      const needs = [...(before?.needs ?? []), ...(sentence.needs ?? [])];
      if (isBare(before) && isBare(sentence) && speaker.fits(needs)) out.splice(-1, 1, { ...before, needs });
      else out.push(sentence);
    }
    return out;
  };

  const text = (sentences) => {
    const texts = [];
    /** Plain clauses that follow one another on the same side of the roll: they are joined. */
    const run = [];
    let when = "";
    /** Whether the first of them is several clauses already. */
    let areSeveral = false;
    const close = () => {
      while (run.length) {
        let count = Math.min(run.length, JOINED);
        while (count > 1 && run.slice(0, count).join().length > LENGTH) count--;
        const taken = run.splice(0, count);
        const isJoined = areSeveral;
        const clause = speaker.joined(taken, isJoined);
        // At the end of one clause; before several, so that it is the time of them all.
        const place = taken.length > 1 || isJoined ? "Timing.first" : "Timing.last";
        texts.push(when ? t(place, { clause, when }) : clause);
        when = "";
        areSeveral = false;
      }
    };
    let slot = "";
    for (const sentence of sentences) {
      const whole = speaker.sentence(sentence);
      if (sentence.when || sentence.slot !== slot || sentence.isJoined || !isPlain(sentence)) close();
      slot = sentence.slot;
      if (isPlain(sentence)) {
        if (!run.length) areSeveral = Boolean(sentence.isJoined);
        run.push(whole);
        when ||= sentence.when ?? "";
      } else texts.push(sentence.when ? t("Timing.first", { clause: whole, when: sentence.when }) : whole);
    }
    close();
    return texts.map((each) => closed(t, each)).join(" ");
  };

  // In the order in which it is read: what the card asks, then what it does.
  const entries = RUN.flatMap((slot) => entriesOf(slot, slots[slot]));
  const units = [];
  let isOpen = false;
  for (const entry of entries) {
    const before = units.at(-1)?.at(-1);
    if (before?.slot === entry.slot && (isOpen || isOneClause(before, entry))) units.at(-1).push(entry);
    else units.push([entry]);
    const { block } = entry;
    isOpen =
      LEADS.includes(block.type) || (block.type === "changePool" && read.prices.has(block)) || Boolean(entry.untold);
  }
  const count = firstBoxOf(units);
  const boxes = hasEffect
    ? { effect: units.slice(0, count).flat(), also: units.slice(count).flat() }
    : { also: entries };
  const [firstBox] = Object.keys(boxes);
  speaker.box = firstBox;

  const said = new Set([...read.paid, ...(isFolding ? read.aimed : [])]);
  const requirements = entriesOf("requirements", slots.requirements).flatMap((entry) => {
    if (entry.block.type !== "require") return [entry];
    const test = without(entry.block.test, said);
    return test ? [{ ...entry, block: { ...entry.block, test } }] : [];
  });
  speaker.isFired = Boolean(fires);
  const untoldFirst = [];
  const asked = needed(requirements, untoldFirst);
  const opening = [];
  if (fires) {
    const [first] = asked;
    const isBare = first?.needs && !first.tests?.length && !first.each?.length;
    const tests = isBare ? speaker.tests(asked.shift().needs) : "";
    opening.push({
      body: tests ? t("Fires.onlyIf", { fires: t(`Fires.${fires}`), tests }) : t(`Fires.${fires}`),
      isLong: true,
    });
  }
  opening.push(...asked);

  const out = Object.entries(boxes).map(([id, own]) => {
    speaker.box = id;
    const untold = id === firstBox ? untoldFirst : [];
    const sentences = sentencesOf(own, untold);
    return { id, text: text(id === firstBox ? [...opening, ...sentences] : sentences), untold };
  });
  return { boxes: out, isAimed: speaker.isAimed, said };
}
