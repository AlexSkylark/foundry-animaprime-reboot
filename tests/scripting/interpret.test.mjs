import { describe, expect, it } from "vitest";
import { ACTOR_TYPES } from "../../src/config/constants.mjs";
import { CONDITIONS } from "../../src/rules/conditions.mjs";
import { advance, runScript } from "../../src/scripting/interpret.mjs";
import { LIMITS, STATS } from "../../src/scripting/registry.mjs";
import * as t from "./helpers.mjs";

const { always, compare, condition, context, count, forEach, math, n, never, pool, repeat, script, stat, unit, when } =
  t;

const after = (blocks, more) => runScript(script({ after: blocks }), "after", context(more));
const before = (blocks, more) => runScript(script({ before: blocks }), "before", context(more));
const require = (blocks, more) => runScript(script({ requirements: blocks }), "requirements", context(more));
const stop = { type: "stop" };
const note = (text) => ({ type: "note", text });
const addDice = (amount) => ({ type: "addDice", amount: typeof amount === "number" ? n(amount) : amount });
const need = (test, message) => ({ type: "require", test, ...(message === undefined ? {} : { message }) });

/** Changes as { "unit path": value }. */
const values = ({ changes }) =>
  Object.fromEntries(changes.map(({ unit: id, path, value }) => [`${id} ${path}`, value]));
/** Whether a test holds, as an `if` sees it. */
const holds = (test, more) => after([when(test, [note("yes")])], more).notes.length === 1;
/** What a value is, or null. */
const amountOf = (value, more) => {
  const { changes, skipped } = after([pool("self", "set", value, "charge")], { ...more });
  return skipped.length ? null : (changes[0]?.value ?? (more?.self ?? unit("self")).system.chargeDice);
};

describe("the result", () => {
  it("of an empty or missing slot", () => {
    const nothing = {
      ...{ status: "done", message: null, path: null, problems: [], changes: [], conditions: [] },
      ...{ dice: [0, 0], notes: [], skipped: [] },
    };
    expect(after([])).toEqual(nothing);
    expect(runScript({ version: 1 }, "before", context())).toEqual(nothing);
    expect(runScript({ version: 1 }, "requirements", context({ targets: [] }))).toEqual({ ...nothing, dice: [] });
  });
  it("runs only the slot asked for", () => {
    const both = script({ before: [pool("self", "add", 1, "strike")], after: [pool("self", "add", 1, "charge")] });
    expect(values(runScript(both, "before", context()))).toEqual({ "self system.strikeDice": 4 });
    expect(values(runScript(both, "after", context()))).toEqual({ "self system.chargeDice": 4 });
  });
  it("changes neither the script nor the context", () => {
    const freeze = (value) => {
      if (typeof value === "object" && value !== null) Object.values(value).forEach(freeze);
      return Object.freeze(value);
    };
    const frozen = freeze(
      script({ after: [forEach(pool("target", "add", 1, "threat"), condition("target", "add", "marked"))] }),
    );
    const given = freeze(context());
    const result = runScript(frozen, "after", given);
    expect(result.changes).toHaveLength(2);
    advance(given, result);
  });
  it("says clearly when the caller asks for a slot that does not exist", () => {
    for (const slot of ["during", "constructor", "__proto__"]) {
      expect(() => runScript(script(), slot, context())).toThrow(`"${slot}" is not a script slot`);
    }
  });
});

