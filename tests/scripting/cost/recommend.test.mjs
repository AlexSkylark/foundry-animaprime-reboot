import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ACTION_TYPES } from "../../../src/config/constants.mjs";
import { CONDITIONS, DOT_CLEANSE_FACE } from "../../../src/rules/conditions.mjs";
import { describeCost, numberText } from "../../../src/scripting/cost/describe.mjs";
import * as PRICES from "../../../src/scripting/cost/prices.mjs";
import { BLOCK_READERS, ESTIMATES, TEST_READERS } from "../../../src/scripting/cost/read.mjs";
import { recommendCost } from "../../../src/scripting/cost/recommend.mjs";
import {
  BLOCKS,
  LIMITS,
  ROLL_CHANGES,
  ROLL_NUMBERS,
  SLOTS,
  STATS,
  TESTS,
  VALUES,
  isOffered,
} from "../../../src/scripting/registry.mjs";
import { validateScript } from "../../../src/scripting/validate.mjs";
import * as t from "../helpers.mjs";
import { CATALOGUE, EXAMPLES } from "./cards.mjs";

const {
  always,
  compare,
  condition,
  count,
  forEach,
  forEachUnit,
  has,
  n,
  need,
  never,
  pool,
  repeat,
  script,
  stat,
  when,
} = t;
const { changeRoll, rollDice, total } = t;

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const languages = { en: read("../../../lang/en.json"), pt: read("../../../lang/pt-BR.json") };
const formatIn = (language) => (key, data) => {
  const text = key.split(".").reduce((inner, part) => inner?.[part], languages[language]);
  if (typeof text !== "string") throw new Error(`No text for ${key}`);
  return text.replace(/\{(\w+)\}/g, (_match, name) => {
    if (typeof data?.[name] !== "string") throw new Error(`${key} needs ${name}`);
    return data[name];
  });
};

const card = (type, slots = {}, more = {}) => ({ type, system: {}, script: script(slots), ...more });
const power = (...after) => card("power", { after });
const extra = (...after) => card("extra", { after });
const reaction = (...after) => card("reaction", { after });
const strike = (system, slots = {}, more = {}) =>
  card("strike", slots, { system: { roll: "1d", sdl: 3, targets: 1, ...system }, ...more });
const gain = (who, name, amount = 1) => pool(who, "add", amount, name);
const lose = (who, name, amount = 1) => pool(who, "remove", amount, name);
const points = (value, owner) => recommendCost(value, owner).points;
const adviceOf = (value) => recommendCost(value).advice.map(({ id }) => id);
const lineOf = (value, id) => recommendCost(value).lines.find((line) => line.id === id);
const hit = { type: "roll", result: "hit" };

const packs = ["basic-actions", "basic-vehicle-actions"].flatMap((pack) => {
  const folder = new URL(`../../../packs-src/${pack}/`, import.meta.url);
  return readdirSync(folder).map((file) => JSON.parse(readFileSync(new URL(file, folder), "utf8")));
});

it("counts a transfer as a loss of the one and a gain of the other", () => {
  const moved = power(t.transfer("target", "self", 2, "strike"));
  expect(points(moved)).toBe(points(power(lose("target", "strike", 2), gain("self", "strike", 2))));
  expect(points(power(t.transfer("self", "self", 2, "strike")))).toBe(points(power()));
});

it("takes the side of the target from the card, before what its requirements let through", () => {
  const helps = (system) => recommendCost({ ...power(gain("target", "threat", 2)), system }).points;
  expect(helps({ targetSide: "hostile" })).toBeGreaterThan(helps({ targetSide: "friendly" }));
  expect(helps({ targetSide: "any" })).toBe(helps({}));
});

describe("what the user of the card chooses", () => {
  const strikes = pool("target", "remove", 2, "strike");
  const threat = pool("target", "add", 3, "threat");
  const dazed = condition("target", "add", "dazed");
  const cost = (...blocks) =>
    points(card("power", { requirements: [need(compare(count, "equal", n(1)))], after: blocks }));
  const all = { Strikes: [strikes], Threat: [threat], Dazed: [dazed], Nothing: [] };

  it("of several ways costs what the dearest does, and the others are shown without counting", () => {
    const value = power(t.choose(all));
    expect(cost(t.choose(all))).toBe(cost(threat));
    const { lines } = recommendCost(value);
    expect(lines.filter(({ isCounted }) => isCounted).map(({ id }) => id)).toEqual(["target.threat"]);
    expect(lines.filter(({ isCounted }) => isCounted === false)).toHaveLength(2);
  });
  it("some of a list costs the dearest of them, as many as may be chosen", () => {
    expect(cost(t.choose(all, { most: 2 }))).toBe(cost(strikes, threat));
    expect(cost(t.choose(all, { most: 3 }))).toBe(cost(strikes, threat, dazed));
    expect(cost(t.choose(all, { least: 0, most: 0 }))).toBe(0);
  });
  it("an amount is taken as the most the card allows, wherever the card looks at it", () => {
    const take = pool("target", "remove", t.chosen, "strike");
    expect(cost(t.chooseNumber(1, 3), take)).toBe(cost(pool("target", "remove", 3, "strike")));
    expect(cost(t.chooseNumber(0, 5), t.chooseNumber(0, 2), when(always, [take]))).toBe(cost(strikes));
    const guess = recommendCost(power(t.chooseNumber(0, stat("target", "strike")), take));
    expect(guess.lines.map(({ id, isTypical }) => [id, isTypical])).toEqual([["target.strike", true]]);
    const known = recommendCost(power(t.chooseNumber(0, 2), take));
    expect(known.lines[0].isTypical).toBe(false);
  });
});

describe("the tables of the document", () => {
  const shipped = packs.filter(({ type }) => ACTION_TYPES.includes(type));

  it("knows all thirteen shipped cards", () => {
    expect(shipped).toHaveLength(13);
  });
  it.each(shipped.map((each) => [each.name, each]))("5.1 %s comes out at its printed cost", (_name, each) => {
    const value = { type: each.type, system: each.system, script: each.system.script ?? script() };
    expect(validateScript(value.script, { actionType: each.type })).toEqual([]);
    expect(recommendCost(value)).toMatchObject({ recommended: each.system.cost, cost: each.system.cost });
  });

  const rows = Object.entries({ ...EXAMPLES, ...CATALOGUE }).map(([name, [cost, value]]) => [name, cost, value]);
  it.each(rows)("5.2 and 2.8 %s: %i", (_name, cost, value) => {
    expect(validateScript(value.script, { actionType: value.type })).toEqual([]);
    expect(recommendCost(value).recommended).toBe(cost);
  });
  it("2.8 the exact points where the first version of its table said something else", () => {
    const exact = (name) => points(CATALOGUE[name][1]);
    // 2 charge × 1.4 as a rider × 0.75 × 0.75 for its two tests on the roll.
    expect(exact("B3 Fuel Leak")).toBe(1.58);
    // Doomed 4 × 0.7 × 0.7 for a pair of conditions, less 2 for the two that go.
    expect(exact("C2 Critical Mass")).toBe(0);
    // Three conditions at 2 × 0.7 each, and the cleanse 3 × 0.65.
    expect(exact("C3 Return to Sender")).toBe(6.15);
    // One strike die for each firing.
    expect(exact("C7 Withering")).toBe(1);
  });
  it("1 shows Unleash as in the first example", () => {
    const {
      lines,
      points: exact,
      ...rest
    } = recommendCost(EXAMPLES["Unleash, once per fight"][1], { category: "boss" });
    expect(lines.map(({ id, points: of, total: after }) => [id, of ?? after])).toEqual([
      ["numbers", 12.5],
      ["roll.dice", 9],
      ["needs.self.immobilized", 8.6],
      ["oncePerFight", 5.16],
    ]);
    expect(exact).toBe(5.16);
    expect(rest).toMatchObject({ recommended: 5, cost: 3, discount: 2, category: "boss" });
  });
  it("1 shows Shake It Off as in the second", () => {
    const { lines, points: exact } = recommendCost(CATALOGUE["C6 Shake It Off"][1]);
    expect(exact).toBe(2.13);
    expect(lines.map(({ id, points: of, factors }) => [id, of, factors.map(({ factor }) => factor)])).toEqual([
      ["self.cleanse", 2.73, [1.4, 0.65]],
      ["self.strike", -0.6, []],
    ]);
  });
  it("2.3 a 4d+2 strike with 10 threat on its user costs 3", () => {
    const value = strike({ roll: "4d+2" }, { after: [gain("self", "threat", 10)] });
    expect(recommendCost(value)).toMatchObject({ recommended: 3, points: 3 });
  });
  it("comes out as the cards of the GM guide", () => {
    const near = {
      type: "all",
      tests: [{ type: "not", test: hit }, compare({ type: "roll", result: "successes" }, "atLeast", n(2))],
    };
    const burning = when(near, [condition("target", "add", "burning")]);
    expect(recommendCost(strike({ roll: "2d" }, { after: [burning] }))).toMatchObject({ points: 2.58, cost: 3 });
    expect(recommendCost(strike({ roll: "2d" }, { after: [burning, gain("self", "threat")] }))).toMatchObject({
      points: 1.58,
      cost: 2,
    });
    const sweep = extra(forEachUnit("enemies", gain("unit", "threat")));
    expect(recommendCost(sweep, { category: "majorBoss" })).toMatchObject({ points: 4.2, recommended: 4, cost: 1 });
  });
});

