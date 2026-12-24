/**
 * Blocks, values and tests of a valid script as clauses of rules text, in the words of `ANIMAPRIME.CardText` (README.md,
 * "The text of a card"). compose.mjs makes the boxes of a card of them.
 *
 * Nothing here knows a language: an excerpt is chosen by what it is about (who, which pool, one or several, a number or
 * something worked out), and each language writes it as it likes. What no excerpt says well is not said at all: `Untold`
 * goes up to the block of the script that holds it, and the GM is told.
 */
import { STATS } from "../registry.mjs";

const KEY = "ANIMAPRIME.CardText.";

/** What a block cannot be put into words for: a key under `ANIMAPRIME.CardText.Untold`. */
export class Untold extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
}

/**
 * @typedef {object} Sentence
 * @property {string} body          A clause, beginning in lower case, without its full stop.
 * @property {boolean} [isElse]     It begins with "otherwise".
 * @property {string[]} [each]      "For each …" before it.
 * @property {Items} [tests]        "If …" before it.
 * @property {boolean} [isLong]     It is never joined to another one.
 * @property {boolean} [isJoined]   It is several clauses already, so what follows goes on with "and".
 * @property {boolean} [isTimed]    It says by itself whether it comes before or after the roll.
 * @property {string[]} [price]     It only pays these amounts: the next one says what for.
 * @property {Items} [needs]        Of a requirement: what it asks, to be joined with the others.
 * @typedef {(string|{ any: string[] })[]} Items  Tests that all hold; of `any`, one.
 */

/** Pools that are dice named after a term: "2 STRIKE dice". The others have words of their own. */
const DICE = ["strike", "charge", "focus", "edge", "guard"];
const POOLS = STATS.filter(({ pool }) => pool).map(({ id }) => id);
/** Pools that are an amount and no number of things: "that much THREAT". */
const MASS = ["threat", "progress"];
const MOST_OF = { focus: "focusMax", wounds: "woundsMax" };
const GROUP_NOUN = { enemies: "enemy", allies: "ally", side: "side", everyone: "anyone" };

const INVERSE = {
  equal: "notEqual",
  notEqual: "equal",
  atLeast: "less",
  atMost: "more",
  more: "atMost",
  less: "atLeast",
};
const MIRROR = {
  equal: "equal",
  notEqual: "notEqual",
  atLeast: "atMost",
  atMost: "atLeast",
  more: "less",
  less: "more",
};
const HOLDS = {
  equal: (a, b) => a === b,
  notEqual: (a, b) => a !== b,
  atLeast: (a, b) => a >= b,
  atMost: (a, b) => a <= b,
  more: (a, b) => a > b,
  less: (a, b) => a < b,
};
/** Values that are never below 0, so that "more than 0" is "at least 1" and "at most 0" is "none". */
const COUNTS = ["stat", "targetCount", "unitCount", "conditionStrength", "rollFaces", "eventWounds", "chosen"];
/** Values that are worked out of two others. */
const WORKED = ["math", "divide", "pick"];
/**
 * Whether a value that is worked out reads in one way only: words have no brackets. A sum of sums and a product of products
 * do, and the lower or higher of two things, each of which may be worked out once.
 */
function isClear(value, depth) {
  const sides = [value.left, value.right].filter((side) => WORKED.includes(side.type));
  if (value.type === "pick") return !depth && sides.every((side) => side.type !== "pick");
  const isChain = value.type === "math" && value.operator !== "subtract";
  return sides.every((side) => isChain && side.type === "math" && side.operator === value.operator);
}
/** Tests in one "if". */
const TESTS = 4;

/** What the registry has and this file has no words for: a test finds it before anybody reads half a sentence. */
const wordless = (what, id) => new Error(`No words for the ${what} "${id}"`);

const isNumber = (value) => value.type === "number";
const number = (value) => ({ type: "number", number: value });
const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Whether two blocks give or take conditions alike but for which one it is: then they are one clause. */
export const areAlike = (a, b) =>
  a.type === "changeCondition" && isSame({ ...a, condition: "" }, { ...b, condition: "" });

/** A value with what is only numbers worked out. */
function folded(value) {
  if (!["math", "divide", "pick"].includes(value.type)) return value;
  const [left, right] = [folded(value.left), folded(value.right)];
  if (!isNumber(left) || !isNumber(right)) return { ...value, left, right };
  const [a, b] = [left.number, right.number];
  if (value.type === "divide") return b ? number(Math.floor(a / b)) : { ...value, left, right };
  if (value.type === "pick") return number(value.operator === "smaller" ? Math.min(a, b) : Math.max(a, b));
  return number({ add: a + b, subtract: a - b, multiply: a * b }[value.operator]);
}

/**
 * A value as a count of one thing: `times` of it for every `per`, plus `more`, held between `floor` and `cap`. Null for
 * what is no such thing.
 * @returns {{ of: object|null, times: number, per: number, more: number, cap: number|null, floor: number|null }|null}
 */
function counted(value) {
  const plain = { of: null, times: 1, per: 1, more: 0, cap: null, floor: null };
  if (isNumber(value)) return { ...plain, more: value.number };
  const [left, right] = [value.left, value.right];
  if (value.type === "pick") {
    const [bound, other] = isNumber(right) ? [right, left] : [left, right];
    const inner = isNumber(bound) ? counted(other) : null;
    const name = value.operator === "smaller" ? "cap" : "floor";
    return inner?.of && inner[name] === null ? { ...inner, [name]: bound.number } : null;
  }
  if (value.type === "divide") {
    const inner = isNumber(right) && right.number > 1 ? counted(left) : null;
    return inner?.of && isSame({ ...inner, of: null }, plain) ? { ...inner, per: right.number } : null;
  }
  if (value.type !== "math") return { ...plain, of: value };
  const [one, other] = isNumber(left) ? [right, left] : [left, right];
  const inner = isNumber(other) && (isNumber(right) || value.operator !== "subtract") ? counted(one) : null;
  if (!inner?.of || inner.per > 1 || inner.cap !== null || inner.floor !== null) return null;
  if (value.operator === "multiply")
    return other.number > 0 && !inner.more ? { ...inner, times: inner.times * other.number } : null;
  return value.operator === "add" && other.number > 0 ? { ...inner, more: inner.more + other.number } : null;
}