describe("changePool", () => {
  it("adds, removes and sets, for self and target", () => {
    expect(values(after([pool("self", "add", 2, "strike")]))).toEqual({ "self system.strikeDice": 5 });
    expect(values(after([pool("self", "remove", 2, "charge")]))).toEqual({ "self system.chargeDice": 1 });
    expect(values(after([pool("target", "set", 7, "threat")]))).toEqual({ "a system.threatDice": 7 });
  });
  it.each([
    ["strike", "strikeDice"],
    ["charge", "chargeDice"],
    ["threat", "threatDice"],
    ["focus", "actionDice"],
    ["progress", "progressDice"],
  ])("knows %s", (id, name) => {
    expect(values(after([pool("self", "set", 9, id)], { self: unit("self", { progressDice: 2 }) }))).toEqual({
      [`self system.${name}`]: 9,
    });
  });
  it("never goes below 0, and goes on from 0", () => {
    expect(values(after([pool("self", "remove", 5, "strike")]))).toEqual({ "self system.strikeDice": 0 });
    expect(values(after([pool("self", "add", -5, "strike")]))).toEqual({ "self system.strikeDice": 0 });
    expect(values(after([pool("self", "set", -5, "strike")]))).toEqual({ "self system.strikeDice": 0 });
    const twice = [pool("self", "remove", 5, "strike"), pool("self", "add", 1, "strike")];
    expect(values(after(twice))).toEqual({ "self system.strikeDice": 1 });
  });
  it("may raise focus above its maximum", () => {
    // Legacy behaviour: no script was held to the maximum. Raised with the owner in WP-018.
    expect(values(after([pool("self", "add", 5, "focus")]))).toEqual({ "self system.actionDice": 6 });
  });
  it("returns one final value per pool, and nothing for a pool that ends as it was", () => {
    const blocks = [pool("self", "add", 1, "strike"), pool("self", "add", 1, "strike")];
    expect(after(blocks).changes).toEqual([{ unit: "self", path: "system.strikeDice", value: 5 }]);
    expect(after([pool("self", "add", 1, "strike"), pool("self", "remove", 1, "strike")]).changes).toEqual([]);
    expect(after([pool("self", "set", 3, "strike")]).changes).toEqual([]);
  });
  it("lets later blocks see what earlier ones did", () => {
    const blocks = [pool("self", "set", 8, "strike"), pool("self", "set", stat("self", "strike"), "charge")];
    expect(values(after(blocks))).toMatchObject({ "self system.chargeDice": 8 });
  });
  it("shares the pools of one unit met twice: self as target, or two tokens of an actor", () => {
    const self = unit("hero");
    const one = after([pool("self", "add", 1, "threat"), pool("target", "add", 1, "threat")], {
      self,
      targets: [self],
    });
    expect(one.changes).toEqual([{ unit: "hero", path: "system.threatDice", value: 5 }]);
    const two = after([forEach(pool("target", "add", 1, "threat"))], { targets: [unit("a"), unit("a")] });
    expect(two.changes).toEqual([{ unit: "a", path: "system.threatDice", value: 5 }]);
  });
  it("skips a pool the unit does not have, and says so", () => {
    const goal = { id: "goal", type: "goal", system: { progressDice: 1, difficulty: 4 }, conditions: [] };
    const result = after([pool("self", "add", 1, "strike"), pool("target", "add", 1, "threat")], { targets: [goal] });
    expect(values(result)).toEqual({ "self system.strikeDice": 4 });
    expect(result.skipped).toEqual([{ path: ["after", 1], unit: "goal" }]);
    const amount = after([pool("self", "set", stat("target", "focusMax"), "focus")], { targets: [goal] });
    expect(amount).toMatchObject({ changes: [], skipped: [{ path: ["after", 0], unit: "self" }] });
  });
});

describe("changeCondition", () => {
  it.each(CONDITIONS.map(({ id }) => id))("adds and removes %s", (id) => {
    const held = { self: unit("self", {}, { conditions: [id] }) };
    expect(after([condition("self", "add", id)]).conditions).toEqual([{ unit: "self", condition: id, active: true }]);
    expect(after([condition("self", "add", id)], held).conditions).toEqual([]);
    expect(after([condition("self", "remove", id)], held).conditions).toEqual([
      { unit: "self", condition: id, active: false },
    ]);
    expect(after([condition("self", "remove", id)]).conditions).toEqual([]);
  });
  it("is seen by later tests, and leaves nothing when undone", () => {
    const blocks = [
      condition("target", "add", "marked"),
      when({ type: "hasCondition", who: "target", condition: "marked" }, [note("seen")]),
      condition("target", "remove", "marked"),
    ];
    expect(after(blocks)).toMatchObject({ conditions: [], notes: [{ text: "seen" }] });
  });
});