describe("what is priced", () => {
  it("is everything in the registry, or it is marked as not read", () => {
    expect(Object.keys(BLOCK_READERS).sort()).toEqual(Object.keys(BLOCKS).sort());
    expect(Object.keys(ESTIMATES).sort()).toEqual(Object.keys(VALUES).sort());
    expect(Object.keys(TEST_READERS).sort()).toEqual(Object.keys(TESTS).sort());
    const unread = Object.keys(BLOCK_READERS).filter((id) => !BLOCK_READERS[id]);
    expect(unread).toEqual(["note"]);
    const pools = STATS.filter((each) => each.pool).map(({ id }) => id);
    expect(Object.keys(PRICES.POOLS).sort()).toEqual(pools.sort());
    expect(Object.keys(PRICES.TYPICAL.stats).sort()).toEqual(STATS.map(({ id }) => id).sort());
    expect(Object.keys(PRICES.TYPICAL.roll).sort()).toEqual(ROLL_NUMBERS.map(({ id }) => id).sort());
    expect(Object.keys(PRICES.ROLL_PRICES).sort()).toEqual(ROLL_CHANGES.map(({ id }) => id).sort());
    expect(Object.keys(PRICES.CONDITION_PRICES).sort()).toEqual(CONDITIONS.map(({ id }) => id).sort());
    expect(Object.keys(PRICES.DELIVERY).sort()).toEqual([...ACTION_TYPES].sort());
  });
  it("2.1 the card's own numbers", () => {
    const cases = { "1d": 0, "3d": 2, "1d+2": 3, "2d+1": 2.5, "2d-1": 1 };
    for (const [roll, expected] of Object.entries(cases)) expect(points(strike({ roll })), roll).toBe(expected);
    expect(points(strike({ sdl: 5 }))).toBe(0.8);
    expect(points(strike({ sdl: 1, roll: "2d" }))).toBe(0.6);
    expect(points(strike({ range: "long" }))).toBe(0.4);
    expect([1, 2, 3, 4, 99].map((targets) => points(strike({ roll: "2d", targets })))).toEqual([1, 2, 3, 5, 5]);
    // Dice × targets, less the one of a basic strike, which is free against one target only.
    const single = [1, 2, 3, 4, 99].map((targets) => recommendCost(strike({ targets })));
    expect(single.map((each) => each.points)).toEqual([0, 0.5, 1, 2, 2]);
    expect(single.map((each) => each.recommended)).toEqual([0, 1, 1, 2, 2]);
    expect(points(strike({ roll: "0d", targets: 99 }))).toBe(0);
    const faces = (...gains) => Object.fromEntries(gains.map((face, i) => [`r${i + 1}`, face]));
    const maneuver = (roll, ...gains) => ({
      type: "maneuver",
      system: { roll, gain: faces(...gains), basicManeuver: true },
    });
    expect(points(maneuver("8d", 0, 0, 1, 1, 1, 2))).toBe(1.4);
    expect(points(maneuver("6d", 0, 1, 1, 1, 1, 2))).toBe(1);
    expect(points(maneuver("6d", 0, 0, 1, 2, 2, 2))).toBe(1);
    expect(points(maneuver("7d", 0, 0, 1, 1, 1, 1))).toBe(0.2);
    expect(lineOf(strike({ sdl: 2 }), "numbers")).toMatchObject({ kind: "drawback", points: -0.2 });
    // What it gives up counts once: 3 − 1 for the die, less 0.2. Two points fewer at two targets: 0.5 − 0.4.
    expect(lineOf(strike({ sdl: 2, targets: 99 }), "numbers")).toMatchObject({ kind: "gain", points: 1.8 });
    expect(lineOf(strike({ sdl: 1, targets: 2 }), "numbers").points).toBe(0.1);
    expect(lineOf(strike({ sdl: 0, targets: 2 }), "numbers")).toMatchObject({ kind: "drawback", points: -0.1 });
    expect(
      points({
        ...maneuver("8d", 0, 0, 1, 1, 1, 2),
        system: { ...maneuver("8d", 0, 0, 1, 1, 1, 2).system, basicManeuver: false },
      }),
    ).toBe(1.05);
  });
  it("2.2 threat on an enemy, and past the end of the list", () => {
    const threat = (amount) => points(power(gain("target", "threat", amount)));
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(threat)).toEqual([
      1, 2, 3.5, 5, 6.5, 8, 10, 12, 14, 16, 18.5, 21,
    ]);
  });
  it("2.2 healing on a card that can bring back the knocked out, as a revival", () => {
    const heal = { ...reaction(lose("target", "wounds")) };
    const priced = (raisesFallen) => points({ ...heal, system: { ...heal.system, raisesFallen } });
    expect([undefined, false, true].map(priced)).toEqual([4, 4, 6]);
    const wound = reaction(gain("target", "wounds"));
    expect(points({ ...wound, system: { ...wound.system, raisesFallen: true } })).toBe(points(wound));
  });
  it("2.2 a condition by its strength", () => {
    const shielded = (strength) => points(power(condition("target", "add", "shielded", strength)));
    expect([undefined, n(2), n(4), n(1), n(0)].map(shielded)).toEqual([4, 4, 8, 2, 0]);
    expect(points(power(condition("target", "add", "marked", n(5))))).toBe(0.5);
  });
  it("2.2 and 2.3 every price as the document has it", () => {
    const on = (...blocks) => points(reaction(...blocks));
    const give = Object.fromEntries(
      Object.keys(PRICES.POOLS).map((id) => [
        id,
        [
          gain("target", id),
          lose("target", id),
          20 - on(gain("target", "charge", 20), gain("self", id)),
          20 - on(gain("target", "charge", 20), lose("self", id)),
        ].map((it) => (typeof it === "number" ? Math.round(it * 100) / 100 : on(it))),
      ]),
    );
    // For one: a target gains it, a target loses it; what it pays back when the user gains it, and loses it.
    expect(give).toEqual({
      ...{ strike: [0.7, 1, -0.7, 0.6], charge: [1, 1, -1, 1], focus: [1.5, 1, -1.5, 1], threat: [1, 1, 1, -1] },
      ...{ progress: [1, 1, -1, -1], countdown: [3, 3, -3, -3], wounds: [10, 4, 4, -2.6], rerolls: [3, 3, -3, 1.5] },
      ...{ edge: [1, 1, -1, 0.5], guard: [1, 1, -1, 0.5], counter: [1, 0, -1, 1] },
    });
    const conditions = Object.fromEntries(CONDITIONS.map(({ id }) => [id, on(condition("target", "add", id))]));
    expect(conditions).toEqual({
      ...{ burning: 2, bleeding: 2, poisoned: 2, weakened: 2, dazed: 2, hexed: 2, empowered: 2 },
      ...{
        doomed: 4,
        shielded: 4,
        unguarded: 4,
        quickened: 1,
        supported: 1,
        marked: 0.5,
        immobilized: 0.5,
        diseased: 0.5,
      },
    });
    const byHand = Object.fromEntries(
      [...Object.keys(PRICES.BY_HAND), "boost", "dice", "modifier", "cleanse"].map((effect) => [
        effect,
        points({ ...card("reaction"), costing: { added: [{ effect }] } }),
      ]),
    );
    expect(byHand).toEqual({
      ...{
        revive: 6,
        lostTurn: 6,
        extraTurn: 6,
        extraAction: 6,
        weakness: 2,
        resistance: 2,
        cheaperCard: 1,
        damageType: 1,
        diceLimit: 0.5,
      },
      ...{ other: 1, boost: 2, dice: 1, modifier: 1.5, cleanse: 1.5 },
    });
    // On a harmful condition of the user, and on a good one it gives up.
    const paid = (block) => 20 - on(gain("target", "charge", 20), block);
    expect(paid(condition("self", "add", "doomed"))).toBe(2);
    expect(paid(condition("self", "remove", "shielded"))).toBe(2);
    expect(
      points(
        card(
          "boost",
          { before: [changeRoll("dice", 3), lose("self", "focus")] },
          { system: { actionTypes: ["strike"] } },
        ),
      ),
    ).toBe(2.6);
    expect(points(card("boost", { before: [changeRoll("dice", 3)] }))).toBe(4.2);
    expect(points(strike({}, { before: [changeRoll("modifier", 2)] }))).toBe(3);
    expect(points(card("boost", { before: [changeRoll("dice", 2)] }, { system: { actionTypes: ["maneuver"] } }))).toBe(
      1.4,
    );
  });
  it("2.2 which conditions are harmful, and which are only flags", () => {
    const isDrawback = (change) =>
      CONDITIONS.map(({ id }) => id).filter((id) => {
        const [line] = recommendCost(reaction(condition("self", change, id))).lines;
        return line.kind === "drawback";
      });
    const helpful = ["quickened", "empowered", "shielded", "supported"];
    expect(isDrawback("remove").sort()).toEqual([...helpful].sort());
    expect(isDrawback("add")).toEqual(CONDITIONS.map(({ id }) => id).filter((id) => !helpful.includes(id)));
    // One the card asks for is spent. A flag is worth nothing to anybody then.
    const spent = (id) =>
      recommendCost(
        card("reaction", { requirements: [need(has("self", id))], after: [condition("self", "remove", id)] }),
      ).lines.filter(({ kind }) => kind !== "factor").length;
    expect(["marked", "immobilized", "diseased", "burning", "shielded"].map(spent)).toEqual([0, 0, 0, 1, 1]);
    expect(lineOf(reaction({ type: "disarmBoost", who: "self" }), "self.boost")).toMatchObject({
      kind: "drawback",
      points: -1,
    });
  });
  it("2.5 to 2.7 every factor as the document has it", () => {
    const ticked = (type, id) =>
      points({
        ...card(
          type,
          { after: [gain("target", "edge", 10)] },
          { system: { roll: "1d", targets: 1, actionTypes: ["strike"] } },
        ),
        costing: { ticked: [id] },
      });
    const base = { strike: 14, power: 10, boost: 14, reaction: 10 };
    const factor = (type, id) => Math.round((ticked(type, id) / base[type]) * 100) / 100;
    expect([
      factor("strike", "anyWeakness"),
      factor("reaction", "noHostileReactions"),
      factor("power", "longReach"),
    ]).toEqual([1.5, 1.25, 1.2]);
    const limits = {
      notSelf: 0.6,
      noFriendlyReactions: 0.75,
      defeatsUser: 0.5,
      focusPaidByOther: 0.8,
      later: 0.75,
      oneTurn: 0.5,
    };
    for (const [id, expected] of Object.entries(limits)) expect(factor("reaction", id), id).toBe(expected);
    expect([factor("strike", "noThreat"), factor("power", "object"), factor("boost", "oneDamageType")]).toEqual([
      0.6, 0.5, 0.7,
    ]);
    const often = (id) =>
      points({ ...reaction(gain("target", "edge", 10)), costing: { corrected: [{ line: "target.edge", often: id }] } });
    expect(PRICES.FREQUENCIES.map(often)).toEqual([10, 7, 4, 7.5, 5, 7.5, 6.5]);
  });
  it("3 every typical number", () => {
    const amount = (value) => lineOf(card("strike", { after: [gain("target", "edge", value)] }), "target.edge").amount;
    const stats = Object.fromEntries(
      STATS.map(({ id }) => [id, amount(stat("self", id))]).filter(([id]) => !["edge", "guard"].includes(id)),
    );
    expect(stats).toEqual({
      ...{ strike: 3, charge: 2, focus: 1, threat: 2, wounds: 1, progress: 2 },
      ...{ focusMax: 2, woundsMax: 2, defense: 5, difficulty: 8, rerolls: 1, counter: 2, countdown: 3 },
    });
    expect([amount(stat("self", "edge")), amount(stat("self", "guard"))]).toEqual([0, 0]);
    expect(["successes", "wounds"].map((result) => amount({ type: "roll", result }))).toEqual([3, 1]);
    const rolled = (type, result) =>
      lineOf(card(type, { after: [gain("target", "edge", { type: "roll", result })] }), "target.edge").amount;
    expect([rolled("maneuver", "strike"), rolled("maneuver", "charge"), rolled("achievement", "progress")]).toEqual([
      3, 1, 2,
    ]);
    expect([1, 3, 6, 7].map((face) => amount(t.faces(face)))).toEqual([4.5, 3, 0.75, 0]);
    expect([
      amount(count),
      amount(t.roundNumber),
      amount({ type: "conditionStrength", who: "self", condition: "shielded" }),
    ]).toEqual([1, 3, 2]);
    expect(["allies", "side", "enemies", "everyone"].map((group) => amount(t.unitCount(group)))).toEqual([2, 3, 4, 7]);
    expect(amount({ ...t.unitCount("enemies"), condition: "marked" })).toBe(1);
    expect(amount({ type: "divide", left: n(7), right: n(2) })).toBe(3);
  });
  it("2.3 drawbacks stop at their ceilings, for the whole card", () => {
    const rich = gain("target", "wounds");
    const with_ = (...blocks) => 10 - points(power(rich, ...blocks));
    expect([1, 2, 3, 4, 9].map((amount) => with_(gain("self", "threat", amount)))).toEqual([1, 2, 2.5, 3, 3]);
    expect([1, 3, 9].map((amount) => Math.round(with_(lose("self", "strike", amount)) * 10))).toEqual([6, 18, 18]);
    expect([1, 2].map((amount) => with_(gain("self", "wounds", amount)))).toEqual([4, 4]);
    expect(with_(lose("self", "charge", 5))).toBe(5);
    // The order of the blocks does not matter: what always happens fills a ceiling first.
    const more = gain("self", "threat", 2);
    const perhaps = when(has("self", "marked"), [gain("self", "threat", 3)]);
    expect(with_(more, perhaps)).toBeCloseTo(2 + 0.7, 5);
    expect(with_(perhaps, more)).toBeCloseTo(2 + 0.7, 5);
    // Two ways of an `if` are two lines, but one ceiling.
    const flagged = has("self", "marked");
    expect(with_(when(flagged, [gain("self", "threat", 4)], [gain("self", "threat", 4)]))).toBeCloseTo(3 * 0.7, 5);
  });
  it("2.3 the same pool of the same unit is netted, and nothing is left of nothing", () => {
    expect(recommendCost(power(gain("self", "threat", 2), lose("self", "threat", 2))).lines).toEqual([]);
    expect(lineOf(extra(gain("self", "strike", 3), lose("self", "strike", 1)), "self.strike").amount).toBe(2);
  });
  it("2.4 how a line is delivered", () => {
    const blocks = [gain("target", "edge", 2)];
    const by = Object.fromEntries(
      ACTION_TYPES.map((type) => [
        type,
        points(
          card(
            type,
            { after: blocks },
            {
              system: {
                roll: type === "maneuver" ? "6d" : "1d",
                targets: 1,
                basicManeuver: true,
                gain: { r3: 1, r4: 1, r5: 1, r6: 2 },
                actionTypes: ["strike"],
              },
            },
          ),
        ),
      ]),
    );
    expect(by).toEqual({ maneuver: 2.8, strike: 2.8, achievement: 2.8, power: 2, boost: 2.8, reaction: 2, extra: 2.8 });
  });
  it("2.4 a time makes nothing cheaper that ends by its roll", () => {
    const cost = (id, more) => points(power({ ...condition("target", "add", id), ...more }));
    const brief = { lasts: "turns", length: n(1) };
    expect(cost("dazed", brief)).toBeLessThan(cost("dazed"));
    for (const id of Object.keys(DOT_CLEANSE_FACE))
      for (const more of [brief, { ...brief, length: n(0) }]) expect(cost(id, more)).toBe(cost(id));
  });
  it("2.4 a turn pays 3 points of what the own side gets, on a power only", () => {
    expect(points(power(gain("self", "charge", 5)))).toBe(2);
    expect(points(power(gain("target", "focus", 4)))).toBe(3);
    expect(points(reaction(gain("self", "charge", 5)))).toBe(5);
    expect(points(power(lose("target", "charge", 5)))).toBe(5);
    expect(lineOf(power(gain("self", "charge", 2)), "turn").points).toBe(-2);
  });
  it("2.5 targets", () => {
    const each = (most, ...blocks) =>
      points(
        card("power", {
          requirements: most ? [need(compare(count, "atMost", n(most)))] : [],
          after: [forEach(...blocks)],
        }),
      );
    expect([1, 2, 3, 4, 9, 0].map((most) => each(most, lose("target", "charge")))).toEqual([1, 1.5, 2, 3, 3, 3]);
    expect([1, 2, 3, 4, 9, 0].map((most) => each(most, gain("target", "edge")))).toEqual([1, 2, 3, 4, 9, 3]);
    // Outside the loop it is one target; inside, what happens to the user happens each time.
    expect(points(power(lose("target", "charge")))).toBe(1);
    expect(each(3, gain("self", "edge"))).toBe(3);
    expect(points({ ...power(forEach(lose("target", "charge"))), costing: { targets: 2 } })).toBe(1.5);
    // Bonus dice are for every roll of a strike, in a loop or not; a boost has no targets of its own.
    for (const block of [changeRoll("dice", 2), forEach(changeRoll("dice", 2))]) {
      // 3 dice for each of three targets, less the basic one.
      expect(points(strike({ targets: 3 }, { before: [block] }))).toBe(5);
      expect(points(card("boost", { before: [block] }, { system: { actionTypes: ["strike"] } }))).toBe(2);
    }
  });
  it("2.5 only a strike rolls for each target, and an achievement has one goal", () => {
    const dice = forEach(changeRoll("dice", 2));
    const of = (type) =>
      points(
        card(
          type,
          { before: [dice] },
          {
            system: {
              roll: type === "maneuver" ? "6d" : "1d",
              basicManeuver: true,
              gain: { r3: 1, r4: 1, r5: 1, r6: 2 },
            },
          },
        ),
      );
    expect([of("strike"), of("achievement"), of("maneuver")]).toEqual([8, 2, 1.4]);
    expect(
      points(card("achievement", { after: [forEach(gain("target", "edge"))] }, { system: { roll: "1d", targets: 9 } })),
    ).toBe(1.4);
  });
  it("2.6 what only asks whether the card can do its work is no limitation", () => {
    const needing = (test, ...after) => points(card("reaction", { requirements: [need(test)], after }));
    const pay = lose("self", "charge", 2);
    const give = gain("target", "edge", 5);
    expect(needing(compare(stat("self", "charge"), "atLeast", n(2)), pay, give)).toBe(3);
    expect(needing(compare(stat("self", "charge"), "more", n(1)), pay, give)).toBe(3);
    expect(needing(compare(n(2), "atMost", stat("self", "charge")), pay, give)).toBe(3);
    expect(needing(compare(stat("self", "charge"), "notEqual", n(0)), pay, give)).toBe(3);
    expect(needing(compare(count, "equal", n(1)), pay, give)).toBe(3);
    expect(needing(always, pay, give)).toBe(3);
    expect(needing({ type: "isOnSide", who: "target" }, pay, give)).toBe(3);
    // More than it takes, less than something, or a number it leaves alone is one.
    expect(needing(compare(stat("self", "charge"), "atLeast", n(3)), pay, give)).toBe(1.75);
    expect(needing(compare(stat("self", "charge"), "atMost", n(2)), pay, give)).toBe(1.75);
    expect(needing(compare(stat("target", "charge"), "atLeast", n(1)), pay, give)).toBe(1.75);
  });
  it("2.6 room for what it gives is no limitation, but only up to what it gives", () => {
    const needing = (test, ...after) =>
      points(card("reaction", { requirements: [need(test)], after: [gain("target", "edge", 4), ...after] }));
    const [focus, max] = [stat("self", "focus"), stat("self", "focusMax")];
    const refill = gain("self", "focus", 2);
    expect(needing(compare(focus, "less", max), refill)).toBe(7);
    expect(needing(compare(t.math(max, "subtract", focus), "atLeast", n(2)), refill)).toBe(7);
    expect(needing(compare(t.math(max, "subtract", focus), "atLeast", n(3)), refill)).toBe(5.25);
    expect(needing(compare(focus, "less", max))).toBe(3);
    expect(needing(compare(focus, "less", stat("target", "focusMax")), refill)).toBe(5.25);
    expect(needing(compare(focus, "less", stat("self", "woundsMax")), refill)).toBe(5.25);
    expect(needing(compare(stat("self", "charge"), "notEqual", n(1)), lose("self", "charge", 2))).toBe(1);
    expect(needing(compare(stat("self", "charge"), "equal", n(1)), lose("self", "charge", 2))).toBe(1);
  });
  it("2.6 names what a limitation is about", () => {
    const [wounds, max] = [stat("self", "wounds"), stat("self", "woundsMax")];
    const needs = (test) => {
      const value = card("reaction", { requirements: [need(test)], after: [gain("target", "edge")] });
      const recommendation = recommendCost(value);
      return [recommendation.lines[1].id, describeCost(recommendation, formatIn("en")).lines[1].text];
    };
    expect(needs(compare(t.math(max, "subtract", wounds), "atLeast", n(1)))).toEqual([
      "needs.self.wounds",
      "needs something that is sometimes true: wounds",
    ]);
    expect(needs(compare(t.roundNumber, "atLeast", n(5)))).toEqual([
      "needs.round",
      "needs something that is sometimes true",
    ]);
    expect(needs(t.lookAt("target", "exposed"))).toEqual([
      "needs.target.threat",
      "needs something that is sometimes true: threat dice",
    ]);
    expect(needs({ type: "isType", who: "target", actorType: "vehicle" })[0]).toBe("needs.target.vehicle");
    expect(needs(compare({ type: "conditionStrength", who: "self", condition: "shielded" }, "more", n(2)))[1]).toBe(
      "needs a condition that anyone may give: Shielded",
    );
    const sixes = strike({}, { after: [when(compare(t.faces(6), "atLeast", n(2)), [gain("target", "edge")])] });
    expect(lineOf(sixes, "target.edge").factors.map(({ id }) => id)).toEqual(["beside", "roll"]);
    // Two that are about the same number can be told apart.
    const twice = card("reaction", {
      requirements: [compare(wounds, "more", n(1)), compare(wounds, "less", n(4))].map(need),
    });
    expect(recommendCost(twice).lines.map(({ id }) => id)).toEqual(["needs.self.wounds", "needs.self.wounds#2"]);
  });
  it("reads requirements wherever they always hold", () => {
    const needing = (block) => points(card("reaction", { requirements: [block], after: [gain("target", "edge", 10)] }));
    const marked = need(has("target", "marked"));
    expect(needing(forEach(marked))).toBe(7);
    expect(needing(forEachUnit("enemies", need(has("unit", "marked"))))).toBe(7);
    expect(needing(when(has("self", "dazed"), [marked]))).toBe(10);
    // Only what is said about targets limits their number, and only their side is asked about.
    const all = (test) =>
      points(card("reaction", { requirements: [need(test)], after: [forEach(gain("target", "edge", 2))] }));
    expect(all(compare(stat("self", "strike"), "atMost", n(1)))).toBe(4.5);
    expect(all(compare(count, "atLeast", n(2)))).toBe(6);
    expect(all(compare(count, "less", n(3)))).toBe(4);
    const harm = (test) =>
      lineOf(card("power", { requirements: [need(test)], after: [gain("target", "threat")] }), "target.threat").kind;
    const isOnSide = (who) => ({ type: "isOnSide", who });
    expect([harm(isOnSide("target")), harm(isOnSide("self")), harm({ type: "not", test: isOnSide("target") })]).toEqual(
      ["drawback", "gain", "gain"],
    );
  });
  it("2.6 Last Breath is one limitation, however it is written", () => {
    const [wounds, max, threat, defense] = ["wounds", "woundsMax", "threat", "defense"].map((name) =>
      stat("self", name),
    );
    const breath = (...tests) =>
      recommendCost(card("reaction", { requirements: tests.map(need), after: [gain("target", "edge", 5)] }));
    const lasts = [
      compare(t.math(max, "subtract", wounds), "atMost", n(1)),
      compare(t.math(max, "subtract", wounds), "equal", n(1)),
      compare(t.math(max, "subtract", wounds), "less", n(2)),
      compare(t.math(wounds, "add", n(1)), "atLeast", max),
      compare(wounds, "more", t.math(max, "subtract", n(2))),
    ];
    for (const last of lasts) {
      const full = compare(threat, "atLeast", defense);
      expect(breath(last, full)).toMatchObject({ points: 1 });
      expect(breath({ type: "all", tests: [full, last] }).lines.at(-1).id).toBe("needs.lastBreath");
    }
    // One of the two alone is a state that is sometimes true.
    expect(breath(lasts[0]).points).toBe(3.75);
    expect(breath(compare(threat, "atLeast", defense)).points).toBe(3.75);
    expect(
      breath(compare(t.math(max, "subtract", wounds), "atMost", n(2)), compare(threat, "atLeast", defense)).points,
    ).toBeCloseTo(2.81, 2);
  });
  it("2.6 limitations together never go below 0.2, of a line and of the card", () => {
    const tests = [
      has("target", "marked"),
      has("target", "dazed"),
      has("target", "hexed"),
      has("target", "burning"),
      hit,
    ];
    const value = strike({}, { after: [when({ type: "all", tests }, [gain("target", "edge", 5)])] });
    expect(points(value)).toBe(1.4);
    expect(adviceOf(value)).toContain("held");
    const whole = {
      ...reaction(gain("target", "edge", 5)),
      costing: { ticked: ["defeatsUser", "oneTurn", "later"], moment: "rarely" },
    };
    expect(points(whole)).toBe(1);
    const both = {
      ...reaction(when(has("target", "marked"), [gain("target", "edge", 5)]), gain("self", "edge", 5)),
      costing: { ticked: ["defeatsUser", "oneTurn"] },
    };
    // One line is held, the other is not.
    expect(points(both)).toBe(5 * 0.2 + 5 * 0.25);
  });
  it("2.7 the moment of a reaction", () => {
    const value = (moment) => points({ ...reaction(gain("target", "edge", 4)), costing: { moment } });
    expect([undefined, "often", "sometimes", "rarely", "never"].map(value)).toEqual([4, 4, 3, 2, 4]);
    expect(points({ ...power(gain("target", "edge", 4)), costing: { moment: "rarely" } })).toBe(4);
  });
  it("2.6 once per fight, and no other use limit", () => {
    const limit = (times, per) =>
      points(card("reaction", { after: [gain("target", "edge", 5)] }, { system: { useLimit: { times, per } } }));
    expect([limit(1, "fight"), limit(2, "fight"), limit(1, "round"), limit(null, "fight")]).toEqual([3, 5, 5, 5]);
  });
});

