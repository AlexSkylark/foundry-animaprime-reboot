import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { readStrike } from "../../src/data/roll-record.mjs";
import { checkUse, mustOpen, prepareAction } from "../../src/net/action-logic.mjs";
import { commitCard, openCard, prepareChosen, prepareReroll } from "../../src/net/waiting-logic.mjs";
import { openLedger } from "../../src/net/ledger.mjs";
import { scriptsOf } from "../../src/net/scripted-action.mjs";
import { BLOCKS, TESTS, VALUES } from "../../src/scripting/registry.mjs";
import * as t from "../scripting/helpers.mjs";
import { achievementCard, goal, maneuverCard, otherCard, strikeCard, unit } from "./action-helpers.mjs";

// What scripts do inside an action: what goes into them, when, and what becomes of their answer. What each block does by
// itself is in tests/scripting; that it is written is in use-action.test.mjs.

const { changeRoll, condition, forEach, forEachUnit, n, need, never, pool, rollDice, script, stat, when } = t;
const note = (text) => ({ type: "note", text });
const stop = { type: "stop" };

const FIVES = (count) => Array(count).fill(5);

/** The scripts of an action. `parts` are a type and its slots. */
function scriptsFor(parts, { fighters = [], round = 1, roll = FIVES } = {}) {
  const all = parts.map(({ type, slots, ...more }) => ({
    ...{ name: `The ${type}`, actionType: type, script: script(slots) },
    ...more,
  }));
  return scriptsOf({ parts: all, roll, fighters, round });
}

/** A being after the changes of a result, as the next request finds it. */
function changed(being, { changes }) {
  const change = changes.find(({ id }) => id === being.id);
  if (!change) return being;
  const conditions = { ...being.conditions };
  for (const id of change.ended) delete conditions[id];
  for (const { id, strength = true } of change.given ?? []) conditions[id] = strength;
  return { ...being, pools: { ...being.pools, ...change.pools }, conditions };
}

/** Uses a card from the click to the end of its first roll, as the GM's client does. */
function play(card, slots, { owner = unit("hero"), targets = [], choices = {}, faces, before = [], ...more } = {}) {
  const scripts = scriptsFor([...before, { type: card.type, slots, raisesFallen: card.raisesFallen }], more);
  const action = { card, owner, targets, scripts };
  const refused = checkUse(action);
  if (refused) return refused;
  const chosen = { targets: targets.map(() => ({})), ...choices };
  let prepared;
  let opened = null;
  if (mustOpen(action)) {
    opened = openCard(action);
    if (opened.refused) return opened;
    const after = (being) => changed(being, opened);
    const { system } = opened;
    const waiting = { type: card.type, system, owner: after(owner), targets: targets.map(after), scripts };
    prepared = prepareChosen(waiting, { card, choices: chosen });
  } else prepared = prepareAction({ ...action, choices: chosen });
  if (prepared.refused) return prepared;
  const result = prepared.roll.finish(prepared.roll.dice.map((count, i) => faces?.[i] ?? FIVES(count)));
  return { opened, ...result, system: { ...opened?.system, ...result.system }, scripts };
}

const changeOf = ({ changes }, id) => changes.find((change) => change.id === id);
const poolsOf = (result, id) => changeOf(result, id)?.pools ?? {};