describe("addDice", () => {
  it("is for every roll, or for the one against the target at hand", () => {
    expect(before([addDice(2)]).dice).toEqual([2, 2]);
    expect(before([forEach(addDice(2))]).dice).toEqual([2, 2]);
    expect(
      before([forEach(addDice(stat("target", "threat")))], { targets: [unit("a"), unit("b", { threatDice: 1 })] }).dice,
    ).toEqual([3, 1]);
    expect(
      before([addDice(1), forEach(when({ type: "isType", who: "target", actorType: "ally" }, [addDice(2)]))], {
        targets: [unit("a"), unit("b", {}, { type: "ally" })],
      }).dice,
    ).toEqual([1, 3]);
  });
  it("gives a total of 0 to the limit, never less", () => {
    expect(before([addDice(-2)]).dice).toEqual([0, 0]);
    expect(before([addDice(3), addDice(-2)]).dice).toEqual([1, 1]);
    expect(before([addDice(LIMITS.dice)]).dice).toEqual([LIMITS.dice, LIMITS.dice]);
    expect(before([addDice(LIMITS.dice + 1)]).dice).toEqual([LIMITS.dice, LIMITS.dice]);
  });
  it("adds none for a number that does not exist", () => {
    expect(before([addDice(stat("self", "progress"))]).dice).toEqual([0, 0]);
  });
});

describe("note", () => {
  it("keeps the order and the target it is about, once each", () => {
    const blocks = [note(" Start "), repeat(3, note("Again")), forEach(note("Hit")), note("  ")];
    expect(after(blocks).notes).toEqual([
      { text: "Start", target: null },
      { text: "Again", target: null },
      { text: "Hit", target: 0 },
      { text: "Hit", target: 1 },
    ]);
  });
});

describe("require", () => {
  it("lets pass or refuses with the first message", () => {
    expect(require([need(always, "no")]).status).toBe("done");
    expect(require([need(always), need(never, " First "), need(never, "Second")])).toMatchObject({
      ...{ status: "refused", message: "First", path: ["requirements", 1], changes: [], dice: [] },
    });
  });
  it("has a message of its own when the GM wrote none", () => {
    for (const message of [undefined, "", "  "]) {
      expect(require([need(never, message)]).message).toBe("ANIMAPRIME.Script.Result.requirementNotMet");
    }
  });
  it("works inside control flow", () => {
    const isAlly = { type: "isType", who: "target", actorType: "ally" };
    const allies = { targets: [unit("a", {}, { type: "ally" }), unit("b", {}, { type: "ally" })] };
    expect(require([forEach(need(isAlly, "Allies only"))], allies).status).toBe("done");
    expect(require([forEach(need(isAlly, "Allies only"))])).toMatchObject({ path: ["requirements", 0, "blocks", 0] });
    expect(require([stop, need(never)]).status).toBe("done");
  });
});