export class Speaker {
  /** Loops around what is being said: whom "the unit in question" or "the target" is one of, and how it was named last. */
  loops = [];
  /** How the last choice of a number and the last dice of the script are spoken of. Null: there are none to speak of. */
  chosen = null;
  dice = null;
  /** Whether the target was named yet, with its side. */
  isAimed = false;
  /** Whether what is being said tells its own time: it changes the roll, or looks at what came of it. */
  isTimed = false;
  /** The box being written, and the slot. */
  box = "";
  slot = "";
  /** Whether a test is being said: "if" for one that may hold, "need" for one that has to. */
  asking = "";
  /** Whether the card fires by itself: then its requirements keep it from firing. */
  isFired = false;
  /** Whether a unit is being named as the one that has something. */
  isOwner = false;

  /**
   * @param {object} card
   * @param {string} card.type
   * @param {string} card.fires       "" for a card that is used by hand.
   * @param {"any"|"friendly"|"hostile"} card.side  Whose side its target is on.
   * @param {boolean} card.isSingle   It has one target at most, so "each target" is "the target".
   * @param {string[]} card.boosts    Of a boost: the types of action it goes with. None: any.
   * @param {Set<object>} card.prices  Blocks that take from the user what a requirement has made sure of.
   * @param {(key: string, data?: object) => string} format  As `game.i18n.format`.
   */
  constructor(card, format) {
    this.card = card;
    this.format = format;
  }

  t(key, data) {
    return this.format(KEY + key, data);
  }

  /** An excerpt for one, or for any other number. */
  n(key, count, data) {
    return this.t(`${key}.${count === 1 ? "one" : "other"}`, { n: count, ...data });
  }

  list(texts, word) {
    if (texts.length < 2) return texts[0] ?? "";
    const head = texts.slice(0, -1).reduce((left, right) => this.t("List.comma", { left, right }));
    return this.t(`List.${word}`, { left: head, right: texts.at(-1) });
  }

  /** Clauses of blocks that run one after another: "a, then b and c". `isJoined`: the first is several clauses already. */
  joined([first, ...others], isJoined = false) {
    return others.reduce((left, right, i) => this.t(i || isJoined ? "Join.and" : "Join.then", { left, right }), first);
  }

  condition(id) {
    return this.format(`ANIMAPRIME.Condition.${id}`).toUpperCase();
  }

  /** A pool or another number of a unit in one of its forms: "amount" with a number, some, all, each, count. */
  stat(id, form, count) {
    const [base, data] = DICE.includes(id) ? ["Dice", { term: this.t(`Term.${id}`) }] : [`Stat.${id}`, {}];
    return form === "amount" ? this.n(base, count, data) : this.t(`${base}.${form}`, data);
  }

  /* -------------------------------------------- */
  /*  Who                                         */
  /* -------------------------------------------- */

  /** The loop that "the target" or "the unit in question" is one of, if any. */
  loopOf(id) {
    return this.loops.findLast((loop) => loop.id === id) ?? null;
  }

  /** What set the card off, as far as words differ: a strike is an attack, a wound may come of anything. */
  get event() {
    return this.card.fires === "struck" ? "struck" : "other";
  }

  /** How the target is called on this card: by its side, as a goal, or as that of the action a boost goes with. */
  get aimed() {
    const { type, side } = this.card;
    if (type === "achievement") return "goal";
    return type === "boost" ? "boosted" : side === "any" ? "target" : side;
  }

  /**
   * A unit, as the sentence needs it. The target is named with its side the first time, "a hostile target", and is "the
   * target" from then on. One of a loop is "each enemy" where something is done to it, "an enemy" where it is asked about,
   * and "that enemy" after either.
   * @param {"self"|"target"|"unit"|"cause"} id
   * @param {"subj"|"to"|"from"} form
   */
  who(id, form) {
    const { fires } = this.card;
    if (id === "self") return this.t(`Who.self.${form}`);
    const cause = this.event === "struck" ? "attacker" : "cause";
    if (id === "cause") return this.t(`Who.${cause}.${form}`);
    if (id === "target" && fires) return this.t(`Who.${fires.startsWith("ally") ? "allyThat" : cause}.${form}`);
    if (id !== "target" && id !== "unit") throw wordless("unit", id);
    const loop = this.loopOf(id);
    if (!loop) {
      const isFirst = !this.isAimed;
      this.isAimed = true;
      const noun = this.aimed;
      if (noun === "goal") return this.t(`Who.goal.${form}`);
      if (!isFirst || (noun === "target" && (this.asking || this.card.type === "strike")))
        return this.t(`Who.target.${form}`);
      // A strike has its targets whatever its script does; other cards have one because the text says so.
      const isGiven = this.asking || noun === "boosted" || this.card.type === "strike";
      return this.t(`Who.${noun}${isGiven ? "The" : "A"}.${form}`);
    }
    if (loop.said) {
      loop.said = "that";
      return this.t(`Who.${loop.that}That.${form}`);
    }
    loop.said = this.asking === "if" ? "a" : "each";
    if (loop.said === "each") {
      // The block before has said which ones.
      if (loop.isKnown && !this.isOwner) return this.t(`Who.again.${form}`);
      loop.isNamed = true;
    }
    const unit = this.t(`Who.${loop.noun}${loop.said === "a" ? "A" : "Each"}.${form}`);
    return loop.condition ? this.t("Who.with", { unit, condition: this.condition(loop.condition) }) : unit;
  }

  /** Two forms of the same unit, named once. */
  whoTwice(id, forms) {
    const loop = this.loopOf(id);
    const [isAimed, said] = [this.isAimed, loop?.said];
    return forms.map((form, i) => {
      if (i) this.isAimed = isAimed;
      if (i && loop) loop.said = said;
      return this.who(id, form);
    });
  }