describe("every block, value and test", () => {
  const foe = (threatDice) =>
    unit("foe", { type: "adversity", defense: 5, pools: { threatDice }, conditions: { marked: true } });
  const fighters = [unit("hero"), foe(0), unit("ally", { type: "ally" })];
  const gain = (value) => ({ before: [pool("self", "add", value, "guard")] });
  const later = (value) => ({ after: [pool("self", "add", value, "guard")] });
  const asks = (test) => ({ after: [when(test, [pool("self", "add", 7, "guard")])] });
  const not = (test) => ({ type: "not", test });
  /** By id: what is on a strike of the hero at the foe, and how many guard dice the hero gains from it. */
  const cases = {
    if: [{ after: [when(never, [], [pool("self", "add", 2, "guard")])] }, 2],
    forEachTarget: [{ after: [forEach(pool("self", "add", 2, "guard"))] }, 2],
    forEachUnit: [{ after: [forEachUnit("everyone", pool("self", "add", 1, "guard"))] }, 3],
    repeat: [{ after: [t.repeat(3, pool("self", "add", 1, "guard"))] }, 3],
    stop: [{ after: [pool("self", "add", 1, "guard"), stop, pool("self", "add", 1, "guard")] }, 1],
    require: [{ requirements: [need(t.always)], ...later(n(1)) }, 1],
    changePool: [{ after: [pool("self", "set", 4, "guard")] }, 4],
    transferPool: [{ after: [pool("target", "set", 1, "guard"), t.transfer("target", "self", 2, "guard")] }, 1],
    // The two of the card and two more: four fives.
    addDice: [{ before: [changeRoll("dice", 2)], ...later({ type: "roll", result: "successes" }) }, 4],
    rollDice: [{ after: [rollDice(2, 6), pool("self", "add", t.total, "guard")] }, 10],
    changeCondition: [
      {
        after: [
          condition("self", "add", "shielded"),
          when(t.has("self", "shielded"), [pool("self", "add", 6, "guard")]),
        ],
      },
      6,
    ],
    disarmBoost: [{ after: [{ type: "disarmBoost", who: "target" }, pool("self", "add", 1, "guard")] }, 1],
    changeTurns: [{ after: [t.changeTurns("target", "lost", 1), pool("self", "add", 1, "guard")] }, 1],
    note: [{ after: [note("Well struck"), pool("self", "add", 1, "guard")] }, 1],

    number: [gain(n(5)), 5],
    stat: [gain(stat("target", "defense")), 5],
    targetCount: [later(t.count), 1],
    unitCount: [later(t.unitCount("allies")), 1],
    round: [later(t.roundNumber), 4],
    conditionStrength: [later({ type: "conditionStrength", who: "self", condition: "hexed" }), 3],
    "roll (value)": [later({ type: "roll", result: "successes" }), 2],
    rollFaces: [later(t.faces(5)), 2],
    dice: [{ before: [rollDice(1, 8), pool("self", "add", t.total, "guard")] }, 5],
    math: [later(t.math(n(2), "multiply", n(3))), 6],
    divide: [later({ type: "divide", left: n(7), right: n(2) }), 3],
    pick: [later(t.pick("larger", n(2), n(9))), 9],

    compare: [asks(t.compare(stat("self", "strike"), "equal", n(5))), 7],
    hasCondition: [asks(t.has("target", "marked")), 7],
    isType: [asks({ type: "isType", who: "target", actorType: "adversity" }), 7],
    isOnSide: [asks(not({ type: "isOnSide", who: "target" })), 7],
    // It gains 2 of the strike.
    threatReads: [asks(t.lookAt("target", "cautious")), 7],
    "roll (test)": [asks(not({ type: "roll", result: "hit" })), 7],
    all: [asks({ type: "all", tests: [t.always, t.has("target", "marked")] }), 7],
    any: [asks({ type: "any", tests: [never, t.has("target", "marked")] }), 7],
    not: [asks(not(never)), 7],
  };
  const idOf = (name) => name.replace(/ .*/, "");

  // What only a card that fires by itself has is in fired-cards.test.mjs, what only one used by hand has in choices.test.mjs.
  it("has a case here", () => {
    const all = [BLOCKS, VALUES, TESTS].flatMap(Object.values);
    const known = all.filter(({ events }) => !events).map(({ id }) => id);
    expect(Object.keys(cases).map(idOf).sort()).toEqual(known.sort());
  });
  it.each(Object.entries(cases))("runs in an action: %s", (name, [slots, guard]) => {
    expect(JSON.stringify(slots)).toContain(`"type":"${idOf(name)}"`);
    const owner = unit("hero", { conditions: { hexed: 3 } });
    const result = play(strikeCard(), slots, { owner, targets: [foe(0)], fighters, round: 4 });
    expect(result.refused).toBeUndefined();
    expect(poolsOf(result, "hero").guardDice ?? poolsOf(result.opened, "hero").guardDice).toBe(guard);
    if (name === "disarmBoost") expect(changeOf(result, "foe")).toMatchObject({ disarmed: true });
    if (name === "changeTurns")
      expect(changeOf(result, "foe")).toMatchObject({ turns: { extra: 0, lost: 1, more: 0 } });
    if (name === "note") expect(result.system.notes).toEqual([{ text: "Well struck", target: null }]);
    if (name === "changeCondition") expect(changeOf(result, "hero").given).toEqual([{ id: "shielded" }]);
  });
});