describe("control flow", () => {
  const branches = (...tests) => ({
    type: "if",
    branches: tests.map((test, i) => ({ test, blocks: [note(`branch ${i}`)] })),
    else: [note("else")],
  });
  const taken = (block) => after([block]).notes.map(({ text }) => text);

  it("if takes the first branch that holds, or else", () => {
    expect(taken(branches(always, always))).toEqual(["branch 0"]);
    expect(taken(branches(never, always, always))).toEqual(["branch 1"]);
    expect(taken(branches(never, never))).toEqual(["else"]);
    expect(taken({ type: "if", branches: [{ test: never, blocks: [note("no")] }] })).toEqual([]);
  });
  it("forEachTarget goes over the targets in order; without any it does nothing", () => {
    const blocks = [forEach(pool("target", "add", 1, "threat"), pool("self", "add", 1, "strike"))];
    expect(values(after(blocks))).toEqual({
      ...{ "a system.threatDice": 4, "b system.threatDice": 4, "self system.strikeDice": 5 },
    });
    expect(after(blocks, { targets: [] })).toMatchObject({ status: "done", changes: [] });
  });
  it("the target is the first one again after a loop, and the outer one after an inner loop", () => {
    const blocks = [
      forEach(forEach(note("in")), pool("target", "add", 1, "threat")),
      pool("target", "add", 1, "charge"),
    ];
    expect(values(after(blocks))).toEqual({
      ...{ "a system.threatDice": 4, "b system.threatDice": 4, "a system.chargeDice": 4 },
    });
  });
  it("repeat goes round as often as its value says when it starts", () => {
    const add = pool("self", "add", 1, "strike");
    expect(values(after([repeat(4, add)]))).toEqual({ "self system.strikeDice": 7 });
    expect(values(after([repeat(stat("self", "strike"), add)]))).toEqual({ "self system.strikeDice": 6 });
    expect(after([repeat(0, add), repeat(-2, add), repeat(stat("self", "progress"), add)]).changes).toEqual([]);
  });
  it("stop ends the whole slot from any depth and keeps what was done", () => {
    const add = pool("self", "add", 1, "strike");
    const blocks = [add, repeat(5, add, when(compare(stat("self", "strike"), "atLeast", n(5)), [forEach(stop)])), add];
    expect(after(blocks)).toMatchObject({ status: "done", message: null, changes: [{ value: 5 }] });
  });
  it("nests: if in repeat in for each in if", () => {
    const inner = when(compare(stat("target", "threat"), "less", n(5)), [pool("target", "add", 1, "threat")], [stop]);
    const blocks = [when(always, [forEach(repeat(3, inner))])];
    const result = after(blocks, { targets: [unit("a", { threatDice: 0 }), unit("b", { threatDice: 3 })] });
    expect(values(result)).toEqual({ "a system.threatDice": 3, "b system.threatDice": 5 });
  });
});

describe("limits of a run", () => {
  const add = pool("self", "add", 1, "strike");
  it("fails with no change when a repeat is too long", () => {
    expect(after([repeat(LIMITS.repeats, add)]).changes[0].value).toBe(3 + LIMITS.repeats);
    expect(after([add, repeat(LIMITS.repeats + 1, add)])).toMatchObject({
      ...{ status: "failed", message: "ANIMAPRIME.Script.Result.tooManyRepeats", path: ["after", 1], changes: [] },
    });
  });
  it("fails with no change after too many steps", () => {
    // One step for the repeat, one for each round, one for each block in it.
    const steps = (rounds, extra) => [repeat(rounds, ...Array(9).fill(add)), ...Array(extra).fill(add)];
    expect(after(steps(99, LIMITS.steps - 991)).status).toBe("done");
    expect(after(steps(99, LIMITS.steps - 990))).toMatchObject({
      ...{ status: "failed", message: "ANIMAPRIME.Script.Result.tooManySteps", changes: [], notes: [] },
    });
  });
  it("counts rounds that do nothing", () => {
    expect(after([repeat(100, repeat(100))]).status).toBe("failed");
    expect(after([repeat(100, forEach())], { targets: Array(20).fill(unit("a")) }).status).toBe("failed");
  });
  it("keeps every number finite", () => {
    const huge = Array.from({ length: 5 }).reduce((value) => math(value, "multiply", n(999)), n(999));
    expect(amountOf(huge)).toBe(LIMITS.result);
    expect(amountOf(math(math(n(0), "subtract", huge), "add", n(5)))).toBe(0);
    // What is left shows where the number was held: 999 999 less 998 001, and -999 999 and 1 000 000.
    const sum = (...all) => all.reduce((left, right) => math(left, "add", right));
    const most = math(n(999), "multiply", n(999));
    const million = sum(most, n(999), n(999), n(1));
    const vast = { self: unit("self", { strikeDice: 1e300, threatDice: -1e300 }) };
    expect(amountOf(math(huge, "subtract", most))).toBe(1998);
    expect(amountOf(sum(math(n(-999), "multiply", huge), most, n(999), n(999), n(1)))).toBe(1);
    expect(amountOf(math(stat("self", "strike"), "subtract", most), vast)).toBe(1998);
    expect(amountOf(sum(stat("self", "threat"), most, n(999), n(999), n(1)), vast)).toBe(1);
    expect(amountOf(million)).toBe(999_999);
    const more = [pool("self", "set", huge, "strike"), pool("self", "add", 5, "strike")];
    expect(values(after(more))).toEqual({ "self system.strikeDice": 999_999 });
  });
});

