import { describe, expect, it } from "vitest";
import { DOT_CLEANSE_FACE } from "../../src/rules/conditions.mjs";
import { BLOCKS, LIMITS, SLOTS, TESTS, VALUES } from "../../src/scripting/registry.mjs";
import { runScript } from "../../src/scripting/interpret.mjs";
import { validateScript } from "../../src/scripting/validate.mjs";
import {
  always,
  changeRoll,
  forEachUnit,
  need,
  stat,
  total,
  compare,
  context,
  forEach,
  math,
  n,
  pool,
  repeat,
  script,
  when,
} from "./helpers.mjs";

/** Problems as "path reason". */
const found = (value, options) =>
  validateScript(value, options).map(
    ({ path, reason }) => `${path.join(".")} ${reason.replace("ANIMAPRIME.Script.Problem.", "")}`,
  );
const after = (...blocks) => script({ after: blocks });
const parsed = (text) => JSON.parse(text);

const nest = (levels, wrap, core) => (levels ? wrap(nest(levels - 1, wrap, core)) : core);

describe("a valid script", () => {
  it("has no problems", () => {
    const valid = after(when(always, [forEach(pool("target", "add", math(n(1), "add", n(2)), "threat"))]));
    expect(found(valid)).toEqual([]);
  });
  it("may leave out slots and optional fields", () => {
    expect(found({ version: 1 })).toEqual([]);
    expect(found(after({ type: "if", branches: [{ test: always, blocks: [] }] }))).toEqual([]);
    expect(found(script({ requirements: [{ type: "require", test: always }] }))).toEqual([]);
  });
});

describe("what does not matter", () => {
  const given = { type: "changeCondition", who: "target", change: "add", condition: "dazed", lasts: "turns" };
  it("is no problem, whatever it holds: a time for a condition that ends by its roll", () => {
    const [wrong, unknown] = [{ length: n(5000) }, { lasts: "years", length: "x" }];
    expect(found(after({ ...given, ...wrong }))).toEqual(["after.0.length.number badNumber"]);
    expect(found(after({ ...given, ...unknown }))).toEqual(["after.0.lasts badChoice"]);
    for (const condition of Object.keys(DOT_CLEANSE_FACE))
      for (const time of [{}, { length: n(2) }, wrong, unknown])
        expect(found(after({ ...given, condition, ...time }))).toEqual([]);
  });
  it("is still a problem when nothing knows the field", () => {
    expect(found(after({ ...given, condition: "burning", until: 1 }))).toEqual(["after.0.until unknownField"]);
  });
});