describe("requirements", () => {
  it("are asked before anything is paid, and refuse in the GM's words", () => {
    const slots = { requirements: [need(t.compare(stat("self", "charge"), "atLeast", n(4)))] };
    const card = otherCard("power", { cost: 2 });
    expect(play(card, slots).refused).toBeUndefined();
    const poor = unit("hero", { pools: { chargeDice: 3 } });
    expect(play(card, slots, { owner: poor })).toEqual({
      refused: { key: "ANIMAPRIME.Script.Result.requirementNotMet" },
      forGM: [],
    });
    const words = { requirements: [{ ...need(never), message: "Not {today}" }] };
    expect(play(card, words).refused).toEqual({ key: "ANIMAPRIME.Refusal.ByScript", data: { text: "Not {today}" } });
  });

  it("refuse a card that will need a target, also a maneuver, which itself asks for none", () => {
    const slots = { after: [pool("target", "add", 1, "strike")] };
    for (const card of [otherCard("power"), maneuverCard()])
      expect(play(card, slots).refused).toEqual({ key: "ANIMAPRIME.Script.Result.noTarget" });
  });

  it("refuse a script with a mistake, wherever it is, and only the GM learns which", () => {
    const slots = { after: [{ type: "explode" }] };
    for (const card of [otherCard("reaction", { cost: 1 }), strikeCard(), maneuverCard()]) {
      const name = `The ${card.type}`;
      const { refused, forGM } = play(card, slots, { targets: [unit("foe", { type: "adversity" })] });
      expect(refused).toEqual({ key: "ANIMAPRIME.Refusal.BrokenScript", data: { name } });
      const slot = card.type === "reaction" ? "effects" : "after";
      const place = { key: `ANIMAPRIME.Script.Slot.${slot}.label` };
      const path = {
        key: "ANIMAPRIME.Action.ScriptPlace",
        data: { place, number: 1, label: { key: "ANIMAPRIME.ScriptEditor.Unknown" } },
      };
      const data = { name, reason: { key: "ANIMAPRIME.Script.Problem.unknownType" }, path };
      expect(forGM).toEqual([{ key: "ANIMAPRIME.Action.ScriptStopped", data }]);
    }
  });

  it("do not let a maneuver with a script be aimed at who takes nothing", () => {
    const slots = { after: [forEach(pool("target", "add", 1, "strike"))] };
    const fallen = unit("foe", { type: "adversity", isFallen: true });
    const done = goal("ritual", { pools: { completed: true } });
    const refusedFor = (target) => play(maneuverCard(), slots, { targets: [target] }).refused.key;
    expect([fallen, done].map(refusedFor)).toEqual(["ANIMAPRIME.Target.fallen", "ANIMAPRIME.Target.completed"]);
  });
});

describe("before the roll", () => {
  const foe = unit("foe", { type: "adversity", defense: 9 });

  it("the charge is paid first, then the script runs, and the dice are chosen from what it left", () => {
    const slots = { before: [pool("self", "add", stat("self", "charge"), "strike")] };
    const owner = unit("hero", { pools: { strikeDice: 0, chargeDice: 4 } });
    const choices = { targets: [{ strikeDice: 3 }] };
    const result = play(strikeCard({ cost: 1 }), slots, { owner, targets: [foe], choices });
    expect(result.opened).toMatchObject({
      system: { state: "choosing", charge: 1, aimed: [{ unit: "Token.foe", name: "foe" }] },
      changes: [{ id: "hero", pools: { strikeDice: 3, chargeDice: 3 }, ended: [] }],
    });
    // Paid once: the roll takes the dice alone.
    expect(result.changes).toContainEqual({ id: "hero", pools: { strikeDice: 0 }, ended: [] });
    expect(result.system.targets[0].pool).toEqual({ ability: 2, strike: 3 });
  });

  it("hexed is read when the charge is paid, whatever the script does about it", () => {
    const slots = { before: [condition("self", "remove", "hexed")] };
    const owner = unit("hero", { conditions: { hexed: true } });
    const { opened } = play(strikeCard({ cost: 1 }), slots, { owner, targets: [foe] });
    expect(opened.system.charge).toBe(2);
    expect(opened.changes).toEqual([{ id: "hero", pools: { chargeDice: 2 }, ended: ["hexed"] }]);
  });

  it("everything for the roll of a strike reaches it, each target its own", () => {
    const second = unit("second", { type: "adversity", defense: 1, resistances: [{ name: "Physical", rating: 3 }] });
    const forSecond = [
      ...[changeRoll("ignoredResistance", 2), changeRoll("extraWounds", 1)],
      ...[changeRoll("modifier", 4), changeRoll("dice", 2)],
    ];
    const isSecond = t.compare(stat("target", "defense"), "equal", n(1));
    const slots = { before: [changeRoll("abilityFactor", 3), forEach(when(isSecond, forSecond))] };
    const { system } = play(strikeCard({ maxTargets: 2 }), slots, {
      targets: [foe, second],
      choices: { targets: [{ modifier: 1 }, { modifier: 1, bonusDice: 1 }] },
    });
    expect(system.targets[0]).toMatchObject({ pool: { ability: 6 }, modifier: 1 });
    expect(system.targets[0]).not.toHaveProperty("extraWounds");
    // The one point of resistance left takes a die.
    expect(system.targets[1]).toMatchObject({ pool: { ability: 6, bonus: 3 }, resisted: 1, modifier: 5 });
    expect(readStrike(system.targets[1])).toMatchObject({ hit: true, wounds: 2 });
    expect(system).toMatchObject({ given: null, aimed: [] });
  });

  it("achievements take dice and modifier, maneuvers dice", () => {
    const slots = { before: [changeRoll("dice", 2)] };
    const more = { before: [...slots.before, changeRoll("modifier", 3)] };
    const targets = [goal("ritual", { difficulty: 20 })];
    expect(play(achievementCard(), more, { targets }).system.target).toMatchObject({
      pool: { ability: 2, bonus: 2 },
      modifier: 3,
    });
    expect(play(maneuverCard(), slots).system.pool).toEqual({ base: 3, bonus: 2 });
  });

  it("a boost's part comes first, and what both give adds up, but of the factors the larger counts (Q31)", () => {
    const rolls = (dice, factor, modifier) => [
      ...[changeRoll("dice", dice), changeRoll("abilityFactor", factor), changeRoll("modifier", modifier)],
    ];
    const boost = {
      ...{ type: "boost", boosted: "strike" },
      slots: {
        before: [pool("self", "set", 2, "guard"), ...rolls(2, 3, 1)],
        after: [pool("self", "add", 1, "guard")],
      },
    };
    const slots = {
      before: rolls(stat("self", "guard"), 2, 2),
      after: [pool("self", "set", t.math(stat("self", "guard"), "multiply", n(10)), "guard")],
    };
    const result = play(strikeCard(), slots, { targets: [foe], before: [boost] });
    expect(result.system.targets[0]).toMatchObject({ pool: { ability: 6, bonus: 4 }, modifier: 3 });
    expect(poolsOf(result, "hero").guardDice).toBe(30);
  });

  it("a boost that is only armed runs nothing but its requirements", () => {
    const slots = { requirements: [need(t.always)], before: [pool("self", "add", 1, "guard")], after: [note("No")] };
    const { system, changes } = play(otherCard("boost", { cost: 1 }), slots);
    expect(changes).toEqual([{ id: "hero", pools: { chargeDice: 3 }, ended: [] }]);
    expect(system).not.toHaveProperty("scripted");
    expect(system).not.toHaveProperty("notes");
    expect(play(otherCard("boost"), { requirements: [need(never)] }).refused).toBeTruthy();
  });

  it("a script that stops refuses it all", () => {
    const slots = { before: [pool("self", "add", 1, "strike"), t.repeat(101, note("a"))] };
    const { refused, forGM } = play(strikeCard({ cost: 1 }), slots, { targets: [foe] });
    expect(refused.key).toBe("ANIMAPRIME.Refusal.BrokenScript");
    expect(forGM[0].data.reason).toEqual({ key: "ANIMAPRIME.Script.Result.tooManyRepeats" });
  });

  it("cannot be left out by a request that does not open the card", () => {
    const scripts = scriptsFor([{ type: "strike", slots: { before: [pool("self", "set", 0, "strike")] } }]);
    const action = { card: strikeCard(), owner: unit("hero"), targets: [foe], scripts };
    expect(prepareAction({ ...action, choices: { targets: [{}] } }).refused.key).toBe("ANIMAPRIME.Refusal.CardChanged");
  });
});