describe("how a script is read", () => {
  it("counts only the dearest of ways that exclude each other", () => {
    const marked = has("self", "marked");
    const [small, big] = [gain("target", "edge", 2), gain("target", "guard", 5)];
    expect(points(reaction(when(marked, [small], [big])))).toBe(5);
    expect(points(reaction(when(marked, [big], [small])))).toBe(5);
    expect(lineOf(reaction(when(marked, [small], [big])), "target.edge")).toMatchObject({
      points: 0,
      isCounted: false,
    });
    // Without an "otherwise" there may be none, so the dearest keeps its limitation.
    const two = {
      type: "if",
      branches: [
        { test: marked, blocks: [small] },
        { test: has("self", "dazed"), blocks: [big] },
      ],
      else: [],
    };
    expect(points(reaction(two))).toBe(3.5);
    expect(
      points(reaction(when(marked, [when(has("self", "dazed"), [small], [big])], [gain("target", "rerolls")]))),
    ).toBe(5);
    // Drawbacks keep the factor of their own way.
    // An inner choice is made before the outer one.
    const inner = when(has("self", "dazed"), [gain("target", "edge", 3)], [gain("target", "guard", 3)]);
    expect(points(reaction(when(marked, [inner], [gain("target", "edge", 4)])))).toBe(4);
    expect(points(reaction(when(marked, [big], [small, lose("self", "charge", 2)])))).toBeCloseTo(5 - 1.4, 5);
  });
  it("takes what follows a stop as the other way", () => {
    const stop = { type: "stop" };
    const give = gain("target", "edge", 4);
    expect(points(reaction(when(has("self", "marked"), [stop]), give))).toBe(2.8);
    expect(points(reaction(when(has("self", "marked"), [], [stop]), give))).toBe(2.8);
    expect(points(reaction(stop, give))).toBe(0);
    expect(points(reaction(when(has("self", "marked"), [stop], [stop]), give))).toBe(0);
    expect(points(card("strike", { before: [stop], after: [give] }, { system: { roll: "1d", targets: 1 } }))).toBe(5.6);
  });
  it("tests: not, all, any", () => {
    const [marked, isGoal] = [has("target", "marked"), { type: "isType", who: "target", actorType: "goal" }];
    const under = (test) => points(reaction(when(test, [gain("target", "edge", 4)])));
    expect(under({ type: "not", test: marked })).toBe(2.8);
    expect(under({ type: "all", tests: [marked, isGoal] })).toBe(1.82);
    expect(under({ type: "any", tests: [marked, isGoal] })).toBe(2.8);
    // The mildest one counts, and two together are less mild than either.
    const both = { type: "all", tests: [marked, has("target", "dazed")] };
    expect(under({ type: "any", tests: [both, isGoal] })).toBe(2.6);
    expect(under(always)).toBe(4);
    expect(under(never)).toBe(0);
  });
  it("counts what is repeated, but a condition only once", () => {
    expect(points(reaction(repeat(3, gain("target", "edge"))))).toBe(3);
    expect(points(reaction(repeat(3, condition("target", "add", "burning"))))).toBe(2);
    expect(points(reaction(repeat(0, gain("target", "edge"))))).toBe(0);
    expect(points(reaction(repeat(0, condition("target", "add", "burning"))))).toBe(0);
    expect(lineOf(reaction(repeat(stat("self", "charge"), gain("target", "edge"))), "target.edge").isTypical).toBe(
      true,
    );
    expect(
      points(reaction(condition("target", "add", "doomed", n(3)), condition("target", "add", "doomed", n(1)))),
    ).toBe(6);
    const twice = (what, amount) =>
      points(strike({}, { before: [changeRoll(what, amount), changeRoll(what, amount)] }));
    expect([twice("dice", 2), twice("abilityFactor", 3), twice("ignoredResistance", 5)]).toEqual([4, 4, 1]);
    expect(points(strike({ targets: 1 }, { before: [changeRoll("dice", 1), changeRoll("dice", -4)] }))).toBe(0);
    expect(points(reaction(repeat(stat("self", "charge"), gain("target", "edge"))))).toBe(2);
  });
  it("counts dice at their average and tests on them at their chance", () => {
    expect(points(reaction(rollDice(2, 6), gain("target", "edge", total)))).toBe(7);
    const unknown = t.math({ type: "divide", left: n(4), right: n(0) }, "add", n(1));
    expect(points(reaction(gain("target", "edge", unknown)))).toBe(0);
    const either = { type: "any", tests: [compare(total, "equal", n(1)), compare(total, "equal", n(6))] };
    expect(points(reaction(rollDice(1, 6), when(either, [gain("target", "edge", 3)])))).toBe(1);
    expect(points(reaction(rollDice(1, 6), when({ type: "not", test: either }, [gain("target", "edge", 3)])))).toBe(2);
    const atLeast = (amount) => when(compare(total, "atLeast", n(amount)), [gain("target", "edge", 6)]);
    expect(points(reaction(rollDice(1, 6), atLeast(5)))).toBe(2);
    expect(points(reaction(rollDice(2, 6), atLeast(12)))).toBeCloseTo(6 / 36, 2);
    // Too many totals to go through: it is a number like any other.
    expect(points(reaction(rollDice(90, 90), atLeast(5)))).toBe(4.5);
  });
  it("finds who is helped", () => {
    expect(points(reaction(forEachUnit("everyone", gain("unit", "threat"))))).toBe(3);
    expect(points(reaction(forEachUnit("everyone", gain("unit", "edge"))))).toBe(7);
    // Each target pays, or the user pays for each.
    const targets = (type, ...blocks) => lineOf(card(type, { after: [forEach(...blocks)] }), "self.charge").points;
    expect([targets("reaction", lose("self", "charge")), targets("boost", lose("self", "charge"))]).toEqual([-3, -1]);
    const friends = [need({ type: "isOnSide", who: "target" }), need(compare(count, "atMost", n(2)))];
    expect(
      lineOf(card("reaction", { requirements: friends, after: [forEach(lose("target", "charge"))] }), "target.charge")
        .points,
    ).toBe(-2);
    expect(points(reaction(condition("target", "remove", "burning"), condition("target", "remove", "shielded")))).toBe(
      3,
    );
    expect(points(reaction(forEachUnit("allies", gain("unit", "edge"))))).toBe(2);
    expect(lineOf(reaction(forEachUnit("allies", gain("unit", "threat"))), "unit.threat").kind).toBe("drawback");
    expect(lineOf(reaction(forEachUnit("enemies", gain("unit", "strike"))), "unit.strike").kind).toBe("drawback");
    const friendly = [need({ type: "isOnSide", who: "target" })];
    const harmed = card("power", { requirements: friendly, after: [gain("target", "wounds")] });
    expect(lineOf(harmed, "target.wounds")).toMatchObject({ kind: "drawback", points: -2 });
    expect(lineOf(extra(gain("self", "counter")), "self.counter").kind).toBe("gain");
    expect(lineOf(extra(lose("target", "counter")), "target.counter")).toMatchObject({ kind: "drawback", points: -1 });
  });
  it("marks amounts that are only known in play", () => {
    expect(lineOf(extra(gain("self", "strike", stat("self", "charge"))), "self.strike")).toMatchObject({
      amount: 2,
      isTypical: true,
    });
    expect(lineOf(extra(gain("self", "strike", 2)), "self.strike").isTypical).toBe(false);
    // Even when they come to nothing, as only the GM can tell.
    expect(lineOf(extra(pool("self", "set", 2, "threat")), "self.threat")).toMatchObject({
      amount: 0,
      isTypical: true,
    });
  });
});