describe("a damaged or hostile script", () => {
  const cyclic = forEach();
  cyclic.blocks.push(cyclic);
  const wide = forEach();
  wide.blocks = Array(50).fill(wide);
  const sparse = [];
  sparse.length = 2 ** 32 - 1;
  const manyFields = { type: "stop", ...Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`x${i}`, i])) };

  const cases = {
    nothing: [undefined, " notAScript"],
    null: [null, " notAScript"],
    text: ["self.strikeDice += 1", " notAScript"],
    "a list": [[], " notAScript"],
    "no version": [{}, "version unknownVersion"],
    "a later version": [{ ...script(), version: 2 }, "version unknownVersion"],
    "a version as text": [{ ...script(), version: "1" }, "version unknownVersion"],
    "an inherited version": [Object.create({ version: 1 }), "version unknownVersion"],
    "an unknown slot": [{ version: 1, during: [] }, "during unknownField"],
    "a __proto__ slot": [parsed('{"version":1,"__proto__":[]}'), "__proto__ unknownField"],
    "a slot that is no list": [script({ after: "stop" }), "after badShape"],
    "a null slot": [script({ after: null }), "after badShape"],
    "a block that is null": [after(null), "after.0 badShape"],
    "a block that is a list": [after([]), "after.0 badShape"],
    "a block without type": [after({}), "after.0 unknownType"],
    "an unknown block": [after({ type: "eval", code: "1" }), "after.0 unknownType"],
    "a block named like a built-in": [after({ type: "constructor" }), "after.0 unknownType"],
    "a block named __proto__": [after({ type: "__proto__" }), "after.0 unknownType"],
    "a type that is an object": [after({ type: { toString: () => "stop" } }), "after.0 unknownType"],
    "a type that is a list": [after({ type: ["stop"] }), "after.0 unknownType"],
    "an inherited type": [after(Object.create({ type: "stop" })), "after.0 unknownType"],
    "a value where a block goes": [after(n(1)), "after.0 unknownType"],
    "an unknown field": [after({ type: "stop", now: true }), "after.0.now unknownField"],
    "a __proto__ field": [after(parsed('{"type":"stop","__proto__":{"a":1}}')), "after.0.__proto__ unknownField"],
    "a missing field": [after({ type: "note" }), "after.0.text missingField"],
    "a text as number": [after(pool("self", "add", n("1"), "strike")), "after.0.amount.number badNumber"],
    "a fraction": [after(pool("self", "add", n(0.5), "strike")), "after.0.amount.number badNumber"],
    NaN: [after(pool("self", "add", n(NaN), "strike")), "after.0.amount.number badNumber"],
    infinity: [after(pool("self", "add", n(-Infinity), "strike")), "after.0.amount.number badNumber"],
    "a bare number as value": [after({ ...pool("self", "add", 1, "strike"), amount: 1 }), "after.0.amount badShape"],
    "an unknown choice": [after(pool("self", "add", 1, "defense")), "after.0.pool badChoice"],
    "a choice that is a list": [after(pool(["self"], "add", 1, "strike")), "after.0.who badChoice"],
    "a number as text": [after({ type: "note", text: 5 }), "after.0.text badText"],
    "no branches": [after({ type: "if", branches: [] }), "after.0.branches emptyList"],
    "a branch that is null": [after({ type: "if", branches: [null] }), "after.0.branches.0 badShape"],
    "a branch with a type": [
      after({ type: "if", branches: [{ type: "if", test: always, blocks: [] }] }),
      "after.0.branches.0.type unknownField",
    ],
    "no tests": [after(when({ type: "all", tests: [] }, [])), "after.0.branches.0.test.tests emptyList"],
    "a list that only looks like one": [
      after({ type: "forEachTarget", blocks: { length: 9 } }),
      "after.0.blocks badShape",
    ],
    "too many fields": [after(manyFields), "after.0 tooLarge"],
    "a list with four billion holes": [script({ after: sparse }), "tooLarge"],
    "a block inside itself": [after(cyclic), "tooDeep"],
    "a block fifty times inside itself": [after(wide), "tooLarge"],
  };

  it.each(Object.entries(cases))("is refused and changes nothing: %s", (_name, [value, problem]) => {
    const problems = found(value);
    expect(problems.some((each) => each.endsWith(problem))).toBe(true);
    expect(problems.length).toBeLessThanOrEqual(LIMITS.size + 1);
    // Refused whole, whichever slot is asked for.
    for (const slot of Object.keys(SLOTS)) {
      const result = runScript(value, slot, context());
      expect(result).toMatchObject({ status: "failed", changes: [], conditions: [], dice: [], notes: [] });
      expect(result.problems).toEqual(validateScript(value));
      expect(result.message).toBe(result.problems[0].reason);
      expect(result.path).toEqual(result.problems[0].path);
    }
  });

  it("does not run the sound part of a damaged script", () => {
    const half = script({ before: [{ type: "gone" }], after: [pool("self", "add", 1, "strike")] });
    expect(runScript(half, "after", context()).changes).toEqual([]);
  });

  it("has all its problems reported, each once", () => {
    const value = script({
      requirements: [pool("self", "add", 1, "strike")],
      after: [{ type: "gone" }, pool("nobody", "add", n(1.5), "strike"), when(always, [{ type: "note" }])],
    });
    expect(found(value)).toEqual([
      "requirements.0 wrongSlot",
      "after.0 unknownType",
      "after.1.who badChoice",
      "after.1.amount.number badNumber",
      "after.2.branches.0.blocks.0.text missingField",
    ]);
  });
});