describe("between before and the choice", () => {
  const slots = {
    before: [forEach(changeRoll("dice", stat("target", "threat")), note("Aim"))],
    after: [forEach(note("Hit"))],
  };
  const [one, two, three] = [1, 2, 3].map((threatDice) =>
    unit(`foe${threatDice}`, { type: "adversity", defense: 90, pools: { threatDice } }),
  );
  const card = strikeCard({ maxTargets: 3 });
  const scripts = scriptsFor([{ type: "strike", slots }]);
  const { system } = openCard({ card, owner: unit("hero"), targets: [one, two, three], scripts });
  const choose = (targets, owner = unit("hero")) =>
    prepareChosen(
      { type: "strike", system, owner, targets, scripts },
      { card, choices: { targets: [{ strikeDice: 1 }, { strikeDice: 2 }, {}] } },
    );
  const fives = ({ roll }) => roll.finish(roll.dice.map(FIVES));

  it("who is gone is left out, and each of the others keeps its own", () => {
    const result = fives(choose([null, two, three]));
    expect(result.system.targets.map(({ name, pool: dice }) => [name, dice])).toEqual([
      ["foe2", { ability: 2, strike: 2, threat: 2, bonus: 2 }],
      ["foe3", { ability: 2, threat: 3, bonus: 3 }],
    ]);
    expect(result.system.notes.map(({ text, target }) => [text, target])).toEqual([
      ...[
        ["Aim", null],
        ["Aim", 0],
        ["Aim", 1],
      ],
      ...[
        ["Hit", 0],
        ["Hit", 1],
      ],
    ]);
    expect(result.notices).toEqual([{ key: "ANIMAPRIME.Action.UnitGone", data: { name: "foe1" } }]);
  });

  it("without anybody left there is no roll, and the card ends", () => {
    const { roll } = choose([null, null, null]);
    expect(roll).toMatchObject({ dice: [], cut: 0 });
    expect(roll.finish([])).toMatchObject({ system: { state: "cancelled" }, changes: [], notices: { length: 3 } });
  });

  it("who fell meanwhile stays on the card and takes nothing", () => {
    const result = fives(choose([{ ...one, isFallen: true }, two, three]));
    expect(result.system.targets[0].skipped).toBe("fallen");
    expect(poolsOf(result, "foe1")).toEqual({});
    expect(result.system.notes.filter(({ text }) => text === "Hit").map(({ target }) => target)).toEqual([1, 2]);
  });

  it("the choices are checked as ever, and nobody rolls for who is gone", () => {
    expect(choose([one, two, three], null).refused.key).toBe("ANIMAPRIME.Refusal.OwnerGone");
    const waiting = { type: "strike", system, owner: unit("hero"), targets: [one, two, three], scripts };
    const unread = prepareChosen(waiting, { card: { ...card, roll: null }, choices: { targets: [] } });
    expect(unread.refused.key).toBe("ANIMAPRIME.Refusal.BadRoll");
    const poor = unit("hero", { pools: { strikeDice: 2 } });
    expect(choose([one, two, three], poor).refused.key).toBe("ANIMAPRIME.Refusal.Budget");
  });

  it("a maneuver may go on without its targets", () => {
    const move = scriptsFor([{ type: "maneuver", slots: { before: [changeRoll("dice", 1)] } }]);
    const opened = openCard({ card: maneuverCard(), owner: unit("hero"), targets: [one], scripts: move });
    const waiting = { type: "maneuver", system: opened.system, owner: unit("hero"), targets: [null], scripts: move };
    const prepared = prepareChosen(waiting, { card: maneuverCard(), choices: { targets: [] } });
    expect(fives(prepared).system).toMatchObject({ pool: { base: 3, bonus: 1 }, aimed: [], target: null });
  });
});