  /** An excerpt about the user or about somebody else, who is its `{who}`, or whose it is: `{whose}`. */
  of(key, id, data) {
    if (id === "self") return this.t(`${key}.self`, data);
    // "Each of them" owns nothing.
    this.isOwner = true;
    try {
      const [who, whose] = this.whoTwice(id, ["subj", "from"]);
      return this.t(`${key}.other`, { ...data, who, whose });
    } finally {
      this.isOwner = false;
    }
  }

  /* -------------------------------------------- */
  /*  Values                                      */
  /* -------------------------------------------- */

  /** Units of a group, with their condition: "enemies with the MARKED condition". */
  units({ group, condition }, form, count) {
    const key = `Units.${GROUP_NOUN[group]}`;
    const unit = form === "amount" ? this.n(key, count) : this.t(`${key}.${form}`);
    return condition ? this.t("Who.with", { unit, condition: this.condition(condition) }) : unit;
  }

  face(value) {
    const face = folded(value);
    if (!isNumber(face)) throw new Untold("calculation");
    return face.number >= 6 ? this.t("Face.six") : this.t("Face.atLeast", { n: face.number });
  }

  /** Whether the last choice or dice are spoken of as something this box has said. */
  isHere(memory) {
    if (!memory || memory.isLost) throw new Untold("depends");
    return memory.box === this.box;
  }

  /** A value as a thing with a name: "the number of targets". */
  value(given, depth = 0) {
    const value = folded(given);
    const inner = (side) => this.value(side, depth + 1);
    switch (value.type) {
      case "number":
        return String(value.number);
      case "stat":
        return this.of("Value.stat", value.who, { count: this.stat(value.stat, "count") });
      case "targetCount":
        return this.t(this.card.type === "achievement" ? "Value.goalCount" : "Value.targetCount");
      case "unitCount":
        return this.t("Value.unitCount", { units: this.units(value, "some") });
      case "round":
        return this.t("Value.round");
      case "conditionStrength":
        return this.of("Value.strength", value.who, { condition: this.condition(value.condition) });
      case "roll":
        this.isTimed = true;
        return this.t(`Value.roll.${value.result}`);
      case "rollFaces":
        this.isTimed = true;
        return this.t("Value.rollFaces", { face: this.face(value.face) });
      case "dice":
        return this.t(this.isHere(this.dice) ? "Value.dice" : "Value.diceThere");
      case "chosen": {
        const isHere = this.isHere(this.chosen);
        const { via } = this.chosen;
        if (via) return this.t(`Value.${via.verb}`, { count: via.count });
        return this.t(isHere ? "Value.chosen" : "Value.chosenThere");
      }
      case "eventWounds":
        return this.t(`Value.eventWounds.${this.event}`);
      default: {
        if (!WORKED.includes(value.type)) throw wordless("value", value.type);
        const { left, right } = value;
        if (value.type === "math" && isNumber(left)) {
          if (value.operator === "subtract") throw new Untold("calculation");
          return this.value({ ...value, left: right, right: left }, depth);
        }
        if (value.type === "pick" && isNumber(left)) return this.value({ ...value, left: right, right: left }, depth);
        if (isNumber(left) || !isClear(value, depth)) throw new Untold("calculation");
        const name = value.type === "divide" ? "divide" : value.operator;
        const key = `Value.${name}.${isNumber(right) ? "number" : "value"}`;
        return this.t(key, { left: inner(left), right: isNumber(right) ? right.number : inner(right) });
      }
    }
  }

  /** "For each …" of a value, or of every `per` of it. Null for a value that is not counted so. */
  each(value, per = 1) {
    const many = per > 1;
    const key = many ? "Every" : "Each";
    switch (value.type) {
      case "stat": {
        const data = many ? { n: per, some: this.stat(value.stat, "some") } : { each: this.stat(value.stat, "each") };
        return this.of(`${key}.stat`, value.who, data);
      }
      case "targetCount": {
        const noun = this.card.type === "achievement" ? "goal" : "target";
        if (many) return this.t("Every.unit", { n: per, units: this.t(`Units.${noun}.some`) });
        return this.t("Each.unit", { unit: this.t(`Who.${noun}Each.subj`) });
      }
      case "unitCount": {
        if (many) return this.t("Every.unit", { n: per, units: this.units(value, "some") });
        const unit = this.t(`Who.${GROUP_NOUN[value.group]}Each.subj`);
        const { condition } = value;
        return this.t("Each.unit", {
          unit: condition ? this.t("Who.with", { unit, condition: this.condition(condition) }) : unit,
        });
      }
      case "roll":
        this.isTimed = true;
        if (many) return value.result === "successes" ? this.t("Every.successes", { n: per }) : null;
        return this.t(`Each.roll.${value.result}`);
      case "rollFaces":
        this.isTimed = true;
        return many ? null : this.t("Each.rollFaces", { face: this.face(value.face) });
      case "round":
        return many ? null : this.t("Each.round");
      case "eventWounds":
        return many ? null : this.t(`Each.eventWounds.${this.event}`);
      case "chosen": {
        const via = this.isHere(this.chosen) !== null && this.chosen.via;
        return via && !many ? this.t(`Each.${via.verb}`, { each: via.each }) : null;
      }
      case "conditionStrength":
        if (many) return null;
        return this.of("Each.strength", value.who, { condition: this.condition(value.condition) });
      default:
        return null;
    }
  }

