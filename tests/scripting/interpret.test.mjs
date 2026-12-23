import { describe, expect, it } from "vitest";
import { ACTOR_TYPES } from "../../src/config/constants.mjs";
import { CONDITIONS, DOT_CLEANSE_FACE } from "../../src/rules/conditions.mjs";
import { advance, runScript } from "../../src/scripting/interpret.mjs";
import { LIMITS, STATS } from "../../src/scripting/registry.mjs";
import * as t from "./helpers.mjs";

const { always, compare, condition, context, count, forEach, math, n, never, pool, repeat, script, stat, unit, when } =
  t;

const { changeRoll, faces, forEachUnit, lookAt, pick, roundNumber, total, unitCount } = t;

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
      ...{ dice: [0, 0], modifier: [0, 0], ignoredResistance: [0, 0], extraWounds: [0, 0], abilityFactor: [1, 1] },
      ...{
        notes: [],
        skipped: [],
        disarmed: [],
        raised: [],
        turns: [],
        roll: null,
        choice: null,
        asked: 0,
        lacksTarget: false,
      },
    };
    expect(after([])).toEqual(nothing);
    expect(runScript({ version: 1 }, "before", context())).toEqual(nothing);
    expect(runScript({ version: 1 }, "requirements", context({ targets: [] }))).toEqual({
      ...nothing,
      ...{ dice: [], modifier: [], ignoredResistance: [], extraWounds: [], abilityFactor: [] },
    });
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