describe("after the roll", () => {
  const foe = unit("foe", { type: "adversity", defense: 1, conditions: { burning: true }, pools: { strikeDice: 3 } });
  const hit = { type: "roll", result: "hit" };

  it("sees everything as the outcome has left it, and what it gives to who was wounded stays", () => {
    const isClean = { type: "not", test: t.has("target", "burning") };
    const gifts = [
      pool("target", "add", t.math(stat("target", "wounds"), "multiply", n(4)), "strike"),
      condition("target", "add", "burning"),
      condition("target", "add", "dazed", n(2)),
    ];
    const slots = { after: [when({ type: "all", tests: [hit, isClean] }, gifts)] };
    // Burning ended with the wound and came back: the effect on the unit is the one it had.
    expect(changeOf(play(strikeCard(), slots, { targets: [foe] }), "foe")).toEqual({
      ...{ id: "foe", pools: { wounds: 1, strikeDice: 4 }, ended: [] },
      given: [{ id: "dazed", strength: 2 }],
    });
  });

  it("another strength replaces the condition", () => {
    const slots = { after: [condition("target", "add", "shielded", n(5))] };
    const target = unit("foe", { conditions: { shielded: 3 } });
    expect(play(otherCard("power"), slots, { targets: [target] }).changes).toEqual([
      { id: "foe", pools: {}, ended: ["shielded"], given: [{ id: "shielded", strength: 5 }] },
    ]);
  });

  it("does not know of Foundry's own marks, so none ends with a wound", () => {
    const slots = { after: [pool("target", "add", 1, "wounds")] };
    const target = unit("foe", { conditions: { unconscious: true, marked: true } });
    expect(changeOf(play(otherCard("power"), slots, { targets: [target] }), "foe").ended).toEqual(["marked"]);
  });

  it("counts one being once, whether it is the user, a target or both", () => {
    const each = (who) => pool(who, "add", 1, "strike");
    const slots = { after: [each("self"), each("target"), forEachUnit("side", each("unit"))] };
    const hero = unit("hero");
    const result = play(otherCard("power"), slots, { owner: hero, targets: [hero], fighters: [hero] });
    expect(result.changes).toEqual([{ id: "hero", pools: { strikeDice: 8 }, ended: [] }]);
  });

  it("waits for the commit, and runs with the roll that is accepted", () => {
    const slots = { after: [when(hit, [pool("self", "add", 2, "guard")], [pool("self", "add", 1, "counter")])] };
    const owner = unit("hero", { pools: { reroll: 2 } });
    const tough = { ...foe, defense: 4 };
    const first = play(strikeCard(), slots, { owner, targets: [tough] });
    expect(first.system).toMatchObject({ state: "pending", scripted: true });
    expect(poolsOf(first, "hero")).toEqual({});
    const waiting = { type: "strike", system: first.system, owner, targets: [tough], scripts: first.scripts };
    expect(poolsOf(commitCard(waiting), "hero")).toEqual({ counter: 1 });
    // The same roll gives the same result.
    expect(commitCard(waiting)).toEqual(commitCard(waiting));

    expect(prepareReroll(waiting).roll.finish([[5, 5]]).system).not.toHaveProperty("state");
    const last = { ...owner, pools: { ...owner.pools, reroll: 1 } };
    const { roll } = prepareReroll({ ...waiting, owner: last, targets: [foe] });
    expect(poolsOf(roll.finish([[5, 5]]), "hero")).toEqual({ reroll: 0, guardDice: 2 });
  });

  it("gives nothing to who was gone or fell before the commit, and each of the others by its own roll", () => {
    const successes = { type: "roll", result: "successes" };
    const slots = { after: [forEach(pool("target", "add", successes, "counter"), note("Struck"))] };
    const targets = ["a", "b", "c"].map((id) => unit(id, { type: "adversity", defense: 90 }));
    const owner = unit("hero", { pools: { reroll: 1 } });
    const faces = [[1, 5], [5, 5], [5, 1]]; // prettier-ignore
    const { system, scripts } = play(strikeCard({ maxTargets: 3 }), slots, { owner, targets, faces });
    const now = [null, targets[1], { ...targets[2], isFallen: true }];
    const result = commitCard({ type: "strike", system, owner, targets: now, scripts });
    expect(result.changes).toEqual([{ id: "b", pools: { threatDice: 2, counter: 2 }, ended: [] }]);
    expect(result.system.notes).toEqual([{ text: "Struck", target: 1 }]);
  });

  it("of a maneuver reaches all it was aimed at, not only the target of its style", () => {
    const slots = { after: [forEach(pool("target", "add", { type: "roll", result: "strike" }, "guard"))] };
    const targets = ["a", "b"].map((id) => unit(id, { type: "ally" }));
    const owner = unit("hero", { pools: { reroll: 1 } });
    const { system, scripts } = play(maneuverCard(), slots, { owner, targets });
    expect(system).toMatchObject({ target: null, aimed: [{ unit: "Token.a" }, { unit: "Token.b" }] });
    const result = commitCard({ type: "maneuver", system, owner, targets: [], aimed: [targets[0], null], scripts });
    expect(poolsOf(result, "a")).toEqual({ guardDice: 3 });
  });

  it("gives progress to a goal that this very action completed", () => {
    const slots = { after: [pool("target", "add", 2, "progress")] };
    const targets = [goal("ritual", { difficulty: 1 })];
    expect(poolsOf(play(achievementCard(), slots, { targets }), "ritual")).toMatchObject({
      ...{ completed: true, progressDice: 2 },
    });
  });

  it("brings back the knocked out only with a card that can", () => {
    const slots = { after: [forEach(pool("target", "remove", 1, "wounds"))] };
    const target = unit("foe", { isFallen: true, pools: { wounds: 3 }, conditions: { dead: true } });
    const raising = otherCard("power", { raisesFallen: true });
    expect(play(raising, slots, { targets: [target] }).changes).toEqual([
      { id: "foe", pools: { wounds: 2 }, ended: [], raised: true },
    ]);
    expect(play(otherCard("power"), slots, { targets: [target] }).refused.key).toBe("ANIMAPRIME.Target.fallen");
    // Brought back by the boost, it can be healed by an action that could not raise it.
    const part = { script: script(slots), boosted: "power" };
    const parts = [
      { ...part, name: "Boost", actionType: "boost", raisesFallen: true },
      { ...part, name: "Power", actionType: "power" },
    ];
    const ledger = openLedger([unit("hero"), target]);
    const asAimed = [{ ...target, isFallen: false }];
    scriptsOf({ parts, roll: FIVES, fighters: [] }).runAfter(ledger, "action", {}, unit("hero"), asAimed);
    expect(ledger.changes()[0].pools).toEqual({ wounds: 1 });
    // Of somebody it is not aimed at the healing is left out, and the GM is told whose.
    const fighters = [{ ...target, name: "Ann" }];
    const wide = { after: [forEach(), pool("self", "remove", 1, "wounds")] };
    const { changes, forGM } = play(otherCard("power"), wide, { owner: fighters[0], fighters });
    expect(changes).toEqual([]);
    expect(forGM).toEqual([{ key: "ANIMAPRIME.Action.ScriptSkipped", data: { name: "The power", unit: "Ann" } }]);
  });

  describe("when it cannot be done", () => {
    const tooMuch = t.math(stat("self", "strike"), "multiply", n(99));

    it("refuses a card without a roll", () => {
      const slots = { after: [t.repeat(tooMuch, note("a"))] };
      const { refused, forGM } = play(otherCard("power", { cost: 1 }), slots);
      expect(refused.key).toBe("ANIMAPRIME.Refusal.BrokenScript");
      expect(forGM).toHaveLength(1);
    });

    /** Of 1 on a d6: runs into a limit. Anything else does nothing. */
    const mayBreak = [rollDice(1, 6), when(t.compare(t.total, "equal", n(1)), [t.repeat(tooMuch, note("a"))])];

    it("goes on with a card whose script fails after a die, or the player could try until the die is good", () => {
      const slots = { after: [note("lost"), ...mayBreak] };
      const card = otherCard("power", { cost: 1 });
      const { system, forGM, notices, refused, changes } = play(card, slots, { roll: () => [1] });
      expect(refused).toBeUndefined();
      expect(system).toMatchObject({ state: "committed", notes: [], scriptDice: [{ sides: 6, faces: [1] }] });
      expect(changes).toEqual([expect.objectContaining({ id: "hero", pools: { chargeDice: 3 } })]);
      expect(notices).toEqual([{ key: "ANIMAPRIME.Action.ScriptLeftOut", data: { name: "The power" } }]);
      expect(forGM).toHaveLength(1);
    });

    it("opens a card whose script fails after a die, and gives its roll nothing", () => {
      const slots = { before: [changeRoll("dice", 9), ...mayBreak] };
      const { opened, system } = play(strikeCard(), slots, { targets: [unit("foe")], roll: () => [1] });
      expect(opened.system).toMatchObject({ state: "choosing", given: { dice: [0], abilityFactor: [1] } });
      expect(opened.system.scriptDice).toEqual([{ sides: 6, faces: [1] }]);
      expect(opened.notices).toEqual([{ key: "ANIMAPRIME.Action.ScriptLeftOut", data: { name: "The strike" } }]);
      expect(opened.forGM).toHaveLength(1);
      expect(system.targets[0].faces).toHaveLength(2);
    });

    it("names the boost when it is the boost's script that fails", () => {
      const before = [{ type: "boost", boosted: "strike", slots: { before: mayBreak } }];
      const { opened } = play(strikeCard(), {}, { before, targets: [unit("foe")], roll: () => [1] });
      expect(opened.notices).toEqual([{ key: "ANIMAPRIME.Action.ScriptLeftOut", data: { name: "The boost" } }]);
    });

    it("tells the card's own reason before the boost's need of a target", () => {
      const before = [{ type: "boost", boosted: "maneuver", slots: { before: [pool("target", "add", 1, "threat")] } }];
      const reason = (slots) => play(maneuverCard(), slots, { before }).refused;
      expect(reason({}).key).toBe("ANIMAPRIME.Script.Result.noTarget");
      expect(reason({ requirements: [{ ...need(never), message: "Not now" }] }).data).toEqual({ text: "Not now" });
    });

    it("opens nothing when it fails without a die", () => {
      const { refused, system } = play(
        strikeCard(),
        { before: [t.repeat(tooMuch, note("a"))] },
        { targets: [unit("foe")] },
      );
      expect([refused.key, system]).toEqual(["ANIMAPRIME.Refusal.BrokenScript", undefined]);
    });

    it("does without a target what needs none, whatever the die was, and says once that a part had none", () => {
      const onDie = when(t.compare(t.total, "equal", n(1)), [
        pool("target", "add", 1, "strike"),
        condition("target", "add", "marked"),
      ]);
      const blocks = [rollDice(1, 6), onDie, pool("self", "add", 1, "edge")];
      const lacks = { text: "ANIMAPRIME.Card.NoTarget", target: null };
      const power = (face) => play(otherCard("power", { cost: 1 }), { after: blocks }, { roll: () => [face] });
      expect(power(1).system.notes).toEqual([lacks]);
      expect(power(2).system.notes).toEqual([]);
      for (const face of [1, 2]) expect(poolsOf(power(face), "hero")).toMatchObject({ chargeDice: 3, edgeDice: 1 });

      const both = { before: blocks, after: blocks };
      const { opened, system, refused } = play(maneuverCard(), both, { roll: (count) => Array(count).fill(1) });
      expect(refused).toBeUndefined();
      expect(opened.system.notes).toEqual([lacks]);
      expect(system.notes).toEqual([lacks]);
    });

    it("leaves a roll as it is, and does what needs no target", () => {
      const slots = { after: [pool("self", "add", 1, "strike"), pool("target", "add", 1, "strike")] };
      const owner = unit("hero", { pools: { reroll: 1 } });
      const { system, scripts } = play(strikeCard(), slots, { owner, targets: [foe] });
      const waiting = { type: "strike", system, owner, targets: [foe], scripts };
      const leftOut = { key: "ANIMAPRIME.Action.ScriptLeftOut", data: { name: "The strike" } };
      const noTarget = commitCard({ ...waiting, targets: [null] });
      expect(noTarget.system).toMatchObject({ state: "committed", notes: [{ text: "ANIMAPRIME.Card.NoTarget" }] });
      expect(noTarget.changes).toEqual([expect.objectContaining({ id: "hero" })]);
      expect([noTarget.notices, noTarget.forGM]).toEqual([[expect.not.objectContaining(leftOut)], []]);

      const cardGone = commitCard({ ...waiting, scripts: null });
      expect(poolsOf(cardGone, "foe")).toMatchObject({ wounds: 1 });
      expect(cardGone.notices).toEqual([leftOut]);
      expect(cardGone.forGM[0].data.reason.key).toBe("ANIMAPRIME.Refusal.CardGone");
      expect(commitCard({ ...waiting, owner: null }).forGM[0].data.reason.key).toBe("ANIMAPRIME.Refusal.OwnerGone");
    });
  });
});