describe("what the GM adds and corrects", () => {
  const strikeDice = extra(gain("target", "strike", 2));
  it("corrects a line: its side, its amount, how often", () => {
    const by = (correction) => ({ ...strikeDice, costing: { corrected: [{ line: "target.strike", ...correction }] } });
    expect(points(strikeDice)).toBe(1.96);
    expect(points(by({ amount: 3 }))).toBe(2.94);
    expect(points(by({ amount: -3 }))).toBe(4.2);
    expect(points(by({ often: "seldom" }))).toBe(0.98);
    expect(lineOf(by({ as: "drawback" }), "target.strike")).toMatchObject({ kind: "drawback", points: -1.2 });
    expect(points(by({ amount: null, as: null, often: null }))).toBe(1.96);
    expect(lineOf(by({ amount: 3 }), "target.strike").canCorrect).toBe(true);
  });
  it("corrects how often a requirement is met", () => {
    const value = card("reaction", { requirements: [need(has("self", "marked"))], after: [gain("target", "edge", 5)] });
    const by = (often) => points({ ...value, costing: { corrected: [{ line: "needs.self.marked", often }] } });
    expect([undefined, "ownCondition", "always", "seldom", "x"].map(by)).toEqual([3.5, 2, 5, 2.5, 3.5]);
  });
  it("says when a correction fits nothing any more, and moving a block changes nothing", () => {
    const corrected = [{ line: "target.strike", amount: 5 }];
    expect(adviceOf({ ...extra(gain("target", "edge")), costing: { corrected } })).toContain("unused");
    const moved = {
      ...extra(gain("target", "edge"), when(always, [gain("target", "strike", 2)])),
      costing: { corrected },
    };
    expect(lineOf(moved, "target.strike").amount).toBe(5);
    expect(adviceOf(moved)).not.toContain("unused");
  });
  it("adds what the script does not say", () => {
    const add = (type, ...added) => points({ ...card(type), costing: { added } });
    expect(add("power", { effect: "lostTurn" })).toBe(6);
    expect(add("extra", { effect: "threat", amount: 2 })).toBe(2.8);
    expect(add("power", { effect: "wounds", amount: -1, who: "self" })).toBe(2.6);
    expect(add("power", { effect: "shielded" })).toBe(4);
    expect(add("power", { effect: "cleanse", amount: 2 })).toBe(3);
    expect(add("power", { effect: "hexed", everyTarget: true })).toBe(6);
    expect(add("extra", { effect: "other", amount: 4 })).toBe(4);
    expect(add("extra", { effect: "other", amount: 4 }, { effect: "other", amount: 3, as: "drawback" })).toBe(1);
    expect(add("power", { effect: "edge", amount: 4, often: "seldom" })).toBe(2);
    expect(
      add("power", { effect: "edge", amount: 4 }, { effect: "charge", amount: -2, who: "self", as: "drawback" }),
    ).toBe(2);
    expect(add("power", { effect: "toString" }, null, 3, {})).toBe(0);
  });
  it("2.5 enhancements add up, and multiply only the gains", () => {
    const value = (type, ...ticked) =>
      points({ ...card(type, { after: [gain("target", "edge", 4), lose("self", "charge")] }), costing: { ticked } });
    expect(value("power")).toBe(3);
    expect(value("power", "noHostileReactions", "longReach")).toBeCloseTo(4 * 1.45 - 1, 5);
    // Not for this type of card.
    expect(value("power", "anyWeakness", "oneDamageType", "roll", "x")).toBe(3);
    expect(value("power", "object", "object")).toBe(1);
  });
});