  /**
   * How much of something, as its words and what follows the clause: "1 STRIKE die" and " for each target".
   * @param {object} given    A value.
   * @param {(form: string, count?: number) => string} noun  The thing in one of its forms: amount, some.
   * @param {object} [how]
   * @param {boolean} [how.isUpTo]  It may fall short: "up to".
   * @param {{ verb: string, each: string }} [how.via]  What is done with it, for whoever speaks of a chosen number later.
   * @returns {{ amount: string, tail: string }}
   */
  amount(given, noun, { isUpTo = false, via = null, isMass = false } = {}) {
    const value = folded(given);
    const that = () => upTo(this.t(isMass ? "Amount.thatMuch" : "Amount.that", { some: noun("some") }));
    const upTo = (text) => (isUpTo ? this.t("Amount.upTo", { amount: text }) : text);
    // "Add THREAT to a target equal to …": the number comes last, where it is in nobody's way.
    const equal = () => ({
      amount: noun("some"),
      tail: this.t(isUpTo ? "Amount.upToValue" : "Amount.equalTo", { value: this.value(value) }),
    });
    if (value.type === "chosen") {
      const said = this.amountChosen(noun, via, that, equal);
      if (said) return said;
    }
    if (value.type === "dice") return this.isHere(this.dice) ? { amount: that(), tail: "" } : equal();
    const found = counted(value);
    if (!found) return equal();
    const { of, times, per, more, cap, floor } = found;
    if (!of) {
      if (more < 0) throw new Untold("negative");
      return { amount: upTo(noun("amount", more)), tail: "" };
    }
    // "Up to 1, plus 1 for each …" is no number anybody can hold on to.
    const each = isUpTo && more ? null : this.each(of, per);
    if (!each) return equal();
    const first = more || times;
    const tails = [
      more ? this.t("Amount.plus", { n: times, each }) : this.t("Amount.each", { each }),
      ...(cap === null ? [] : [this.t("Amount.cap", { n: cap })]),
      ...(floor === null ? [] : [this.t("Amount.floor", { n: floor })]),
    ];
    return { amount: upTo(noun("amount", first)), tail: tails.join("") };
  }

  /**
   * A number that was chosen, where it is an amount by itself. The block that takes it first says the choice, "up to 2 STRIKE
   * dice", and whatever comes after speaks of what that block did. Null for what is counted like any other value.
   */
  amountChosen(noun, via, that, equal) {
    const memory = this.chosen;
    const isHere = this.isHere(memory);
    const { range } = memory;
    if (range) {
      memory.range = null;
      memory.via = range.isExact ? via : null;
      const { least, most } = range;
      if (most === null) return { amount: this.t("Amount.any", { some: noun("some") }), tail: "" };
      if (!least) return { amount: this.t("Amount.upTo", { amount: noun("amount", most) }), tail: "" };
      return { amount: this.t("Amount.range", { least, amount: noun("amount", most) }), tail: "" };
    }
    if (memory.via) return null;
    return isHere ? { amount: that(), tail: "" } : equal();
  }

  /* -------------------------------------------- */
  /*  Tests                                       */
  /* -------------------------------------------- */

  /**
   * A test as what has to hold. `[]` is what always holds, false what never does.
   * @param {object} test
   * @param {boolean} [isNot]  Its opposite.
   * @returns {Items|false}
   */
  items(test, isNot = false) {
    const outer = this.asking;
    this.asking ||= "if";
    try {
      return this.itemsOf(test, isNot);
    } finally {
      this.asking = outer;
    }
  }

  itemsOf(test, isNot) {
    if (test.type === "not") return this.itemsOf(test.test, !isNot);
    if (test.type !== "all" && test.type !== "any") {
      const leaf = this.leaf(test, isNot);
      return typeof leaf === "boolean" ? leaf && [] : [leaf];
    }
    const parts = test.tests.map((each) => this.itemsOf(each, isNot));
    if ((test.type === "all") !== isNot) return parts.includes(false) ? false : parts.flat();
    const open = parts.filter((part) => part !== false);
    if (open.some((part) => !part.length)) return [];
    if (open.length < 2) return open[0] ?? false;
    if (open.some((part) => part.length > 1 || typeof part[0] !== "string")) throw new Untold("tangled");
    return [{ any: open.flat() }];
  }

  /** Whether tests can stand after one "if": few enough, and all of them or one of them. */
  fits(items) {
    const leaves = items.flatMap((item) => item.any ?? [item]);
    return leaves.length <= TESTS && (items.length === 1 || !items.some((item) => item.any));
  }

  /** Tests as the words after "if". */
  tests(items) {
    if (!this.fits(items))
      throw new Untold(items.some((item) => item.any) && items.length > 1 ? "tangled" : "conditions");
    if (items.length === 1 && items[0].any) return this.list(items[0].any, "or");
    return this.list(items, "and");
  }

  /** @returns {string|boolean} */
  leaf(test, isNot) {
    const not = isNot ? "Not" : "";
    switch (test.type) {
      case "compare":
        return this.compare(test, isNot);
      case "hasCondition":
        return this.of(`Test.hasCondition${not}`, test.who, { condition: this.condition(test.condition) });
      case "isType":
        return this.of(`Test.isType${not}`, test.who, { type: this.t(`ActorType.${test.actorType}`) });
      case "isOnSide":
        return this.of(`Test.isOnSide${not}`, test.who);
      case "threatReads":
        return this.of(`Test.threatReads${not}`, test.who, { readout: this.t(`Readout.${test.readout}`) });
      case "roll": {
        this.isTimed = true;
        if (test.result !== "hit") return this.t(`Test.${test.result}${not}`);
        const loop = this.card.type === "strike" || this.card.type === "boost" ? this.loopOf("target") : null;
        if (!loop) return this.t(`Test.hit${not}`);
        return this.t(`Test.hitOne${not}`, { who: this.who("target", "subj") });
      }
      default:
        throw wordless("test", test.type);
    }
  }

  compare(test, isNot) {
    let operator = isNot ? INVERSE[test.operator] : test.operator;
    let [left, right] = [folded(test.left), folded(test.right)];
    if (isNumber(left) && isNumber(right)) return HOLDS[operator](left.number, right.number);
    if (isNumber(left)) [left, right, operator] = [right, left, MIRROR[operator]];
    if (!isNumber(right)) return this.compareValues(left, operator, right);
    let n = right.number;
    if (operator === "more") [operator, n] = ["atLeast", n + 1];
    if (operator === "less") [operator, n] = ["atMost", n - 1];
    if (COUNTS.includes(left.type) || (left.type === "roll" && left.result !== "progress")) {
      if (operator === "atLeast" && n <= 0) return true;
      if (n < 0) return operator === "notEqual";
      // None, or not none.
      if (n === 0) [operator, n] = operator === "notEqual" ? ["atLeast", 1] : ["equal", 0];
    }
    // The first round is round 1.
    if (left.type === "round") {
      if (operator === "atLeast" && n <= 1) return true;
      if (n < 1) return operator === "notEqual";
    }
    return this.compareNumber(left, operator, n);
  }