describe("limits", () => {
  const { depth, size, number, text } = LIMITS;
  it("of a number", () => {
    for (const ok of [number, -number]) expect(found(after(repeat(ok)))).toEqual([]);
    for (const bad of [number + 1, -number - 1]) {
      expect(found(after(repeat(bad)))).toEqual(["after.0.times.number badNumber"]);
    }
  });
  it("of a text", () => {
    expect(found(after({ type: "note", text: "x".repeat(text) }))).toEqual([]);
    expect(found(after({ type: "note", text: "x".repeat(text + 1) }))).toEqual(["after.0.text textTooLong"]);
  });
  it("of depth, in blocks, tests and values alike", () => {
    const wraps = {
      blocks: (levels) => after(nest(levels - 1, (inner) => forEach(inner), { type: "stop" })),
      tests: (levels) =>
        after(
          when(
            nest(levels - 3, (test) => ({ type: "not", test }), always),
            [],
          ),
        ),
      values: (levels) => after(repeat(nest(levels - 2, (value) => math(value, "add", n(1)), n(1)))),
    };
    for (const wrap of Object.values(wraps)) {
      expect(found(wrap(depth))).toEqual([]);
      expect(found(wrap(depth + 1)).every((problem) => problem.endsWith("tooDeep"))).toBe(true);
      expect(found(wrap(depth + 1))).not.toEqual([]);
    }
  });
  it("of size", () => {
    // One is counted for the slot of each script() and one for each block.
    const slots = 3;
    const stops = (length) => after(...Array.from({ length }, () => ({ type: "stop" })));
    expect(found(stops(size - slots))).toEqual([]);
    expect(found(stops(size - slots + 1))).toEqual([`after.${size - slots} tooLarge`]);
    expect(found(stops(size * 10))).toHaveLength(1);
  });
});