describe("what a line tells its reader", () => {
  it("has everything a view needs, and says it in words", () => {
    const value = {
      ...card("extra", { after: [gain("target", "strike", 2), lose("self", "charge")] }),
      costing: {
        added: [
          { effect: "edge", note: "in the note" },
          { effect: "cleanse", amount: 2 },
          { effect: "lostTurn", note: 5 },
        ],
        corrected: [{ line: "target.strike", often: "seldom" }],
        ticked: ["noHostileReactions", "later"],
      },
    };
    const recommendation = recommendCost(value);
    const byId = Object.fromEntries(recommendation.lines.map((line) => [line.id, line]));
    const line = { kind: "gain", amount: 2, often: "seldom", isTypical: false, isCounted: true, canCorrect: true };
    expect(byId["target.strike"]).toMatchObject(line);
    expect(byId["self.charge"]).toMatchObject({ kind: "drawback", canCorrect: true, often: null });
    expect(byId["added.0"]).toMatchObject({ canCorrect: false, isCounted: true });
    // 0.98 for the strike dice, 1.4 for the edge die, 4.2 for the list, 8.4 for the turn.
    expect(byId.noHostileReactions).toMatchObject({
      kind: "factor",
      factor: 1.25,
      total: 18.73,
      points: null,
      isCounted: true,
      canCorrect: false,
    });
    expect(byId.later).toMatchObject({ factor: 0.75, total: 14.04 });
    expect(recommendation.points).toBe(13.04);
    const { lines } = describeCost(recommendation, formatIn("en"));
    expect(lines.filter(({ id }) => id.startsWith("added")).map(({ text }) => text)).toEqual([
      "the target's edge dice: gain 1 (in the note)",
      "conditions removed: 2",
      "the target's turns: 1 lost",
    ]);
    const typical = extra(gain("self", "strike", stat("self", "charge")));
    const corrected = (amount) =>
      lineOf({ ...typical, costing: { corrected: [{ line: "self.strike", amount }] } }, "self.strike");
    expect([corrected(null).isTypical, corrected(4).isTypical]).toEqual([true, false]);
    expect(lineOf(power(gain("self", "charge")), "turn")).toMatchObject({
      kind: "turn",
      isCounted: true,
      canCorrect: false,
    });
    const texts = describeCost(
      recommendCost(
        reaction(condition("target", "remove", "burning"), condition("target", "add", "shielded", n(4)), changeOne),
      ),
      formatIn("en"),
    );
    expect(texts.lines.map(({ text }) => text)).toEqual([
      "the target's conditions: remove Burning",
      "the target's conditions: add Shielded (strength: 4)",
      "for each one of the enemies, the unit in question's threat dice: gain 1",
    ]);
  });
  it("takes parts of one in proportion, and never more conditions than there are", () => {
    const by = (value, line, amount) => points({ ...value, costing: { corrected: [{ line, amount }] } });
    expect([0.5, 2.5, 10.5].map((amount) => by(reaction(gain("target", "threat")), "target.threat", amount))).toEqual([
      0.5, 2.75, 17.25,
    ]);
    const cleanse = reaction(condition("target", "remove", "burning"), condition("target", "remove", "shielded"));
    expect([1, 2, 9].map((amount) => by(cleanse, "target.cleanse", amount))).toEqual([1.5, 3, 3]);
    expect(by(reaction(condition("target", "remove", "burning")), "target.cleanse", 2)).toBe(1.5);
  });
});
const changeOne = forEachUnit("enemies", gain("unit", "threat"));