  compareNumber(left, operator, n) {
    const plain = () => this.t(`Test.is.${operator}`, { value: this.value(left), n });
    if (operator === "notEqual") return plain();
    const q = (amount) => this.t(`Q.${operator}`, { amount });
    switch (left.type) {
      case "stat": {
        const { who, stat } = left;
        if (!POOLS.includes(stat)) return plain();
        if (!n) return this.of("Test.hasNone", who, { some: this.stat(stat, "some") });
        return this.of("Test.has", who, { q: q(this.stat(stat, "amount", n)) });
      }
      case "targetCount": {
        const noun = this.card.type === "achievement" ? "goal" : "target";
        if (!n) return this.t("Test.thereNone", { some: this.t(`Units.${noun}.some`) });
        return this.n("Test.there", n, { q: q(this.n(`Units.${noun}`, n)) });
      }
      case "unitCount":
        if (!n) return this.t("Test.thereNone", { some: this.units(left, "some") });
        return this.n("Test.there", n, { q: q(this.units(left, "amount", n)) });
      case "round":
        return this.t(`Test.round.${operator}`, { n });
      case "conditionStrength":
        if (!n) return this.of("Test.hasConditionNot", left.who, { condition: this.condition(left.condition) });
        return this.of("Test.strength", left.who, { condition: this.condition(left.condition), q: q(n) });
      case "roll": {
        this.isTimed = true;
        const { result } = left;
        if (!n && result !== "progress") {
          const key = ["successes", "wounds"].includes(result) ? result : "gain";
          return this.t(`Test.rolledNone.${key}`, { some: key === "gain" ? this.stat(result, "some") : "" });
        }
        if (result === "successes") return this.t("Test.rolled.successes", { q: q(this.n("Noun.success", n)) });
        if (result === "wounds") return this.t("Test.rolled.wounds", { q: q(this.stat("wounds", "amount", n)) });
        return this.t("Test.rolled.gain", { q: q(this.stat(result, "amount", n)) });
      }
      case "rollFaces":
        this.isTimed = true;
        if (!n) return this.t("Test.facesNone", { face: this.face(left.face) });
        return this.n("Test.faces", n, { q: q(this.n("Noun.die", n)), face: this.face(left.face) });
      case "dice":
        return this.isHere(this.dice) ? this.t(`Test.result.${operator}`, { n }) : plain();
      case "eventWounds":
        if (!n) return this.t(`Test.eventNone.${this.event}`);
        return this.t(`Test.event.${this.event}`, { q: q(this.stat("wounds", "amount", n)) });
      default:
        return plain();
    }
  }

  compareValues(left, operator, right) {
    const isBelow = (low, high) =>
      low.type === "stat" && high.type === "stat" && low.who === high.who && MOST_OF[low.stat] === high.stat;
    if (operator === "less" && isBelow(left, right))
      return this.of("Test.belowMost", left.who, { some: this.stat(left.stat, "some") });
    if (operator === "more" && isBelow(right, left))
      return this.of("Test.belowMost", right.who, { some: this.stat(right.stat, "some") });
    return this.t(`Test.are.${operator}`, { left: this.value(left), right: this.value(right) });
  }

  /* -------------------------------------------- */
  /*  Blocks                                      */
  /* -------------------------------------------- */