describe("where a block may stand", () => {
  const roll = { type: "roll", result: "wounds" };
  const blocks = {
    require: { type: "require", test: always },
    changePool: pool("self", "add", 1, "strike"),
    addDice: { type: "addDice", amount: n(1) },
    changeCondition: { type: "changeCondition", who: "self", change: "add", condition: "marked" },
    note: { type: "note", text: "" },
    repeat: repeat(1),
    if: when(always, []),
    forEachTarget: forEach(),
    stop: { type: "stop" },
    "value roll": when(compare(roll, "more", n(0)), []),
    "test roll": when({ type: "roll", result: "hit" }, []),
  };
  const allowed = {
    requirements: ["require", "if", "forEachTarget", "stop"],
    before: ["changePool", "addDice", "changeCondition", "note", "repeat", "if", "forEachTarget", "stop"],
    after: [
      "changePool",
      "changeCondition",
      "note",
      "repeat",
      "if",
      "forEachTarget",
      "stop",
      "value roll",
      "test roll",
    ],
  };
  it.each(Object.keys(allowed))("%s", (slot) => {
    const sound = Object.keys(blocks).filter((name) => !found(script({ [slot]: [blocks[name]] })).length);
    expect(sound.sort()).toEqual(allowed[slot].sort());
    // Nesting does not get a block where it may not stand.
    const nested = Object.keys(blocks).filter((name) => !found(script({ [slot]: [forEach(blocks[name])] })).length);
    expect(nested.sort()).toEqual(allowed[slot].sort());
  });

  it("depends on the card: a slot that would never run is a problem", () => {
    const stop = [{ type: "stop" }];
    const refused = (slot) =>
      ["maneuver", "strike", "achievement", "power", "boost", "reaction", "extra"].filter(
        (actionType) => found(script({ [slot]: stop }), { actionType }).length,
      );
    expect(refused("requirements")).toEqual([]);
    expect(refused("before")).toEqual(["power", "reaction", "extra"]);
    expect(refused("after")).toEqual([]);
    expect(found(script({ before: stop }), { actionType: "power" })).toEqual(["before unusedSlot"]);
    expect(found(script(), { actionType: "power" })).toEqual([]);
  });

  it("depends on the blocks around it: the unit in question exists only inside forEachUnit", () => {
    const add = pool("unit", "add", 1, "strike");
    const wrong = "wrongUnit";
    expect(found(after(add))).toEqual([`after.0.who ${wrong}`]);
    expect(found(after(forEach(add), forEachUnit("allies"), add))).toEqual([
      `after.0.blocks.0.who ${wrong}`,
      `after.2.who ${wrong}`,
    ]);
    const amount = pool("self", "add", stat("unit", "threat"), "strike");
    expect(found(after(forEachUnit("allies", add, amount, when(always, [forEach(repeat(1, add))]))))).toEqual([]);
  });

  it("depends on the slot: dice of its own are read and boosts are lost once the action goes on", () => {
    const value = script({
      requirements: [need(compare(total, "more", n(1)))],
      before: [{ type: "disarmBoost", who: "self" }],
    });
    expect(found(value)).toEqual(["requirements.0.test.left wrongSlot", "before.0 wrongSlot"]);
  });

  it("depends on the card: only a roll with that part can be changed", () => {
    const cards = ["maneuver", "strike", "achievement", "boost"];
    const can = (what) =>
      cards.filter((actionType) => !found(script({ before: [changeRoll(what, 1)] }), { actionType }).length);
    expect(can("dice")).toEqual(cards);
    expect(can("modifier")).toEqual(["strike", "achievement", "boost"]);
    for (const what of ["ignoredResistance", "extraWounds", "abilityFactor"])
      expect(can(what)).toEqual(["strike", "boost"]);
  });

  it("depends on the card: only what its roll has can be read", () => {
    const reads = (type, result) => (actionType) =>
      !found(
        after(when(type === "test" ? { type: "roll", result } : compare({ type: "roll", result }, "more", n(0)), [])),
        { actionType },
      ).length;
    const cards = ["maneuver", "strike", "achievement", "power", "reaction", "extra"];
    // A boost may ride on any roll. What the roll does not have is not there, and makes a comparison false.
    for (const result of ["successes", "wounds", "progress", "strike", "charge"]) {
      expect(reads("value", result)("boost")).toBe(true);
    }
    expect(cards.filter(reads("value", "successes"))).toEqual(["strike", "achievement"]);
    expect(cards.filter(reads("value", "wounds"))).toEqual(["strike"]);
    expect(cards.filter(reads("value", "progress"))).toEqual(["achievement"]);
    expect(cards.filter(reads("value", "strike"))).toEqual(["maneuver"]);
    expect(cards.filter(reads("value", "charge"))).toEqual(["maneuver"]);
    expect(cards.filter(reads("test", "hit"))).toEqual(["strike"]);
    expect(cards.filter(reads("test", "completed"))).toEqual(["achievement"]);
    expect(found(after(when({ type: "roll", result: "hit" }, [])), { actionType: "power" })).toEqual([
      "after.0.branches.0.test wrongActionType",
      "after.0.branches.0.test.result wrongActionType",
    ]);
  });
});

it("checks the fields of every entry: each one missing is a problem unless optional", () => {
  const wrap = {
    blocks: (node, slot) => script({ [slot]: [node] }),
    values: (node, slot) => script({ [slot]: [when(compare(node, "more", n(0)), [])] }),
    tests: (node, slot) => script({ [slot]: [when(node, [])] }),
  };
  for (const [kind, entries] of Object.entries({ blocks: BLOCKS, values: VALUES, tests: TESTS })) {
    for (const entry of Object.values(entries)) {
      const problems = found(wrap[kind]({ type: entry.id }, entry.slots?.at(-1) ?? "after"));
      const missing = problems.map((problem) => problem.match(/\.(\w+) missingField$/)?.[1]);
      expect(missing, `${kind} ${entry.id}`).toEqual(entry.fields.filter((f) => !f.optional).map((f) => f.name));
    }
  }
});