describe("what the card keeps", () => {
  it("dice are rolled one after the other, and kept", () => {
    const roll = vi.fn((count, sides) => Array(count).fill(sides));
    const slots = {
      before: [rollDice(2, 4)],
      after: [rollDice(1, 6), rollDice(1, 20), pool("self", "set", t.total, "guard")],
    };
    const result = play(strikeCard(), slots, { targets: [unit("foe", { defense: 90 })], roll });
    expect(roll.mock.calls.map(String)).toEqual(["2,4", "1,6", "1,20"]);
    expect(result.system.scriptDice).toEqual([
      { sides: 4, faces: [4, 4] },
      { sides: 6, faces: [6] },
      { sides: 20, faces: [20] },
    ]);
    expect(poolsOf(result, "hero").guardDice).toBe(20);
  });

  it("only so many rolls are kept, and all of them count", () => {
    const slots = { after: [t.repeat(25, rollDice(1, 6), pool("self", "add", 1, "guard"))] };
    const { system, changes } = play(otherCard("power"), slots);
    expect(system.scriptDice).toHaveLength(20);
    expect(changes[0].pools).toEqual({ guardDice: 25 });
  });

  it("notes go up to a limit, and the GM is told of the rest", () => {
    const few = play(otherCard("power"), { after: Array.from({ length: 12 }, (_, i) => note(`Note ${i}`)) });
    expect(few.system.notes).toHaveLength(10);
    expect(few.forGM).toEqual([{ key: "ANIMAPRIME.Action.NotesCut", data: { count: 2 } }]);
    const long = play(otherCard("power"), { after: ["a", "b", "c"].map((letter) => note(letter.repeat(400))) });
    expect(long.system.notes.map(({ text }) => text[0])).toEqual(["a", "b"]);
  });

  it("nothing of a hidden unit but where it stands in the card", () => {
    const hidden = unit("x", { type: "adversity", name: "Secret", isHidden: true, defense: 90 });
    const slots = { before: [forEach(changeRoll("dice", 1), note("Aim"))], after: [forEach(note("Struck"))] };
    const { opened, system, changes, notices } = play(strikeCard(), slots, { targets: [hidden] });
    expect(JSON.stringify([opened.system, system, changes, notices])).not.toContain("Secret");
    expect(JSON.stringify([opened.system, system])).not.toMatch(/"defense"|90/);
  });
});