describe("4 the category of the adversity", () => {
  const costs = [1, 2, 3, 4, 6, 8];
  const priced = (type, points_, useLimit) => ({
    ...card(type, {}, { system: { useLimit } }),
    costing: { added: [{ effect: "other", amount: points_ }] },
  });
  const table = (type, category, useLimit, turns) =>
    costs.map((of) => recommendCost(priced(type, of, useLimit), { category, turns }).cost);
  it("takes off its discount last", () => {
    expect(table("power", "common")).toEqual([1, 2, 3, 4, 6, 8]);
    expect(table("power", "subBoss")).toEqual([0, 1, 2, 3, 5, 7]);
    expect(table("power", "boss")).toEqual([0, 0, 1, 2, 4, 6]);
    expect(table("power", "majorBoss")).toEqual([0, 0, 0, 1, 3, 5]);
    expect(table("power", undefined)).toEqual(costs);
  });
  it("stops at 1 on a free card without a use limit", () => {
    expect(table("extra", "majorBoss")).toEqual([1, 1, 1, 1, 3, 5]);
    expect(table("extra", "majorBoss", { times: 1, per: "round" })).toEqual([0, 0, 0, 1, 3, 5]);
    expect(recommendCost(priced("extra", 0), { category: "boss" })).toMatchObject({ cost: 0, discount: 0 });
  });
  it("counts as a lower one with several turns a round", () => {
    expect(table("power", "majorBoss", undefined, 2)).toEqual(table("power", "boss"));
    expect(table("power", "majorBoss", undefined, 3)).toEqual(table("power", "subBoss"));
    expect(table("power", "subBoss", undefined, 3)).toEqual(costs);
    expect(recommendCost(priced("power", 4), { category: "boss", turns: 2 }).category).toBe("subBoss");
  });
});