describe("values", () => {
  it.each(STATS.map(({ id, path }, i) => [id, path, i + 11]))("stat %s", (id, path, value) => {
    const system = { chargeDice: 3, health: {} };
    const keys = path.split(".");
    if (keys.length === 2) system[keys[0]][keys[1]] = value;
    else system[path] = value;
    expect(amountOf(stat("self", id), { self: { id: "self", type: "goal", system, conditions: [] } })).toBe(value);
  });
  it("of damaged data: whole numbers or none", () => {
    const read = (value) => amountOf(stat("self", "strike"), { self: unit("self", { strikeDice: value }) });
    expect([1.9, NaN, "4", null, {}].map(read)).toEqual([1, null, null, null, null]);
    expect(amountOf(stat("self", "wounds"), { self: unit("self", { health: null }) })).toBe(null);
  });
  it("targetCount", () => {
    expect(amountOf(count)).toBe(2);
    expect(holds(compare(count, "equal", n(0)), { targets: [] })).toBe(true);
  });
  it("math", () => {
    expect(amountOf(math(n(7), "add", n(2)))).toBe(9);
    expect(amountOf(math(n(7), "subtract", n(2)))).toBe(5);
    expect(amountOf(math(n(7), "multiply", n(2)))).toBe(14);
    expect(amountOf(math(stat("self", "progress"), "add", n(2)))).toBe(null);
    expect(amountOf(math(n(2), "add", stat("self", "progress")))).toBe(null);
  });
  it("roll, against the target at hand or the first one", () => {
    const rolls = [
      { successes: 4, wounds: 2, progressDelta: 1, hit: true },
      { successes: 1, wounds: Infinity, progressDelta: -3, hit: false },
    ];
    const read = (result) => ({ type: "roll", result });
    expect(amountOf(read("successes"), { rolls })).toBe(4);
    expect(amountOf(read("progress"), { rolls })).toBe(1);
    const each = after([forEach(pool("target", "set", read("wounds"), "threat"))], { rolls });
    expect(values(each)).toEqual({ "a system.threatDice": 2, "b system.threatDice": LIMITS.result });
    expect(amountOf(read("successes"))).toBe(null);
  });
  it("roll of a maneuver, which has one for all targets", () => {
    const more = { actionType: "maneuver", rolls: [{ strike: 2, charge: 1 }] };
    const read = (result) => ({ type: "roll", result });
    expect(values(after([forEach(pool("target", "add", read("strike"), "strike"))], more))).toEqual({
      ...{ "a system.strikeDice": 5, "b system.strikeDice": 5 },
    });
    expect(amountOf(read("charge"), more)).toBe(1);
  });
});