describe("wounds", () => {
  const conditions = ["dazed", "shielded"];
  const hurt = (more) => unit("a", {}, { conditions, ...more });
  const wound = (change, amount, keep) => ({ ...pool("target", change, amount, "wounds"), ...(keep && { keep }) });

  /** One of each pool, and what every wound takes of it besides threat. */
  const full = { ...{ actionDice: 2, reroll: 1, edgeDice: 2, guardDice: 1 }, counter: { value: 4, name: "Rage" } };
  const lost = {
    ...{ "a system.strikeDice": 0, "a system.edgeDice": 0, "a system.guardDice": 0, "a system.counter.value": 0 },
  };
  const wounded = { "a system.health.value": 2 };

  it("take the unit's momentum, except what the card keeps (Q3, Q37)", () => {
    const threat = { "a system.threatDice": 0 };
    const cases = [
      [undefined, { ...wounded, ...lost, ...threat }, 2],
      ["nothing", { ...wounded, ...lost, ...threat }, 2],
      ["threat", { ...wounded, ...lost }, 2],
      ["conditions", { ...wounded, ...lost, ...threat }, 0],
      ["both", { ...wounded, ...lost }, 0],
      ["everything", wounded, 0],
    ];
    for (const [keep, changes, cleared] of cases) {
      const result = after([wound("add", 1, keep)], { targets: [unit("a", full, { conditions })] });
      expect(values(result), keep).toEqual(changes);
      expect(result.conditions, keep).toHaveLength(cleared);
    }
  });
  it("say nothing of a pool the unit does not have", () => {
    const system = { health: { value: 0, max: 2 }, threatDice: 1 };
    const bare = { id: "a", type: "adversity", system, conditions: [] };
    expect(values(after([wound("add", 1)], { targets: [bare] }))).toEqual({
      ...{ "a system.health.value": 1, "a system.threatDice": 0 },
    });
  });
  it("take what was gained before, and nothing of what comes after", () => {
    const gain = pool("target", "add", 2, "strike");
    const strike = (blocks) => values(after(blocks))["a system.strikeDice"];
    expect(strike([gain, wound("add", 1)])).toBe(0);
    expect(strike([wound("add", 1), gain])).toBe(2);
    expect(strike([gain, wound("add", 1), gain])).toBe(2);
  });
  it("are caused by setting the number higher too; healing touches nothing else", () => {
    expect(after([wound("set", 3)], { targets: [hurt()] })).toMatchObject({ conditions: [{}, {}] });
    for (const heals of [wound("remove", 1), wound("set", 0), wound("add", -1), wound("set", 1)]) {
      const result = after([heals], { targets: [hurt()] });
      expect(result.conditions).toEqual([]);
      expect(Object.keys(values(result)).filter((key) => key !== "a system.health.value")).toEqual([]);
    }
  });
  it("never pass what the unit can take, and one more on the fallen changes nothing", () => {
    expect(values(after([wound("add", 9)]))).toMatchObject({ "a system.health.value": 4 });
    const fallen = { targets: [unit("a", { health: { value: 4, max: 4 } }, { conditions })] };
    expect(after([wound("add", 1)], fallen)).toMatchObject({ changes: [], conditions: [] });
  });
  it("that are already above the maximum are never lowered by gaining more", () => {
    const over = { targets: [unit("a", { health: { value: 6, max: 4 } }, { conditions })] };
    for (const gains of [wound("add", 1), wound("set", 9), wound("remove", -1)]) {
      expect(after([gains], over)).toMatchObject({ changes: [], conditions: [] });
    }
    const down = [wound("remove", 1), wound("set", 5), wound("set", 0)];
    expect(down.map((block) => values(after([block], { ...over, raisesFallen: true })))).toEqual(
      [5, 5, 0].map((value) => ({ "a system.health.value": value })),
    );
  });
  it("of the knocked out are healed only by a card that can bring them back (Q49)", () => {
    const heals = [wound("remove", 1), wound("set", 2), wound("add", -1)];
    const full = unit("a", { health: { value: 4, max: 4 } });
    const marked = unit("a", { health: { value: 3, max: 4 } }, { isFallen: true });
    for (const target of [full, marked]) {
      for (const heal of heals) {
        const without = after([heal], { targets: [target] });
        expect(without).toMatchObject({ changes: [], raised: [], skipped: [{ unit: "a" }] });
        const result = after([heal], { targets: [target], raisesFallen: true });
        expect(result).toMatchObject({ changes: [{ unit: "a" }], raised: ["a"], skipped: [] });
      }
    }
    // Only marked, not wounded: there is nothing to heal, but it gets up.
    const unhurt = unit("a", { health: { value: 0, max: 4 } }, { isFallen: true });
    for (const heal of [wound("remove", 1), wound("set", 0)]) {
      expect(after([heal], { targets: [unhurt], raisesFallen: true })).toMatchObject({ changes: [], raised: ["a"] });
    }
    // Who stands is healed by any card, and is not raised.
    expect(after([wound("remove", 1)], { targets: [unit("a")] })).toMatchObject({ changes: [{}], raised: [] });
  });
  it("still all taken after some healing do not bring anybody back", () => {
    const over = unit("a", { health: { value: 6, max: 4 } });
    const result = after([wound("remove", 1)], { targets: [over], raisesFallen: true });
    expect(result).toMatchObject({ changes: [{ value: 5 }], raised: [] });
  });
  it("healed by such a card make the unit count again, in this script and the next", () => {
    const down = unit("a", { health: { value: 4, max: 4 } }, { side: "friendly", isFallen: true });
    const self = unit("self", {}, { side: "friendly" });
    const given = { self, targets: [down], units: [self, down], raisesFallen: true };
    const counted = pool("self", "set", unitCount("allies"), "charge");
    expect(values(after([counted], given))).toEqual({ "self system.chargeDice": 0 });
    const heal = wound("remove", 1);
    expect(values(after([heal, counted], given))["self system.chargeDice"]).toBe(1);
    const next = advance(context(given), after([heal], given));
    expect(values(after([counted], { ...given, ...next }))).toEqual({ "self system.chargeDice": 1 });
    expect(advance(context(given), after([], given)).targets[0].isFallen).toBe(true);
  });
  it("keep something only where the card can say so", () => {
    const odd = after([wound("remove", -1, "both")], { targets: [hurt()] });
    expect(odd).toEqual(after([wound("remove", -1)], { targets: [hurt()] }));
    expect(values(odd)).toEqual({ ...wounded, "a system.threatDice": 0, "a system.strikeDice": 0 });
    expect(odd.conditions).toHaveLength(2);
  });
  it("come before what later blocks add", () => {
    const blocks = [wound("add", 1), pool("target", "add", 2, "threat"), condition("target", "add", "dazed")];
    const result = after(blocks, { targets: [hurt()] });
    expect(values(result)["a system.threatDice"]).toBe(2);
    expect(result.conditions).toEqual([{ unit: "a", condition: "shielded", active: false }]);
  });
  it("a goal has none", () => {
    const goal = { id: "g", type: "goal", system: { progressDice: 1 }, conditions: ["marked"] };
    expect(after([wound("add", 1)], { targets: [goal] })).toMatchObject({ changes: [], conditions: [], skipped: [{}] });
  });
});