describe("advice", () => {
  it("says what the document lists, and changes nothing", () => {
    expect(adviceOf(power(gain("target", "edge", 4), lose("self", "charge", 3)))).toEqual(["drawbacks"]);
    expect(adviceOf(power(gain("target", "edge", 4), lose("self", "charge", 2)))).toEqual([]);
    const free = (system) => adviceOf(card("extra", { after: [gain("target", "edge")] }, { system }));
    expect(free({ cost: 0 })).toEqual(["endless"]);
    expect(free({ cost: 0, useLimit: { times: 1, per: "round" } })).toEqual([]);
    expect(free({ cost: 1 })).toEqual([]);
    expect(adviceOf(card("extra", {}, { system: { cost: 0 } }))).toEqual([]);
    expect(adviceOf(card("reaction", { after: [gain("self", "charge", 3)] }, { system: { cost: 2 } }))).toEqual([
      "loop",
    ]);
    // By its printed cost, or by the recommended one when none is given.
    const charging = [gain("self", "charge", 3), gain("target", "edge")];
    expect(adviceOf(card("extra", { after: charging }))).toEqual(["loop"]);
    expect(adviceOf(card("extra", { after: charging }, { system: { cost: 0, useLimit: { times: 1 } } }))).toEqual([]);
    expect(recommendCost(power({ type: "note", text: "Hi" })).advice).toEqual([
      { id: "notRead", data: { type: "note", text: "Hi" } },
    ]);
  });
});

/* -------------------------------------------- */

/** A repeatable random number below `n`. */
const random = (seed) => (below) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) % below;
};

/** Random valid scripts, made from the registry, so that what is added there is in them too. */
function scriptsFor(rnd) {
  const of = (list) => list[rnd(list.length)];
  const NESTED = ["value", "test", "tests", "blocks", "branches"];
  const node = (entries, place, depth) => {
    const all = Object.values(entries).filter((entry) => isOffered(entry, place));
    const plain = all.filter(({ fields }) => !fields.some(({ kind, optional }) => NESTED.includes(kind) && !optional));
    const entry = of(depth > 0 || !plain.length ? all : plain);
    const inside = entries === BLOCKS ? { ...place, inside: [...place.inside, entry.id] } : place;
    const fields = entry.fields.filter(({ optional }) => !optional || rnd(2));
    return { type: entry.id, ...Object.fromEntries(fields.map((each) => [each.name, value(each, inside, depth - 1)])) };
  };
  const value = ({ kind, options, fields, needed }, place, depth) => {
    const several = (entries) => Array.from({ length: depth > 0 ? rnd(4) : 0 }, () => node(entries, place, depth));
    switch (kind) {
      case "choice":
        return of(options.filter((option) => isOffered(option, place))).id;
      case "number":
        return of([0, 1, 2, 3, 6, -1, -4, 99, 999, -999]);
      case "text":
        return needed ? "a" : of(["", "a"]);
      case "value":
        return depth > 0 ? node(VALUES, place, depth) : n(rnd(7) - 1);
      case "test":
        return depth > -2 ? node(TESTS, place, depth) : always;
      case "tests":
        return [depth > -2 ? node(TESTS, place, depth) : always, always];
      case "blocks":
        return several(BLOCKS);
      case "branches":
        return Array.from({ length: 1 + rnd(3) }, () =>
          Object.fromEntries(fields.map((each) => [each.name, value(each, place, depth)])),
        );
    }
  };
  return (actionType) => {
    const slots = Object.values(SLOTS).filter((slot) => isOffered(slot, { actionType }));
    const blocks = ({ id }) =>
      Array.from({ length: rnd(5) }, () => node(BLOCKS, { slot: id, actionType, inside: [] }, 4));
    return { version: 1, ...Object.fromEntries(slots.map((slot) => [slot.id, blocks(slot)])) };
  };
}