  /**
   * Blocks one after another as sentences.
   * @param {object[]} blocks  Valid and complete.
   * @param {((block: object, say: () => Sentence[]) => Sentence[])|null} [guard]  Around each block of the script itself.
   * @param {object|null} [loop]  The loop these are the blocks of: each says anew which units it is about.
   * @returns {Sentence[]}
   */
  sentences(blocks, guard = null, loop = null) {
    const out = [];
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      // Conditions that go to the same unit in the same way are one clause.
      let last = i;
      const joins = guard?.joins ?? areAlike;
      while (blocks[last + 1] && joins(block, blocks[last + 1])) last++;
      const say = () => {
        if (loop) Object.assign(loop, { said: null, isKnown: Boolean(loop.isNamed) });
        // What a block says of the roll it says for itself, and for the block it stands in.
        const outer = this.isTimed;
        this.isTimed = false;
        const made = last > i ? [this.conditions(blocks.slice(i, last + 1))] : this.block(block, blocks[i + 1] ?? null);
        for (const sentence of made) {
          sentence.isTimed ||= this.isTimed;
          if (loop) this.inLoop(sentence, loop);
        }
        this.isTimed ||= outer;
        return made;
      };
      out.push(...(guard ? guard(blocks.slice(i, last + 1), say) : say()));
      i = last;
    }
    return this.paid(out);
  }

  /** A price and what it is paid for are one sentence, when that is one clause. */
  paid(sentences) {
    const out = [];
    for (const sentence of sentences) {
      const before = out.at(-1);
      if (before?.price && sentence.price) {
        const price = [...before.price, ...sentence.price];
        out.splice(-1, 1, { ...before, body: this.t("Pool.spend", { amount: this.list(price, "and") }), price });
      } else if (before?.price && isPlain(sentence)) {
        const key = before.price.length > 1 ? "Spend.thenMany" : "Spend.then";
        const body = this.t(key, { spend: before.body, clause: sentence.body });
        out.splice(-1, 1, { ...sentence, body, isJoined: true });
      } else out.push(sentence);
    }
    return out;
  }

  /** What a sentence in a loop still has to say of it: that it is for each one, when it names none. */
  inLoop(sentence, loop) {
    if (loop.said === "each" || loop.said === "that" || sentence.needs) return;
    if (loop.said === "a") {
      sentence.body = this.t("Each.such", { clause: sentence.body, such: this.t(`Who.${loop.that}Such`) });
      return;
    }
    const unit = this.t(`Who.${loop.noun}Each.subj`);
    const each = this.t("Each.unit", {
      unit: loop.condition ? this.t("Who.with", { unit, condition: this.condition(loop.condition) }) : unit,
    });
    if (isPlain(sentence))
      sentence.body = this.t("Amount.tail", { clause: sentence.body, tail: this.t("Amount.each", { each }) });
    else sentence.each = [each, ...(sentence.each ?? [])];
  }

  /** @returns {Sentence[]} */
  block(block, next) {
    switch (block.type) {
      case "if":
        return this.if(block);
      case "forEachTarget": {
        if (this.card.isSingle || this.card.fires) return this.sentences(block.blocks);
        const noun = this.aimed;
        return this.loop({ id: "target", noun, that: noun === "goal" ? "goal" : "target" }, block.blocks);
      }
      case "forEachUnit": {
        const noun = GROUP_NOUN[block.group];
        return this.loop({ id: "unit", noun, that: noun, condition: block.condition }, block.blocks);
      }
      case "repeat":
        return this.repeat(block);
      case "choose":
        return this.choose(block);
      case "chooseNumber":
        return this.chooseNumber(block, next);
      case "require":
        return this.require(block);
      case "rollDice":
        return [{ body: this.rollDice(block) }];
      case "transferPool":
        return block.from === block.to ? [] : [{ body: this.transferPool(block) }];
      case "note":
        // It is no rule. Of one that is a block of the script itself the GM is told, see compose.mjs.
        return [];
      case "stop":
        throw new Untold("stop");
      case "changePool": {
        const said = this.changePool(block);
        if (!this.card.prices.has(block)) return [{ body: said }];
        return [{ body: this.t("Pool.spend", { amount: said }), price: [said] }];
      }
      case "addDice":
      case "changeCondition":
      case "disarmBoost":
      case "changeTurns":
        return [{ body: this[block.type](block) }];
      default:
        throw wordless("block", block.type);
    }
  }

  loop(loop, blocks) {
    const own = { ...loop, said: null };
    this.loops.push(own);
    try {
      return this.sentences(blocks, null, own);
    } finally {
      this.loops.pop();
    }
  }

  /** Sentences that all stand under a test, or after "otherwise". Plain ones become one. */
  under(sentences, items, isElse) {
    const joined = [];
    for (const sentence of sentences) {
      const before = joined.at(-1);
      if (before && isPlain(before) && isPlain(sentence) && !before.price)
        joined.splice(-1, 1, { ...before, body: null, parts: [...(before.parts ?? [before.body]), sentence.body] });
      else joined.push(sentence);
    }
    const isUnder = isElse || items.length > 0;
    if (isUnder && joined.some((sentence) => sentence.isElse)) throw new Untold("conditions");
    if (isElse && joined.length > 1) throw new Untold("conditions");
    return joined.map(({ parts, ...sentence }) => {
      const tests = [...items, ...(sentence.tests ?? [])];
      // What cannot be said is found here, where the block can still be left out.
      this.tests(tests);
      const body = parts ? this.joined(parts, sentence.isJoined) : sentence.body;
      return { ...sentence, body, isJoined: Boolean(parts || sentence.isJoined), isElse, tests };
    });
  }

  if({ branches, else: otherwise }) {
    const out = [];
    /** Tests of the branches before that said nothing: what follows says their opposite itself. */
    const silent = [];
    let isSplit = false;
    const cases = [...branches, { test: null, blocks: otherwise }];
    for (const { test, blocks } of cases) {
      const hasSaid = out.length > 0;
      const own = test ? this.items(test) : [];
      if (own === false) continue;
      const inner = this.sentences(blocks);
      if (inner.length) {
        // "Otherwise" after a case of two sentences would be read as the other way of the second alone.
        if (isSplit) throw new Untold("conditions");
        const denied = hasSaid ? [] : silent.map((each) => this.items(each, true));
        if (denied.includes(false)) break;
        const made = this.under(inner, [...denied.flat(), ...own], hasSaid);
        isSplit = made.length > 1;
        out.push(...made);
      } else if (test) silent.push(test);
      if (!own.length) break;
    }
    return out;
  }

  repeat({ times, blocks }) {
    const inner = this.sentences(blocks);
    const value = folded(times);
    if (!inner.length || (isNumber(value) && value.number < 1)) return [];
    if (isNumber(value) && value.number === 1) return inner;
    if (inner.length > 1 || !isPlain(inner[0])) throw new Untold("repeat");
    const [sentence] = inner;
    const clause = sentence.body;
    if (isNumber(value)) return [{ ...sentence, body: this.t("Repeat.times", { clause, n: value.number }) }];
    const isSaid =
      (value.type === "chosen" && this.isHere(this.chosen)) || (value.type === "dice" && this.isHere(this.dice));
    if (isSaid) return [{ ...sentence, body: this.t("Repeat.that", { clause }) }];
    const each = this.each(value);
    if (each) return [{ ...sentence, body: this.t("Repeat.each", { clause, each }) }];
    return [{ ...sentence, body: this.t("Repeat.equal", { clause, value: this.value(value) }) }];
  }

  choose({ least, most, branches }) {
    const upTo = Math.min(Math.max(most, 0), branches.length);
    const atLeast = Math.min(Math.max(least, 0), upTo);
    if (!upTo) return [];
    const options = branches.map(({ blocks }) => this.sentences(blocks));
    // Nothing is asked: all of it happens.
    if (atLeast === branches.length) return options.flat();
    const texts = options.map((sentences) => {
      const made = this.under(sentences, [], false);
      if (made.length > 1) throw new Untold("choice");
      return made.length ? this.sentence(made[0]) : this.t("Choose.nothing");
    });
    const head = texts
      .slice(0, -1)
      .reduce((left, right) => (left ? this.t("Choose.next", { left, right }) : right), "");
    const last = upTo === 1 ? "Choose.or" : "Choose.next";
    const options_ = head ? this.t(last, { left: head, right: texts.at(-1) }) : texts[0];
    const key =
      atLeast === upTo ? (upTo === 1 ? "one" : "exactly") : atLeast ? "range" : upTo === 1 ? "mayOne" : "upTo";
    return [{ body: this.t(`Choose.${key}`, { options: options_, least: atLeast, most: upTo }), isLong: true }];
  }

  /** A number to choose is said with the block that uses it, "up to 2 STRIKE dice", where that is the next one. */
  chooseNumber(block, next) {
    const [least, most] = [folded(block.least), folded(block.most)];
    this.chosen = { box: this.box, range: null, via: null };
    const taking = next && rangeFor(next, least, most);
    if (taking) {
      this.chosen.range = taking;
      return [];
    }
    if (!isNumber(least)) throw new Untold("calculation");
    const key = isNumber(most) ? "number" : "value";
    const body = this.t(`Choose.number.${key}`, { least: Math.max(0, least.number), most: this.value(most) });
    return [{ body, isLong: true }];
  }

  require({ test }) {
    this.asking = "need";
    let items;
    try {
      items = this.items(test);
    } finally {
      this.asking = "";
    }
    if (items === false) return [{ body: this.t("Require.never"), isLong: true }];
    // All of it has to hold, so what does not fit one sentence is said in several.
    const plain = items.filter((item) => !item.any);
    const groups = [];
    while (plain.length) groups.push(plain.splice(0, TESTS));
    for (const item of items) if (item.any) groups.push([item]);
    return groups.map((needs) => {
      this.tests(needs);
      return { body: "", needs, isLong: true };
    });
  }

  rollDice(block) {
    const [dice, sides] = [folded(block.dice), folded(block.sides)];
    this.dice = { box: this.box };
    if (!isNumber(sides)) throw new Untold("calculation");
    if (isNumber(dice)) return this.t("Roll.own", { dice: dice.number, sides: sides.number });
    return this.t("Roll.ownMany", { sides: sides.number, value: this.value(dice) });
  }

  changePool(block) {
    const { who, change, pool, keep } = block;
    const noun = (form, count) => this.stat(pool, form, count);
    const isSelf = who === "self";
    const isWounds = pool === "wounds";
    const isMass = MASS.includes(pool);
    const data = (form) => ({ [form]: this.who(who, form) });
    const said = (clause, tail) => (tail ? this.t("Amount.tail", { clause, tail }) : clause);
    const value = folded(block.amount);
    if (change === "set") {
      const kept = isWounds && keep !== "nothing" ? this.t(`Keep.${keep}`) : "";
      if (isNumber(value) && value.number <= 0) {
        if (isWounds) return isSelf ? this.t("Wounds.healAllSelf") : this.t("Wounds.healAll", data("from"));
        return this.t("Pool.removeAll", { all: noun("all"), ...data("from") });
      }
      if (value.type === "stat" && value.who === who && value.stat === MOST_OF[pool] && pool === "focus")
        return isSelf ? this.t("Pool.fillSelf") : this.t("Pool.fill", data("to"));
      const amount = isNumber(value)
        ? noun("amount", value.number)
        : this.t(isMass ? "Amount.equalMass" : "Amount.equal", { some: noun("some"), value: this.value(value) });
      return (isSelf ? this.t("Pool.setSelf", { amount }) : this.t("Pool.set", { amount, ...data("subj") })) + kept;
    }
    if (change === "add") {
      const via = { verb: isWounds ? "dealt" : "added", each: noun("each"), count: noun("count") };
      const to = data("to");
      const { amount, tail } = this.amount(value, noun, { via, isMass });
      if (!isWounds) return said(this.t("Pool.add", { amount, ...to }), tail);
      const kept = keep === "nothing" ? "" : this.t(`Keep.${keep}`);
      return said(this.t("Wounds.deal", { amount, ...to }) + kept, tail);
    }
    const via = { verb: isWounds ? "healed" : "removed", each: noun("each"), count: noun("count") };
    if (change !== "remove") throw wordless("change of a pool", change);
    if (this.card.prices.has(block)) return this.amount(value, noun).amount;
    const from = isSelf && isWounds ? {} : data("from");
    if (isWounds) {
      const isOne = isNumber(value) && value.number === 1;
      const { amount, tail } = this.amount(value, noun, { isUpTo: !isOne, via, isMass });
      return said(this.t(isSelf ? "Wounds.healSelf" : "Wounds.heal", { amount, ...from }), tail);
    }
    const { amount, tail } = this.amount(value, noun, { isUpTo: true, via, isMass });
    return said(this.t("Pool.remove", { amount, ...from }), tail);
  }

  transferPool(block) {
    const { from, to, pool } = block;
    const noun = (form, count) => this.stat(pool, form, count);
    const isUpTo = !this.card.prices.has(block);
    // Taken from the other side it is stolen; from one's own it is only moved.
    const isFoe =
      from === "cause" || (from === "target" ? this.card.side === "hostile" : this.loopOf("unit")?.noun === "enemy");
    const way = to === "self" && isFoe ? "steal" : from === "self" ? "give" : "move";
    const via = {
      verb: { steal: "stolen", give: "given", move: "moved" }[way],
      each: noun("each"),
      count: noun("count"),
    };
    const units = {};
    if (way !== "give") units.from = this.who(from, "from");
    if (way === "give") units.to = this.who(to, "to");
    if (way === "move") [units.to, units.into] = this.whoTwice(to, ["to", "subj"]);
    const { amount, tail } = this.amount(block.amount, noun, { isUpTo, via, isMass: MASS.includes(pool) });
    const clause = this.t(`Transfer.${way}`, { amount, ...units });
    return tail ? this.t("Amount.tail", { clause, tail }) : clause;
  }

  /** The roll that a change is for: of this card, or of the action a boost goes with. */
  get roll() {
    const { type, boosts } = this.card;
    if (type !== "boost") return this.t(`Roll.of.${type}`);
    if (!boosts.length) return this.t("Roll.of.any");
    return this.t("Roll.of.boost", {
      types: this.list(
        boosts.map((id) => this.t(`Roll.boosted.${id}`)),
        "or",
      ),
    });
  }

  addDice({ what, amount: given }) {
    this.isTimed = true;
    const value = folded(given);
    const noun = (name) => (form, count) =>
      form === "amount" ? this.n(`Noun.${name}`, count) : this.t(`Noun.${name}.${form}`);
    // Inside "for each target" it is for the roll against that one: what all of them get is said of the roll.
    const loop = this.loops.at(-1)?.id === "target" ? this.loops.at(-1) : null;
    if (loop && !loop.said) loop.said = "each";
    const against = (clause) =>
      loop && loop.said !== "each" ? this.t("Roll.against", { clause, who: this.who("target", "subj") }) : clause;
    const said = (clause, tail) => (tail ? this.t("Amount.tail", { clause: against(clause), tail }) : against(clause));
    switch (what ?? "dice") {
      case "modifier": {
        const { roll } = this;
        if (!isNumber(value)) return said(this.t("Roll.modifier.value", { value: this.value(value), roll }));
        const key = value.number < 0 ? "minus" : "plus";
        return said(this.t(`Roll.modifier.${key}`, { n: Math.abs(value.number), roll }));
      }
      case "abilityFactor": {
        const key = isNumber(value) ? "number" : "value";
        return against(this.t(`Roll.factor.${key}`, { n: this.value(value) }));
      }
      case "ignoredResistance": {
        const { amount, tail } = this.amount(value, noun("resistance"));
        return said(this.t("Roll.ignore", { amount }), tail);
      }
      case "extraWounds": {
        // They are dealt to somebody, so it is no roll "against" that one.
        const to = loop && loop.said !== "each" ? this.who("target", "to") : "";
        const { amount, tail } = this.amount(value, noun("extraWound"));
        return this.t(to ? "Roll.woundsTo" : "Roll.wounds", { amount, to, tail });
      }
      case "dice": {
        const via = { verb: "added", each: this.t("Noun.bonus.each"), count: this.t("Noun.bonus.count") };
        const { amount, tail } = this.amount(value, noun("bonus"), { via });
        return said(this.t("Roll.dice", { amount, roll: this.roll }), tail);
      }
      default:
        throw wordless("change of a roll", what);
    }
  }

  /** Several conditions of one block each, alike but for which one it is. */
  conditions(blocks) {
    return {
      body: this.changeCondition(
        blocks[0],
        blocks.map((block) => block.condition),
      ),
    };
  }

  changeCondition(block, ids = [block.condition]) {
    const { who, change, strength, lasts, length } = block;
    const conditions = this.list(
      ids.map((id) => this.condition(id)),
      "and",
    );
    const count = ids.length === 1 ? "one" : "other";
    if (change === "remove") return this.t(`Condition.remove.${count}`, { conditions, from: this.who(who, "from") });
    if (change !== "add") throw wordless("change of a condition", change);
    let clause = this.t(`Condition.add.${count}`, { conditions, to: this.who(who, "to") });
    if (strength) {
      const value = folded(strength);
      const key = isNumber(value) ? "number" : "value";
      clause += this.t(`Condition.strength.${key}`, { n: this.value(value) });
    }
    if (lasts) {
      const value = folded(length);
      // Turns are the bearer's own.
      const key = lasts === "turns" ? `Condition.turns.${who === "self" ? "self" : "other"}` : `Condition.${lasts}`;
      if (!isNumber(value)) clause += this.t(`${key}.value`, { value: this.value(value) });
      else clause += this.n(key, value.number);
    }
    return clause;
  }

  disarmBoost({ who }) {
    return this.t("Boost.disarm", { from: this.who(who, "from") });
  }

  changeTurns({ who, change, amount }) {
    const value = folded(amount);
    const isSelf = who === "self";
    if (change === "lost") {
      if (!isNumber(value)) throw new Untold("calculation");
      return isSelf
        ? this.n("Turns.loseSelf", value.number)
        : this.n("Turns.lose", value.number, { who: this.who(who, "subj") });
    }
    const noun = (form, count) =>
      form === "amount" ? this.n(`Turns.${change}`, count) : this.t(`Turns.${change}.${form}`);
    const to = isSelf ? "" : this.who(who, "to");
    const { amount: words, tail } = this.amount(value, noun);
    const clause = isSelf ? this.t("Turns.take", { amount: words }) : this.t("Turns.give", { amount: words, to });
    return tail ? this.t("Amount.tail", { clause, tail }) : clause;
  }

  /* -------------------------------------------- */
  /*  Sentences                                   */
  /* -------------------------------------------- */

  /** A sentence with what stands before its clause, still in lower case and without its full stop. */
  sentence({ body, needs, isElse, each = [], tests = [] }) {
    const clause = needs ? this.t(this.isFired ? "Require.fires" : "Require.use", { tests: this.tests(needs) }) : body;
    const leads = [
      ...(isElse ? [this.t("Lead.else")] : []),
      ...each,
      ...(tests.length ? [this.t("Lead.if", { tests: this.tests(tests) })] : []),
    ];
    return leads.reduceRight((said, lead) => this.t("Lead.join", { lead, clause: said }), clause);
  }
}