describe("how long a condition lasts", () => {
  const forTime = (lasts, length, id = "dazed", strength) => ({
    ...condition("self", "add", id, strength),
    ...{ lasts, ...(length !== undefined && { length: typeof length === "number" ? n(length) : length }) },
  });
  const given = (blocks, more) => {
    const result = runScript(script({ after: blocks }), "after", context({ actionType: "power", ...more }));
    expect(result.status).toBe("done");
    return result.conditions.map(({ lasts, strength }) => ({ lasts, ...(strength && { strength }) }));
  };
  const bearing = (lasting) => ({ self: unit("self", {}, { conditions: ["dazed"], lasting }) });

  it("is as many turns or rounds as the block says, one without a word, and any number may say it", () => {
    expect(given([forTime("turns")])).toEqual([{ lasts: { turns: 1 } }]);
    expect(given([forTime("rounds", stat("self", "strike"))])).toEqual([{ lasts: { rounds: 3 } }]);
    expect(given([forTime("rounds", 2, "dazed", n(4))])).toEqual([{ lasts: { rounds: 2 }, strength: 4 }]);
    expect(given([condition("self", "add", "dazed")])).toEqual([{ lasts: undefined }]);
  });

  it("leaves out the bearer's turn in progress", () => {
    const turn = { unit: "self", mark: "now" };
    expect(given([forTime("turns", 2)], { turn })).toEqual([{ lasts: { turns: 2, last: "now" } }]);
    expect(given([forTime("rounds", 2)], { turn })).toEqual([{ lasts: { rounds: 2 } }]);
    expect(given([forTime("turns", 2)], { turn: { unit: "a", mark: "now" } })).toEqual([{ lasts: { turns: 2 } }]);
  });

  it("below 1 gives nothing, and an unknown number is left out", () => {
    expect(given([forTime("turns", 0), forTime("rounds", -2)])).toEqual([]);
    const blocks = [forTime("turns", stat("self", "progress"))];
    expect(runScript(script({ after: blocks }), "after", context({ actionType: "power" })).skipped).toHaveLength(1);
  });

  it("of one that is there takes the longer, which is no change when it has it", () => {
    expect(given([forTime("turns", 1)], bearing({ dazed: { turns: 2 } }))).toEqual([]);
    expect(given([forTime("turns", 3)], bearing({ dazed: { turns: 2 } }))).toEqual([{ lasts: { turns: 3 } }]);
    expect(given([forTime("turns", 3)], bearing({}))).toEqual([]);
    expect(given([condition("self", "add", "dazed")], bearing({ dazed: { turns: 2 } }))).toEqual([
      { lasts: undefined },
    ]);
  });

  it("is not asked of one that ends by its roll", () => {
    for (const id of Object.keys(DOT_CLEANSE_FACE))
      for (const length of [undefined, 2, 0, stat("self", "progress")])
        expect(given([forTime("turns", length, id, n(4))])).toEqual([{ lasts: undefined, strength: 4 }]);
  });

  it("starts anew once the condition was gone", () => {
    const blocks = [condition("self", "remove", "dazed"), forTime("turns", 1)];
    expect(given(blocks, bearing({ dazed: { turns: 5 } }))).toEqual([{ lasts: { turns: 1 } }]);
  });

  it("goes along to what runs next", () => {
    const first = context({ actionType: "power" });
    const next = advance(first, runScript(script({ after: [forTime("turns", 2)] }), "after", first));
    expect(next.self.lasting).toEqual({ dazed: { turns: 2 } });
    expect(given([forTime("turns", 1)], next)).toEqual([]);
  });
});