describe("tests", () => {
  it("compare", () => {
    const table = {
      equal: [0, 1, 0],
      notEqual: [1, 0, 1],
      atLeast: [0, 1, 1],
      atMost: [1, 1, 0],
      more: [0, 0, 1],
      less: [1, 0, 0],
    };
    for (const [operator, expected] of Object.entries(table)) {
      expect(
        [1, 2, 3].map((left) => +holds(compare(n(left), operator, n(2)))),
        operator,
      ).toEqual(expected);
      // A number the unit does not have.
      expect(holds(compare(stat("self", "progress"), operator, n(0))), operator).toBe(false);
      expect(holds(compare(n(0), operator, stat("self", "progress"))), operator).toBe(false);
    }
  });
  it("hasCondition", () => {
    const more = { targets: [unit("a", {}, { conditions: new Set(["marked"]) })] };
    expect(holds({ type: "hasCondition", who: "target", condition: "marked" }, more)).toBe(true);
    expect(holds({ type: "hasCondition", who: "target", condition: "dazed" }, more)).toBe(false);
    expect(holds({ type: "hasCondition", who: "self", condition: "marked" }, more)).toBe(false);
  });
  it("isType", () => {
    for (const type of ACTOR_TYPES) {
      const is = ACTOR_TYPES.filter((actorType) =>
        holds({ type: "isType", who: "target", actorType }, { targets: [unit("a", {}, { type })] }),
      );
      expect(is).toEqual([type]);
    }
  });
  it("roll", () => {
    const test = (result) => ({ type: "roll", result });
    expect(holds(test("hit"), { rolls: [{ hit: true }] })).toBe(true);
    expect(holds(test("hit"), { rolls: [{ hit: false }] })).toBe(false);
    expect(holds(test("completed"), { rolls: [{ completed: true }] })).toBe(true);
    expect(holds(test("completed"))).toBe(false);
    const each = after([forEach(when(test("hit"), [note("hit")]))], { rolls: [{ hit: false }, { hit: true }] });
    expect(each.notes).toEqual([{ text: "hit", target: 1 }]);
  });
  it("all, any and not", () => {
    const rows = [[always], [never], [always, never], [never, always], [never, never], [always, always]];
    expect(rows.map((tests) => +holds({ type: "all", tests }))).toEqual([1, 0, 0, 0, 0, 1]);
    expect(rows.map((tests) => +holds({ type: "any", tests }))).toEqual([1, 0, 1, 1, 0, 1]);
    expect([always, never].map((test) => +holds({ type: "not", test }))).toEqual([0, 1]);
  });
});