/** Whether a sentence is one clause that others may be joined to. */
export const isPlain = ({ isElse, each, tests, isLong }) => !isElse && !isLong && !each?.length && !tests?.length;

/**
 * How a number that is chosen reads in the block that takes it: from `least` to `most`, or any number of what its unit has
 * (`most` null). Null where the block has to speak of the choice as its own sentence.
 */
function rangeFor(block, least, most) {
  const takes = ["changePool", "transferPool", "addDice"].includes(block.type) && block.amount.type === "chosen";
  if (!takes || !isNumber(least) || block.change === "set") return null;
  if (block.type === "addDice" && (block.what ?? "dice") !== "dice") return null;
  /** What is taken from: nobody can give more than that anyway. */
  const from = block.type === "transferPool" ? block.from : block.change === "remove" ? block.who : null;
  const isOwn = (value) => value.type === "stat" && value.who === from && value.stat === block.pool;
  const bound =
    most.type === "pick" && most.operator === "smaller"
      ? isOwn(most.left)
        ? most.right
        : isOwn(most.right)
          ? most.left
          : most
      : most;
  const low = Math.max(0, least.number);
  // "Remove 1 to 3" would promise 1 of somebody who may have none: what is lost is lost up to the number chosen.
  if (from && low) return null;
  // Only who cannot choose more than there is has lost what was chosen: "for each STRIKE die you removed".
  const isExact = !from || bound !== most;
  if (isNumber(bound)) return bound.number > low ? { least: low, most: bound.number, isExact } : null;
  return isOwn(bound) && !low ? { least: 0, most: null, isExact: true } : null;
}