describe("the strength of a condition", () => {
  const held = { self: unit("self", {}, { conditions: ["shielded", "dazed"], strengths: { shielded: 3 } }) };
  const strong = (id, amount) => condition("self", "add", id, typeof amount === "number" ? n(amount) : amount);
  const strengthOf = (id) => ({ type: "conditionStrength", who: "self", condition: id });

  it("is given, changed, and left alone without one", () => {
    const now = (block) => after([block], held).conditions;
    expect(now(strong("marked", 4))).toEqual([{ unit: "self", condition: "marked", active: true, strength: 4 }]);
    expect(now(strong("shielded", 5))).toEqual([{ unit: "self", condition: "shielded", active: true, strength: 5 }]);
    expect(now(strong("shielded", 3))).toEqual([]);
    expect(now(condition("self", "add", "shielded"))).toEqual([]);
  });
  it("behaves as missing when it is damaged", () => {
    for (const strengths of [null, undefined, "3", { shielded: null }, { shielded: "3" }, { shielded: NaN }]) {
      const self = unit("self", {}, { conditions: ["shielded"], strengths });
      expect(amountOf(strengthOf("shielded"), { self })).toBe(2);
      expect(after([strong("marked", 2)], { self }).conditions).toHaveLength(1);
      expect(advance(context({ self }), after([], { self })).self.conditions).toEqual(["shielded"]);
    }
  });
  it("is not even mentioned without one, as this is written into documents", () => {
    const { conditions } = after([condition("self", "add", "marked")]);
    expect(conditions).toStrictEqual([{ unit: "self", condition: "marked", active: true }]);
  });
  it("below 1 adds nothing, and an unknown one is skipped", () => {
    expect(after([strong("marked", 0), strong("marked", -1), strong("shielded", 0)], held).conditions).toEqual([]);
    expect(after([strong("marked", stat("self", "progress"))], held)).toMatchObject({ conditions: [], skipped: [{}] });
  });
  it("can be read: the rules' own without another, 0 without the condition, nothing for a marker", () => {
    expect(amountOf(strengthOf("shielded"), held)).toBe(3);
    expect(amountOf(strengthOf("marked"), held)).toBe(0);
    expect(amountOf(strengthOf("dazed"), held)).toBe(1);
    const marked = { self: unit("self", {}, { conditions: ["marked"] }) };
    expect(amountOf(strengthOf("marked"), marked)).toBe(null);
    const more = strong("shielded", math(strengthOf("shielded"), "add", n(1)));
    expect(after([more, more], held).conditions).toMatchObject([{ strength: 5 }]);
  });
  it("goes with the condition, back to that of the rules when added again", () => {
    const again = [condition("self", "remove", "shielded"), condition("self", "add", "shielded")];
    expect(after(again, held).conditions).toEqual([{ unit: "self", condition: "shielded", active: true }]);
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

describe("the other changes of a roll", () => {
  it("add up for each roll; the ability dice take the largest factor", () => {
    const blocks = [
      ...[changeRoll("modifier", 2), changeRoll("modifier", -3), forEach(changeRoll("ignoredResistance", count))],
      ...[changeRoll("extraWounds", 1), changeRoll("abilityFactor", 3), forEach(changeRoll("abilityFactor", 2))],
    ];
    expect(before(blocks)).toMatchObject({
      ...{ dice: [0, 0], modifier: [-1, -1], ignoredResistance: [2, 2], extraWounds: [1, 1], abilityFactor: [3, 3] },
    });
  });
  it("stay within what makes sense", () => {
    const less = ["ignoredResistance", "extraWounds", "abilityFactor"].map((what) => changeRoll(what, -5));
    expect(before(less)).toMatchObject({ ignoredResistance: [0, 0], extraWounds: [0, 0], abilityFactor: [1, 1] });
    expect(before([changeRoll("abilityFactor", 500)]).abilityFactor).toEqual([99, 99]);
  });
  it("go to the one roll of a maneuver, once for each target when inside the loop", () => {
    for (const place of [{ actionType: "maneuver" }, { actionType: "boost", boosted: "maneuver" }]) {
      expect(before([addDice(2)], place).dice).toEqual([2]);
      expect(before([addDice(2)], { ...place, targets: [] }).dice).toEqual([2]);
      expect(before([forEach(addDice(2))], place).dice).toEqual([4]);
    }
  });
});

describe("rollDice", () => {
  const roll = (dice, sides) => ({ type: "rollDice", dice, sides });
  const twice = [
    roll(n(2), n(6)),
    pool("self", "set", total, "strike"),
    roll(n(1), n(20)),
    pool("self", "set", total, "charge"),
  ];

  it("asks for one roll at a time, and changes nothing until it has them all", () => {
    expect(after(twice)).toMatchObject({
      status: "needsRoll",
      message: null,
      roll: { index: 0, dice: 2, sides: 6 },
      changes: [],
    });
    expect(after(twice, { faces: [[3, 4]] })).toMatchObject({
      status: "needsRoll",
      roll: { index: 1, dice: 1, sides: 20 },
      changes: [],
    });
    const faces = [[3, 4], [15]];
    expect(values(after(twice, { faces }))).toEqual({ "self system.strikeDice": 7, "self system.chargeDice": 15 });
    expect(after(twice, { faces })).toEqual(after(twice, { faces }));
  });
  it("asks again when the faces do not fit the dice", () => {
    for (const first of [[1], [1, 2, 3], [0, 1], [1, 7], [1.5, 1], ["1", 1], null, {}]) {
      expect(after(twice, { faces: [first, [15]] })).toMatchObject({ status: "needsRoll", roll: { index: 0 } });
    }
  });
  it("asks again when what was stored is damaged", () => {
    const hole = Array(1);
    for (const faces of [null, "3", 3, {}, ["34"], [{ length: 2 }], [[3, null]], [[[3], [4]]], hole, [Array(2)]]) {
      expect(after(twice, { faces })).toMatchObject({ status: "needsRoll", roll: { index: 0 }, changes: [] });
    }
  });
  it("rolls once for each round of a loop, and total is that of the last", () => {
    const blocks = [forEach(roll(n(1), n(6)), pool("target", "set", total, "threat"))];
    expect(values(after(blocks, { faces: [[2], [5]] }))).toEqual({
      "a system.threatDice": 2,
      "b system.threatDice": 5,
    });
  });
  it("without dice adds up to 0, and without a number or sides to nothing", () => {
    expect(values(after([roll(n(0), n(6)), pool("self", "set", total, "strike")]))).toEqual({
      "self system.strikeDice": 0,
    });
    for (const [dice, sides] of [
      [stat("self", "progress"), n(6)],
      [n(1), stat("self", "progress")],
      [n(1), n(0)],
    ]) {
      expect(after([roll(dice, sides), pool("self", "set", total, "strike")])).toMatchObject({
        status: "done",
        changes: [],
        skipped: [{}],
      });
    }
    expect(after([pool("self", "set", total, "strike")]).changes).toEqual([]);
  });
  it("has a limit of dice and of rolls", () => {
    const failed = { status: "failed", message: "ANIMAPRIME.Script.Result.tooManyDice" };
    expect(after([roll(n(99), n(6))]).status).toBe("needsRoll");
    expect(after([roll(n(100), n(6))])).toMatchObject(failed);
    const many = (times) => after([repeat(times, roll(n(1), n(6)))], { faces: Array(99).fill([1]) });
    expect(many(50).status).toBe("done");
    expect(many(51)).toMatchObject(failed);
  });
});

describe("the units in the fight", () => {
  const down = { health: { value: 4, max: 4 } };
  const self = unit("self", {}, { side: "friendly", conditions: ["marked"] });
  const units = [
    self,
    unit("ally", {}, { side: "friendly" }),
    unit("down", down, { side: "friendly" }),
    unit("a", {}, { side: "hostile", conditions: ["marked"] }),
    unit("b", {}, { side: "hostile" }),
    unit("gone", down, { side: "hostile" }),
  ];
  const fight = { self, units, targets: [units[3]] };
  const met = (group, more = {}) =>
    Object.keys(values(after([{ ...forEachUnit(group, pool("unit", "add", 1, "charge")), ...more }], fight))).map(
      (key) => key.split(" ")[0],
    );

  it("are taken by group, the user included only where it says so, the fallen never", () => {
    expect(met("enemies")).toEqual(["a", "b"]);
    expect(met("allies")).toEqual(["ally"]);
    expect(met("side")).toEqual(["self", "ally"]);
    expect(met("everyone")).toEqual(["self", "ally", "a", "b"]);
    expect(met("everyone", { condition: "marked" })).toEqual(["self", "a"]);
  });
  it("are seen from the user's side", () => {
    expect(
      values(after([forEachUnit("allies", pool("unit", "add", 1, "charge"))], { ...fight, self: units[3] })),
    ).toEqual({
      "b system.chargeDice": 4,
    });
  });
  it("can be counted, as they are at that moment", () => {
    const counted = (group, more) => amountOf({ ...unitCount(group), ...more }, fight);
    expect(["enemies", "allies", "side", "everyone"].map((group) => counted(group))).toEqual([2, 1, 2, 4]);
    expect(counted("enemies", { condition: "marked" })).toBe(1);
    const kill = [pool("target", "set", 4, "wounds"), pool("self", "set", unitCount("enemies"), "strike")];
    expect(values(after(kill, fight))["self system.strikeDice"]).toBe(1);
  });
  it("count without a number of wounds: what cannot fall has not", () => {
    const units = [{ id: "x", type: "vehicle", side: "hostile", system: {}, conditions: [] }];
    expect(amountOf(unitCount("enemies"), { self, units })).toBe(1);
  });
  it("are nobody outside a fight", () => {
    expect(amountOf(unitCount("everyone"), { units: null })).toBe(0);
    expect(amountOf(unitCount("everyone"))).toBe(0);
    expect(after([forEachUnit("everyone", pool("unit", "add", 1, "charge"))]).changes).toEqual([]);
  });
  it("are apart from the target, which keeps its meaning inside the loop", () => {
    const blocks = [
      forEach(forEachUnit("enemies", pool("target", "add", 1, "threat"), pool("unit", "add", 1, "charge"))),
    ];
    expect(values(after(blocks, fight))).toEqual({
      "a system.threatDice": 5,
      "a system.chargeDice": 4,
      "b system.chargeDice": 4,
    });
  });
  it("nest, and count as steps", () => {
    const inner = forEachUnit("allies", pool("unit", "add", 1, "charge"));
    const outer = forEachUnit("enemies", inner, pool("unit", "add", 1, "threat"));
    expect(values(after([outer], fight))).toEqual({
      ...{ "ally system.chargeDice": 5, "a system.threatDice": 4, "b system.threatDice": 4 },
    });
    expect(after([repeat(100, repeat(3, forEachUnit("everyone")))], fight).status).toBe("failed");
  });
  it("one that falls inside the loop still gets the rest of its round", () => {
    const blocks = [forEachUnit("enemies", pool("unit", "add", 9, "wounds"), pool("unit", "add", 1, "charge"))];
    expect(values(after(blocks, fight))).toMatchObject({ "a system.chargeDice": 4, "b system.chargeDice": 4 });
  });
});

describe("disarmBoost", () => {
  it("names each unit once", () => {
    const disarm = (who) => ({ type: "disarmBoost", who });
    expect(after([disarm("target"), disarm("target"), disarm("self")]).disarmed).toEqual(["a", "self"]);
  });
});

describe("transferPool", () => {
  const { transfer } = t;
  const poor = { targets: [unit("a", { strikeDice: 1 })] };

  it("moves the amount, or as much of it as the giver has", () => {
    expect(values(after([transfer("target", "self", 2, "strike")]))).toEqual({
      "a system.strikeDice": 1,
      "self system.strikeDice": 5,
    });
    expect(values(after([transfer("target", "self", 2, "strike")], poor))).toEqual({
      "a system.strikeDice": 0,
      "self system.strikeDice": 4,
    });
    expect(values(after([transfer("self", "target", 9, "threat")]))).toEqual({
      "self system.threatDice": 0,
      "a system.threatDice": 6,
    });
    const every = [forEach(transfer("target", "self", 2, "strike"))];
    const targets = [unit("a", { strikeDice: 1 }), unit("b", { strikeDice: 5 })];
    expect(values(after(every, { targets }))["self system.strikeDice"]).toBe(6);
  });
  it("moves nothing for nothing: no amount, one below 0, a giver without any, a unit to itself", () => {
    const none = { targets: [unit("a", { strikeDice: 0 })] };
    for (const amount of [0, -2]) expect(after([transfer("target", "self", amount, "strike")]).changes).toEqual([]);
    expect(after([transfer("target", "self", 2, "strike")], none).changes).toEqual([]);
    expect(after([transfer("self", "self", 2, "strike")]).changes).toEqual([]);
  });
  it("takes nothing from the giver when the other has no such number", () => {
    const goal = { targets: [{ id: "goal", type: "goal", conditions: [], system: { progressDice: 0 } }] };
    const result = after([transfer("self", "target", 2, "strike")], goal);
    expect([result.changes, result.skipped.map((each) => each.unit)]).toEqual([[], ["goal"]]);
    const back = after([transfer("target", "self", 2, "strike")], goal);
    expect([back.changes, back.skipped.map((each) => each.unit)]).toEqual([[], ["goal"]]);
  });
  it("needs a target when one of the two is it, which a card without any is refused for", () => {
    for (const block of [transfer("target", "self", 1, "strike"), transfer("self", "target", 1, "strike")])
      expect(runScript(script({ after: [block] }), "requirements", context({ targets: [] })).status).toBe("refused");
  });
});

describe("changeTurns", () => {
  const { changeTurns } = t;

  it("adds up what each unit gets and loses, and changes nothing else", () => {
    const blocks = [
      ...[changeTurns("self", "extra"), forEach(changeTurns("target", "lost", 2)), changeTurns("target", "lost")],
      changeTurns("self", "lost"),
    ];
    const result = after(blocks);
    expect(result.turns).toEqual([
      { unit: "self", extra: 1, lost: 1, more: 0 },
      { unit: "a", extra: 0, lost: 3, more: 0 },
      { unit: "b", extra: 0, lost: 2, more: 0 },
    ]);
    expect([result.changes, result.skipped]).toEqual([[], []]);
  });

  it("gives more actions to who has the turn, and to nobody else", () => {
    const blocks = [changeTurns("self", "more", 2), changeTurns("target", "more")];
    const { turns, skipped } = after(blocks, { turn: { unit: "self", mark: "now" } });
    expect(turns).toEqual([{ unit: "self", extra: 0, lost: 0, more: 2 }]);
    expect(skipped).toEqual([{ path: ["after", 1], unit: "a" }]);
    expect(after(blocks).turns).toEqual([]);
  });

  it("has nothing to give below 1", () => {
    expect(after([changeTurns("self", "extra", 0), changeTurns("self", "lost", -2)]).turns).toEqual([]);
  });

  it("leaves out a goal, and a number that is not there", () => {
    const targets = [{ ...unit("g"), type: "goal" }];
    const blocks = [changeTurns("target", "lost"), changeTurns("self", "extra", stat("self", "difficulty"))];
    const { turns, skipped } = after(blocks, { targets });
    expect([turns, skipped]).toEqual([
      [],
      [
        { path: ["after", 0], unit: "g" },
        { path: ["after", 1], unit: "self" },
      ],
    ]);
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
    const system = { chargeDice: 3, health: {}, counter: {} };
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
  it("divide, rounded down", () => {
    const by = (left, right) => amountOf({ type: "divide", left: n(left), right: n(right) });
    expect([by(7, 2), by(6, 2), by(1, 2), by(0, 2)]).toEqual([3, 3, 0, 0]);
    const below = { type: "divide", left: n(-7), right: n(2) };
    expect(amountOf(math(below, "add", n(9)))).toBe(5);
    // Nothing can be divided by 0: the number does not exist.
    expect(by(3, 0)).toBe(null);
    expect(amountOf({ type: "divide", left: stat("self", "progress"), right: n(2) })).toBe(null);
  });
  it("pick", () => {
    expect(["smaller", "larger"].map((which) => amountOf(pick(which, n(2), n(5))))).toEqual([2, 5]);
    expect(amountOf(pick("smaller", n(2), stat("self", "progress")))).toBe(null);
  });
  it("round, which is nothing outside a fight", () => {
    expect(amountOf(roundNumber, { round: 6 })).toBe(6);
    expect(amountOf(roundNumber)).toBe(null);
  });
  it("rollFaces, the dice of the roll that show a face or more", () => {
    const rolls = [{ dice: [1, 3, 6, 6, null].map((face) => ({ face })) }, { dice: [{ face: 2 }] }];
    // A die voided by resistance was never rolled.
    expect([0, 1, 3, 6, 7].map((face) => amountOf(faces(face), { rolls }))).toEqual([4, 4, 3, 2, 0]);
    expect(values(after([forEach(pool("target", "set", faces(2), "threat"))], { rolls }))).toEqual({
      ...{ "b system.threatDice": 1 },
    });
    expect(amountOf(faces(6))).toBe(null);
    expect(amountOf({ type: "rollFaces", face: stat("self", "progress") }, { rolls })).toBe(null);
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
  it("isOnSide", () => {
    const more = (side) => ({ self: unit("self", {}, { side: "hostile" }), targets: [unit("a", {}, { side })] });
    const test = { type: "isOnSide", who: "target" };
    expect(["hostile", "friendly"].map((side) => holds(test, more(side)))).toEqual([true, false]);
  });
  it("threatReads, against the defense with shielded, as it is now", () => {
    const readouts = ["guarded", "cautious", "exposed", "vulnerable", "defenseless", "fatalOpening"];
    const seen = (threatDice, more) =>
      readouts
        .filter((readout) => holds(lookAt("target", readout), { targets: [unit("a", { threatDice }, more)] }))
        .at(-1);
    expect([0, 1, 3, 4, 5, 6].map((threat) => seen(threat))).toEqual(readouts);
    expect(seen(5, { conditions: ["shielded"] })).toBe("vulnerable");
    expect(seen(5, { conditions: ["shielded"], strengths: { shielded: 5 } })).toBe("exposed");
    expect(seen(4, { conditions: ["unguarded"] })).toBe("fatalOpening");
    expect(seen(4, { conditions: ["unguarded"], strengths: { unguarded: 1 } })).toBe("defenseless");
    const blocks = [pool("target", "set", 5, "threat"), condition("target", "add", "shielded")];
    expect(after([...blocks, when(lookAt("target", "defenseless"), [note("yes")])]).notes).toEqual([]);
    const goal = { id: "g", type: "goal", system: {}, conditions: [] };
    expect(holds(lookAt("target", "guarded"), { targets: [goal] })).toBe(false);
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

  it("is refused by a requirement that needs one", () => {
    expect(require([need(has)], none)).toMatchObject({ ...noTarget, lacksTarget: false });
  });
  it("goes on after a block that finds none: that one does nothing, and the result says so", () => {
    const dice = pool("self", "add", 1, "strike");
    for (const slot of [after, before]) {
      const result = slot([onTarget, dice], none);
      expect(result).toMatchObject({ status: "done", message: null, path: null, lacksTarget: true });
      expect(values(result)).toEqual({ "self system.strikeDice": 4 });
    }
    expect(after([dice], none).lacksTarget).toBe(false);
    expect(after([onTarget]).lacksTarget).toBe(false);
  });
  it("leaves out a whole if or repeat whose test or number needs one, and only the block in it that does", () => {
    const dice = pool("self", "add", 1, "strike");
    const kept = (...blocks) => values(after(blocks, none))["self system.strikeDice"];
    expect(kept(when(has, [dice], [dice]))).toBeUndefined();
    expect(kept(repeat(stat("target", "threat"), dice))).toBeUndefined();
    expect(kept(repeat(2, onTarget, dice))).toBe(5);
    expect(kept(when(always, [onTarget, dice]), dice)).toBe(5);
  });
  it("reads no total of dice whose number needs one", () => {
    const needsTarget = { type: "rollDice", dice: stat("target", "threat"), sides: n(6) };
    const add = pool("self", "add", { type: "dice" }, "strike");
    const result = after([t.rollDice(1, 6), needsTarget, add], { ...none, faces: [[4]] });
    expect(result).toMatchObject({ status: "done", changes: [], lacksTarget: true, skipped: [{ unit: "self" }] });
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
      "a repeat divided by the number of targets": repeat({ type: "divide", left: n(4), right: count }, onTarget),
      "a branch on a division by the number of targets": when(
        { type: "compare", left: { type: "divide", left: n(4), right: count }, operator: "atMost", right: n(1) },
        [onTarget],
      ),
      "a strength that does not matter": condition("self", "remove", "dazed", stat("target", "strike")),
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
      "a repeat with a division": [repeat({ type: "divide", left: n(3), right: n(2) }, onTarget)],
      "the strength of a condition": [condition("self", "add", "dazed", stat("target", "strike"))],
      "after a loop over units": [forEachUnit("enemies"), onTarget],
      "a repeat with the smaller of two": [repeat(pick("larger", count, n(1)), onTarget)],
      "the second test of all": [when({ type: "all", tests: [always, has] }, [])],
      "the second test of any": [when({ type: "any", tests: [some, has] }, [])],
      "a test that holds whatever its open part says": [when({ type: "any", tests: [marked, always] }, [onTarget])],
      "not without targets": [when({ type: "not", test: some }, [onTarget])],
    };
    for (const [name, blocks] of Object.entries(needs)) {
      expect(refusedUpFront({ after: blocks }), name).toBe(true);
      expect(after(blocks, none), name).toMatchObject({ status: "done", lacksTarget: true });
    }
  });
  it("is let pass when only a number or a roll can tell, and never refused after that", () => {
    const marked = { type: "hasCondition", who: "self", condition: "marked" };
    const open = {
      "one way of an if": [when(marked, [onTarget])],
      "the other way": [when(marked, [], [onTarget])],
      "a later branch": [{ type: "if", branches: [marked, has].map((test) => ({ test, blocks: [] })), else: [] }],
      "a loop over units": [forEachUnit("enemies", onTarget)],
      "after a loop over units that may stop": [forEachUnit("enemies", stop), onTarget],
      "a repeat with a pool": [repeat(stat("self", "focus"), onTarget)],
      "any after an open one": [when({ type: "any", tests: [marked, has] }, [])],
      "not known": [when({ type: "not", test: { type: "all", tests: [always, marked] } }, [], [onTarget])],
    };
    for (const [name, blocks] of Object.entries(open)) expect(refusedUpFront({ after: blocks }), name).toBe(false);
    expect(after(open["the other way"], none)).toMatchObject({ status: "done", lacksTarget: true });
  });
  it("is let pass when it is a boost, whose blocks run with the next action", () => {
    expect(refusedUpFront({ before: [onTarget] }, { actionType: "boost" })).toBe(false);
    // With that action it is known.
    expect(refusedUpFront({ before: [onTarget] }, { actionType: "boost", boosted: "power" })).toBe(true);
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
  it("carries strengths and the other units along", () => {
    const given = context({ units: [unit("self"), unit("x")] });
    const blocks = [
      condition("self", "add", "shielded", n(4)),
      forEachUnit("everyone", pool("unit", "add", 1, "strike")),
    ];
    const next = advance(given, after(blocks, given));
    expect(next.self).toMatchObject({ conditions: ["shielded"], strengths: { shielded: 4 } });
    expect(next.units[0]).toEqual(next.self);
    expect(next.units[1].system.strikeDice).toBe(4);
    expect(advance(next, after([condition("self", "remove", "shielded")], next)).self).toMatchObject({
      conditions: [],
      strengths: {},
    });
    expect(advance(context(), after([])).units).toEqual([]);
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