describe("the shipped cards", () => {
  const read = (path) => JSON.parse(readFileSync(new URL(`../../packs-src/${path}.json`, import.meta.url), "utf8"));
  const use = (path, card, more) => play(card, read(path).system.script, more);
  const friend = unit("friend", { type: "ally" });
  const foe = unit("foe", { type: "adversity" });

  it("Focus Mind fills the focus pool, unless it is full", () => {
    const focusMind = (actionDice) =>
      use("basic-actions/focus-mind", otherCard("power"), {
        owner: unit("hero", { pools: { actionDice }, maxFocus: 4 }),
      });
    expect(focusMind(1).changes).toEqual([{ id: "hero", pools: { actionDice: 4 }, ended: [] }]);
    expect(focusMind(4).refused.data.text).toBe("Your Focus pool is already at full!");
  });

  it("Tactical Assist gives a focus die away for supported, to one target", () => {
    const assist = (more) => use("basic-actions/tactical-assist", otherCard("reaction"), more);
    expect(assist({ targets: [friend] }).changes).toEqual([
      { id: "hero", pools: { actionDice: 1 }, ended: [] },
      { id: "friend", pools: {}, ended: [], given: [{ id: "supported" }] },
    ]);
    // Once is enough, as in the legacy system, and the die is spent.
    const helped = { ...friend, conditions: { supported: true } };
    expect(assist({ targets: [helped] }).changes).toEqual([{ id: "hero", pools: { actionDice: 1 }, ended: [] }]);
    for (const targets of [[], [friend, foe]])
      expect(assist({ targets }).refused.data.text).toBe("This ACTION needs a single target!");
    const spent = unit("hero", { pools: { actionDice: 0 } });
    expect(assist({ owner: spent, targets: [friend] }).refused.data.text).toMatch(/^Not enough FOCUS dice/);
  });

  it("Power Strike gives every target of a strike 2 bonus dice, once boosts are armed (WP-019)", () => {
    const { script: slots } = read("basic-actions/power-strike").system;
    const boost = { type: "boost", boosted: "strike", slots };
    const second = unit("second", { type: "adversity" });
    const { system } = play(strikeCard({ maxTargets: 2 }), {}, { targets: [foe, second], before: [boost] });
    expect(system.targets.map(({ pool: dice }) => dice)).toEqual(Array(2).fill({ ability: 2, bonus: 2 }));
    expect(play(otherCard("boost", { cost: 2 }), slots).changes[0].pools).toEqual({ chargeDice: 2 });
  });

  it("Attack Support gives a friendly unit an edge die", () => {
    const support = (...targets) =>
      use("basic-vehicle-actions/attack-support", otherCard("reaction", { cost: 1 }), { targets });
    expect(support(friend).changes).toEqual([
      { id: "hero", pools: { chargeDice: 3 }, ended: [] },
      { id: "friend", pools: { edgeDice: 1 }, ended: [] },
    ]);
    expect(support(foe).refused.data.text).toBe("This ACTION needs a friendly unit!");
    expect(support(friend, unit("other")).refused.data.text).toBe("This ACTION needs a single target!");
  });

  it("Ramming costs its user 1 threat, whatever comes of it (Q39)", () => {
    for (const defense of [0, 90]) {
      const result = use("basic-vehicle-actions/ramming", strikeCard(), { targets: [{ ...foe, defense }] });
      expect(poolsOf(result, "hero")).toEqual({ threatDice: 1 });
    }
  });
});