describe("a card that needs a target and has none", () => {
  const none = { targets: [] };
  const onTarget = pool("target", "add", 1, "threat");
  const noTarget = { status: "refused", message: "ANIMAPRIME.Script.Result.noTarget", changes: [] };
  const refusedUpFront = (slots, more) =>
    runScript(script(slots), "requirements", context({ ...none, ...more })).status === "refused";
  const has = { type: "hasCondition", who: "target", condition: "marked" };
  const some = compare(count, "atLeast", n(1));

  it("is refused where the target is needed", () => {
    expect(after([pool("self", "add", 1, "strike"), onTarget], none)).toMatchObject({
      ...noTarget,
      path: ["after", 1],
    });
    expect(require([need(has)], none)).toMatchObject(noTarget);
  });
  it("is refused by the requirements already, whatever the need is", () => {
    const needs = {
      pool: onTarget,
      condition: condition("target", "add", "marked"),
      amount: pool("self", "add", math(n(1), "add", stat("target", "threat")), "strike"),
      times: repeat(stat("target", "threat")),
      test: when(has, []),
      "nested test": when({ type: "not", test: { type: "all", tests: [has, some] } }, []),
    };
    for (const [name, block] of Object.entries(needs)) {
      expect(refusedUpFront({ after: [note("x"), block] }), name).toBe(true);
      expect(refusedUpFront({ after: [block] }, { targets: [unit("a")] }), name).toBe(false);
    }
    expect(refusedUpFront({ before: [onTarget] })).toBe(true);
    expect(
      runScript(script({ after: [stop, onTarget], before: [onTarget] }), "requirements", context(none)).path,
    ).toEqual(["before", 0]);
  });
  it("is let pass when it may do without one", () => {
    const passes = {
      "for each": forEach(onTarget),
      "a branch": when(some, [onTarget]),
      "a repeat": repeat(count, onTarget),
      "a test after another": when({ type: "all", tests: [some, has] }, []),
      self: pool("self", "add", 1, "threat"),
      "a note with that word": note("target"),
    };
    for (const [name, block] of Object.entries(passes)) {
      expect(refusedUpFront({ after: [block] }), name).toBe(false);
      expect(after([block], none).status, name).toBe("done");
    }
    const marked = { type: "hasCondition", who: "self", condition: "marked" };
    const guards = [stop, when(some, [], [stop]), when(marked, [stop]), repeat(stat("self", "focus"), stop)];
    for (const guard of guards) expect(refusedUpFront({ after: [guard, onTarget] })).toBe(false);
  });
  it("is refused up front whatever way a script takes to its target", () => {
    const marked = { type: "hasCondition", who: "self", condition: "marked" };
    const needs = {
      "a test of the target that may stop": [when(has, [stop]), onTarget],
      "a repeat with a fixed number": [repeat(2, onTarget)],
      "a repeat whose number is calculated": [repeat(math(count, "add", n(1)), onTarget)],
      "both ways of an if": [when(marked, [onTarget], [onTarget])],
      "every branch and else": [
        { type: "if", branches: [marked, has].map((test) => ({ test, blocks: [onTarget] })), else: [] },
      ],
      "after a stop that is never reached": [forEach(stop), when(some, [stop]), repeat(count, stop), onTarget],
      "after a branch that is always taken": [when(always, [], [stop]), onTarget],
      "the second test of all": [when({ type: "all", tests: [always, has] }, [])],
      "the second test of any": [when({ type: "any", tests: [some, has] }, [])],
      "a test that holds whatever its open part says": [when({ type: "any", tests: [marked, always] }, [onTarget])],
      "not without targets": [when({ type: "not", test: some }, [onTarget])],
    };
    for (const [name, blocks] of Object.entries(needs)) {
      expect(refusedUpFront({ after: blocks }), name).toBe(true);
      expect(after(blocks, none), name).toMatchObject(noTarget);
    }
  });
  it("is let pass when only a number or a roll can tell, and refused when it gets there", () => {
    const marked = { type: "hasCondition", who: "self", condition: "marked" };
    const open = {
      "one way of an if": [when(marked, [onTarget])],
      "the other way": [when(marked, [], [onTarget])],
      "a later branch": [{ type: "if", branches: [marked, has].map((test) => ({ test, blocks: [] })), else: [] }],
      "a repeat with a pool": [repeat(stat("self", "focus"), onTarget)],
      "any after an open one": [when({ type: "any", tests: [marked, has] }, [])],
      "not known": [when({ type: "not", test: { type: "all", tests: [always, marked] } }, [], [onTarget])],
    };
    for (const [name, blocks] of Object.entries(open)) expect(refusedUpFront({ after: blocks }), name).toBe(false);
    expect(after(open["the other way"], none)).toMatchObject(noTarget);
  });
  it("is let pass when it is a boost, whose blocks run with the next action", () => {
    expect(refusedUpFront({ before: [onTarget] }, { actionType: "boost" })).toBe(false);
  });
  it("is told the GM's own reason first", () => {
    const own = script({ requirements: [need(some, "Pick an ally")], after: [onTarget] });
    expect(runScript(own, "requirements", context(none)).message).toBe("Pick an ally");
  });
});

describe("advance", () => {
  it("gives the next script the state this one leaves", () => {
    const given = context({ self: unit("self", {}, { conditions: ["dazed"] }), actionType: "strike" });
    const blocks = [
      pool("self", "add", 1, "strike"),
      condition("self", "remove", "dazed"),
      condition("target", "add", "marked"),
    ];
    const next = advance(given, after(blocks, given));
    expect(next.self.system).toEqual({ ...given.self.system, strikeDice: 4 });
    expect(next.targets.map(({ system }) => system)).toEqual(given.targets.map(({ system }) => system));
    expect(next.self.conditions).toEqual([]);
    expect(next.targets.map(({ conditions }) => conditions)).toEqual([["marked"], []]);
    expect(next.actionType).toBe("strike");
    expect(given.self.system.strikeDice).toBe(3);
  });
  it("updates one unit wherever it stands, nested numbers included", () => {
    const hero = unit("hero");
    const changes = [{ unit: "hero", path: "system.health.value", value: 9 }];
    const next = advance({ self: hero, targets: [hero] }, { changes, conditions: [] });
    expect([next.self, ...next.targets].map(({ system }) => system.health)).toEqual(
      Array(2).fill({ value: 9, max: 4 }),
    );
    expect(hero.system.health.value).toBe(1);
  });
});