describe("whatever it is given", () => {
  const rnd = random(28);
  const of = (list) => list[rnd(list.length)];
  const make = scriptsFor(rnd);
  const JUNK = [
    undefined,
    null,
    NaN,
    Infinity,
    -1,
    1e300,
    "",
    "x",
    "9".repeat(400) + "d",
    [],
    {},
    [null, 3],
    true,
    { times: "x" },
    // Neither can be made text or a number.
    { toString: 1, valueOf: 1 },
    Object.create(null),
    Symbol("x"),
    10n,
  ];
  const asText = (value) => JSON.stringify(value, (_key, inner) => (typeof inner === "bigint" ? `${inner}` : inner));
  const texts = ["en", "pt"].map(formatIn);

  const check = (value, owner) => {
    const before = asText(value);
    const result = recommendCost(value, owner);
    expect(asText(value)).toBe(before);
    for (const cost of [result.cost, result.recommended]) {
      expect(Number.isInteger(cost) && cost >= 0 && cost <= LIMITS.result, `${cost} ${before}`).toBe(true);
    }
    expect(result.cost).toBeLessThanOrEqual(result.recommended);
    expect(Number.isFinite(result.points)).toBe(true);
    for (const line of result.lines) {
      expect(Number.isFinite(line.points ?? line.total), `${line.id} ${before}`).toBe(true);
      expect(
        line.points === null || (line.kind === "gain" ? line.points >= 0 : line.points <= 0),
        `${line.id} ${before}`,
      ).toBe(true);
    }
    expect(new Set(result.lines.map(({ id }) => id)).size).toBe(result.lines.length);
    for (const format of texts) describeCost(result, format);
    return result;
  };
  const costing = (lines) => ({
    ticked: Object.keys({ ...PRICES.ENHANCEMENTS, ...PRICES.LIMITATIONS }).filter(() => !rnd(6)),
    ...{ moment: of(Object.keys(PRICES.MOMENTS)), targets: of([null, 1, 3, 99]) },
    added: Array.from({ length: rnd(3) }, () => ({
      effect: of([
        ...Object.keys({ ...PRICES.POOLS, ...PRICES.BY_HAND, ...PRICES.CONDITION_PRICES }),
        "cleanse",
        "dice",
        "modifier",
        "boost",
      ]),
      ...{ amount: rnd(9) - 3, who: of(["self", "target"]), as: of(["gain", "drawback"]), everyTarget: !rnd(2) },
      ...{ often: of([null, ...PRICES.FREQUENCIES]), note: of([undefined, "why"]) },
    })),
    corrected: lines
      .filter(({ canCorrect }) => canCorrect && !rnd(3))
      .map(({ id }) => ({
        line: id,
        amount: of([null, 0, 2.5, -3, 1000]),
        as: of([null, "gain", "drawback"]),
        often: of([null, ...PRICES.FREQUENCIES]),
      })),
  });

  it("answers a valid script with a whole number of 0 or more, and has a text for every line", () => {
    const met = new Set();
    let valid = 0;
    for (let i = 0; i < 1500; i++) {
      const type = ACTION_TYPES[i % ACTION_TYPES.length];
      const value = card(
        type,
        {},
        {
          script: make(type),
          system: {
            roll: of(["1d", "3d+2", "6d"]),
            sdl: rnd(7),
            targets: of([1, 2, 99, undefined]),
            range: of(["short", "long"]),
            actionTypes: ["strike", "maneuver"].slice(rnd(3)),
            cost: rnd(3),
          },
        },
      );
      const owner = { category: of(Object.keys(PRICES.CATEGORIES)), turns: rnd(4) };
      const { lines, advice } = check(value, owner);
      check({ ...value, costing: costing(lines) }, owner);
      if (advice.some(({ id }) => id === "badScript")) continue;
      valid += 1;
      JSON.stringify(value.script, (key, inner) => (key === "type" && met.add(inner), inner));
    }
    expect(valid).toBeGreaterThan(1000);
    const all = [BLOCKS, VALUES, TESTS].flatMap(Object.keys);
    expect(all.filter((id) => !met.has(id))).toEqual([]);
  });
  it("answers damaged cards too, and leaves out a script that would not run", () => {
    for (let i = 0; i < 1000; i++) {
      const type = of(ACTION_TYPES);
      const value = card(type, {}, { script: make(type), system: { roll: "2d", sdl: 3 }, costing: costing([]) });
      // Puts junk somewhere.
      let at = value;
      for (;;) {
        const key = of(Object.keys(at));
        if (!key) break;
        if (typeof at[key] !== "object" || at[key] === null || !Object.keys(at[key]).length || !rnd(4)) {
          at[key] = of(JUNK);
          break;
        }
        at = at[key];
      }
      check(value, of([undefined, { category: "x", turns: NaN }]));
    }
    for (const junk of JUNK) {
      check(junk, junk);
      const costing = {
        added: [
          junk,
          { effect: junk },
          { effect: "threat", amount: junk, who: junk, as: junk, often: junk, note: junk },
        ],
        corrected: [junk, { line: junk }, { line: "target.edge", amount: junk, as: junk, often: junk }],
        ticked: [junk],
      };
      check({ ...reaction(gain("target", "edge")), costing }, { category: junk, turns: junk });
      check({ ...strike({ roll: junk, gain: { r1: junk }, useLimit: { times: junk, per: junk } }), costing }, junk);
    }
    for (const junk of JUNK)
      check(
        {
          type: "strike",
          system: { roll: junk, sdl: junk, targets: junk, useLimit: junk, cost: junk, gain: junk, actionTypes: junk },
          script: junk,
          costing: { added: junk, corrected: junk, ticked: junk, moment: junk, targets: junk },
        },
        { category: junk, turns: junk },
      );
    const broken = { ...power(gain("target", "edge")), script: { version: 1, after: [{ type: "x" }] } };
    expect(recommendCost(broken)).toMatchObject({ cost: 0, advice: [{ id: "badScript" }] });
    expect(adviceOf(strike({ roll: "many" }))).toEqual(["badRoll"]);
  });
  it("answers the same whatever the order of blocks that do not depend on each other", () => {
    const POOLS = ["strike", "charge", "focus", "threat", "wounds", "counter"];
    const CASES = [
      (blocks) => blocks,
      (blocks) => blocks,
      (blocks) => [when(has("self", "marked"), blocks)],
      (blocks) => [when(compare(stat("target", "threat"), "atLeast", n(3)), blocks, [gain("self", "threat", 2)])],
      (blocks, type) => [when(type === "strike" ? hit : has("target", "marked"), blocks)],
      (blocks) => [forEach(...blocks)],
      (blocks) => [repeat(2, ...blocks)],
    ];
    const change = () => {
      const who = of(["self", "self", "target"]);
      if (!rnd(4)) return condition(who, of(["add", "remove"]), of(CONDITIONS).id);
      return pool(who, of(["add", "remove"]), 1 + rnd(4), of(POOLS));
    };
    let compared = 0;
    for (let i = 0; i < 3000; i++) {
      const type = of(ACTION_TYPES.filter((id) => id !== "boost"));
      const blocks = Array.from({ length: 3 + rnd(5) }, () => of(CASES)([change()], type)).flat();
      const orders = [blocks, blocks.toReversed(), [...blocks.slice(2), ...blocks.slice(0, 2)]];
      const results = orders.map((after) =>
        recommendCost(card(type, { after }, { system: { roll: "4d", targets: 2 } })),
      );
      for (const { points, cost, advice } of results) {
        expect([points, cost], JSON.stringify(blocks)).toEqual([results[0].points, results[0].cost]);
        expect(advice.map(({ id }) => id)).not.toContain("badScript");
      }
      compared += results[0].points > 0;
    }
    expect(compared).toBeGreaterThan(1000);
  });
  it("takes no longer for a script that branches as often as it can", () => {
    const stop = { type: "stop" };
    const two = {
      type: "if",
      branches: [has("self", "marked"), has("self", "dazed")].map((test, i) => ({ test, blocks: i ? [stop] : [] })),
      else: [],
    };
    const start = performance.now();
    for (const block of [
      two,
      when(has("self", "marked"), [stop]),
      when(never, [], [repeat(2, gain("self", "strike"))]),
    ]) {
      check(power(...Array(30).fill(block), gain("self", "strike")), {});
    }
    check(reaction(...Array(60).fill(rollDice(33, 6))), {});
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe("the texts", () => {
  const groups = Object.values(languages).map((language) => language.ANIMAPRIME.Cost);
  it("exist for all that can be ticked, added or chosen", () => {
    for (const { Factor, Effect, Category, Moment } of groups) {
      expect(Object.keys(Factor)).toEqual(
        expect.arrayContaining(Object.keys({ ...PRICES.ENHANCEMENTS, ...PRICES.LIMITATIONS })),
      );
      expect(Object.keys(Effect).sort()).toEqual(
        [...Object.keys(PRICES.BY_HAND), "cleanse", "dice", "modifier", "boost"].sort(),
      );
      expect(Object.keys(Category)).toEqual(Object.keys(PRICES.CATEGORIES));
      expect(Object.keys(Moment)).toEqual(Object.keys(PRICES.MOMENTS));
    }
  });
  it("write numbers as the language does", () => {
    const held = card(
      "extra",
      { after: [when(has("self", "marked"), [gain("target", "edge", 2)])] },
      { costing: { ticked: ["defeatsUser", "oneTurn"], corrected: [{ line: "target.edge", amount: 2.5 }] } },
    );
    const say = (language) => {
      const { lines, advice } = describeCost(recommendCost(held), formatIn(language));
      return [lines[0].text, advice.find((text) => text.includes("×"))].join(" ");
    };
    expect(say("en")).toMatch(/2\.5.*× 0\.2\./);
    expect(say("pt")).toMatch(/2,5.*× 0,2\./);
    expect(["en", "pt"].map((language) => numberText(-1234.5, formatIn(language)))).toEqual(["-1234.5", "-1234,5"]);
  });
  it("judge no card", () => {
    const judging = /\b(wrong|unbalanced|bad|illegal|must|errad[ao]|desequilibrad[ao]|proibid[ao]|deve)\b/i;
    for (const group of groups) expect(JSON.stringify(group)).not.toMatch(judging);
  });
  it("say what a line is, in both languages", () => {
    const text = (language) => {
      const { lines, advice, category } = describeCost(
        recommendCost(EXAMPLES["Unleash, once per fight"][1], { category: "boss" }),
        formatIn(language),
      );
      return [...lines.map((line) => [line.text, ...line.factors].join(" | ")), ...advice, category];
    };
    expect(text("en")).toEqual([
      "the card's own roll and numbers (3d+1) | against or for every target",
      "add bonus dice: 3 | against or for every target",
      "needs a condition that only the user's cards give: Immobilized",
      "once per fight",
      "Boss",
    ]);
    expect(text("pt")[2]).toBe("precisa de uma condição que só as cartas do usuário dão: Imobilizado");
  });
});
