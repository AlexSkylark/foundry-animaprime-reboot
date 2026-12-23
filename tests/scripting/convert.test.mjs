import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { convertLegacyScripts } from "../../src/scripting/convert.mjs";
import { advance, runScript } from "../../src/scripting/interpret.mjs";
import { validateScript } from "../../src/scripting/validate.mjs";
import { compare, condition, context, count, forEach, n, pool, script, stat, unit } from "./helpers.mjs";

const need = (test, message) => ({ type: "require", test, message });

/** The nine forms found in a real world (WP-003 §4), as they were stored. */
const S1 =
  '{\n\t"script": "targets.length == 1",\n\t"message": "This ACTION needs a single target!"\n},\n{\n\t"script": "self.actionDice > 0",\n\t"message": "Not enough FOCUS dice to use this ACTION."\n}';
const S2 = 'self.actionDice -= 1;\naddCondition(targets[0], "supported");';
const S3 =
  '{\n\t"script": "self.actionDice < self.actionDiceMax",\n\t"message": "Your Focus pool is already at full!"\n}';
const S4 = "self.actionDice = self.actionDiceMax;";
const S5 = "for (let target of targets)\n\tdialogOptions.push( { bonusDice: 2 } );";
const S6 = "self.strikeDice += 1;";
const S7 = "target.threatDice += 1;";
const S8 = "self.strikeDice += 1;";
const S9 = "target.strikeDice -= 1;";

const convert = (type, { validations, before, after } = {}) =>
  convertLegacyScripts({
    type,
    scriptValidations: validations ?? "",
    scriptBeforeResolve: before ?? "",
    scriptAfterResolve: after ?? "",
  });
const values = ({ changes }) =>
  Object.fromEntries(changes.map(({ unit: id, path, value }) => [`${id} ${path}`, value]));
const run = (type, texts, slot, more) =>
  runScript(convert(type, texts).script, slot, context({ actionType: type, ...more }));

describe("the nine surveyed forms", () => {
  it("S1 and S2, Tactical Assist: one target, and a focus die for its support", () => {
    const { script: result, unconverted, dropped } = convert("reaction", { validations: S1, after: S2 });
    expect({ unconverted, dropped }).toEqual({ unconverted: [], dropped: [] });
    expect(result).toEqual(
      script({
        requirements: [
          need(compare(count, "equal", n(1)), "This ACTION needs a single target!"),
          need(compare(stat("self", "focus"), "more", n(0)), "Not enough FOCUS dice to use this ACTION."),
        ],
        after: [pool("self", "remove", 1, "focus"), condition("target", "add", "supported")],
      }),
    );
    const card = { validations: S1, after: S2 };
    const one = { targets: [unit("a")] };
    expect(run("reaction", card, "requirements", one).status).toBe("done");
    expect(run("reaction", card, "requirements").message).toBe("This ACTION needs a single target!");
    expect(run("reaction", card, "requirements", { targets: [] }).message).toBe("This ACTION needs a single target!");
    const broke = { ...one, self: unit("self", { actionDice: 0 }) };
    expect(run("reaction", card, "requirements", broke).message).toBe("Not enough FOCUS dice to use this ACTION.");
    // An adversity has no focus: undefined > 0 was false.
    const adversity = { ...one, self: { id: "x", type: "adversity", system: {}, conditions: [] } };
    expect(run("reaction", card, "requirements", adversity).status).toBe("refused");

    const done = run("reaction", card, "after", one);
    expect(values(done)).toEqual({ "self system.actionDice": 0 });
    expect(done.conditions).toEqual([{ unit: "a", condition: "supported", active: true }]);
    // addCondition did nothing to a unit already under it.
    const held = { targets: [unit("a", {}, { conditions: ["supported"] })] };
    expect(run("reaction", card, "after", held).conditions).toEqual([]);
  });

  it("S3 and S4, Focus Mind: focus up to its maximum, unless it is full", () => {
    const card = { validations: S3, after: S4 };
    const test = compare(stat("self", "focus"), "less", stat("self", "focusMax"));
    expect(convert("power", card).script).toEqual(
      script({
        requirements: [need(test, "Your Focus pool is already at full!")],
        after: [pool("self", "set", stat("self", "focusMax"), "focus")],
      }),
    );
    expect(run("power", card, "requirements", { targets: [] }).status).toBe("done");
    expect(values(run("power", card, "after"))).toEqual({ "self system.actionDice": 2 });
    const full = { self: unit("self", { actionDice: 2 }) };
    expect(run("power", card, "requirements", full).message).toBe("Your Focus pool is already at full!");
  });

  it("S5, Power Strike: two bonus dice against each target of the next action", () => {
    expect(convert("boost", { before: S5 }).script).toEqual(
      script({ before: [forEach({ type: "addDice", amount: n(2) })] }),
    );
    expect(run("boost", { before: S5 }, "requirements", { targets: [] }).status).toBe("done");
    expect(run("boost", { before: S5 }, "before")).toMatchObject({ dice: [2, 2], changes: [], conditions: [] });
  });

  it("S6: a strike die after the maneuver, on top of what it gained", () => {
    const [self] = [unit("self", { strikeDice: 5 })];
    expect(values(run("maneuver", { after: S6 }, "after", { self, targets: [] }))).toEqual({
      "self system.strikeDice": 6,
    });
  });

  it("S7: a threat for the first target; without one the card is refused (the legacy threw an error)", () => {
    expect(values(run("maneuver", { after: S7 }, "after"))).toEqual({ "a system.threatDice": 4 });
    expect(run("maneuver", { after: S7 }, "requirements", { targets: [] })).toMatchObject({
      ...{ status: "refused", message: "ANIMAPRIME.Script.Result.noTarget" },
    });
  });

  it("S8: a strike die before the achievement, there to be used in it", () => {
    const given = context({ actionType: "achievement", self: unit("self", { strikeDice: 0 }) });
    const { script: result } = convert("achievement", { before: S8 });
    expect(result).toEqual(script({ before: [pool("self", "add", 1, "strike")] }));
    expect(advance(given, runScript(result, "before", given)).self.system.strikeDice).toBe(1);
  });

  it("S9: one strike die less, not two, because the first half never ran on an extra", () => {
    const { script: result, dropped } = convert("extra", { before: S9, after: S9 });
    expect(result).toEqual(script({ after: [pool("target", "remove", 1, "strike")] }));
    expect(dropped).toEqual([{ slot: "before", text: S9 }]);
    expect(values(run("extra", { before: S9, after: S9 }, "after"))).toEqual({ "a system.strikeDice": 2 });
    const none = { targets: [unit("a", { strikeDice: 0 })] };
    expect(run("extra", { after: S9 }, "after", none).changes).toEqual([]);
    expect(run("extra", { after: S9 }, "requirements", { targets: [] }).status).toBe("refused");
  });
});

describe("which scripts ran", () => {
  it("before the roll only on strikes and achievements, and a boost's with those", () => {
    for (const type of ["maneuver", "power", "reaction", "extra"]) {
      expect(convert(type, { before: S6 })).toEqual({
        ...{ script: script(), unconverted: [], dropped: [{ slot: "before", text: S6 }] },
      });
    }
    for (const type of ["strike", "achievement", "boost"]) expect(convert(type, { before: S6 }).dropped).toEqual([]);
  });
  it("after it on all but boosts", () => {
    for (const type of ["maneuver", "strike", "achievement", "power", "reaction", "extra"]) {
      expect(convert(type, { after: S6 }).script.after).toHaveLength(1);
    }
    expect(convert("boost", { after: "anything();" })).toEqual({
      ...{ script: script(), unconverted: [], dropped: [{ slot: "after", text: "anything();" }] },
    });
  });
  it("and the validations on all", () => {
    for (const type of ["maneuver", "strike", "achievement", "power", "boost", "reaction", "extra"]) {
      expect(convert(type, { validations: S3 }).script.requirements).toHaveLength(1);
    }
  });
});

describe("the same with other words", () => {
  it.each([
    ["self.strikeDice+=3", pool("self", "add", 3, "strike")],
    ["self\n.strikeDice\n+=\n3", pool("self", "add", 3, "strike")],
    ["targets[0].chargeDice -= 2;", pool("target", "remove", 2, "charge")],
    ["target.progressDice = 0;", pool("target", "set", 0, "progress")],
    ["self.strikeDice += target.threatDice;", pool("self", "add", stat("target", "threat"), "strike")],
    ["addCondition(target, 'marked')", condition("target", "add", "marked")],
  ])("%s", (after, block) => {
    expect(convert("power", { after }).script).toEqual(script({ after: [block] }));
  });
  it("takes a new line for a semicolon, as JavaScript does", () => {
    const after =
      'self.strikeDice += 1\r\n\r\naddCondition(target, "marked")\nself.chargeDice -= 1;self.threatDice += 1\n';
    expect(convert("power", { after }).script.after).toHaveLength(4);
  });
  it.each([
    ["targets.length === 2", compare(count, "equal", n(2))],
    ["targets.length != 0", compare(count, "notEqual", n(0))],
    ["targets.length >= 1", compare(count, "atLeast", n(1))],
    ["targets.length<=3", compare(count, "atMost", n(3))],
    ["self.strikeDice == 0", compare(stat("self", "strike"), "equal", n(0))],
    ["targets[0].threatDice > self.threatDice", compare(stat("target", "threat"), "more", stat("self", "threat"))],
  ])("%s", (text, test) => {
    const validations = JSON.stringify({ script: text, message: "No." });
    expect(convert("power", { validations }).script.requirements).toEqual([need(test, "No.")]);
  });
});

describe("anything else is reported, never guessed", () => {
  it.each([
    // Near misses of S2.
    'addCondition(self, "supported");',
    'addCondition(targets[1], "supported");',
    'addCondition(targets, "supported");',
    'addCondition(target, "Supported");',
    'addCondition(target, "blessed");',
    "addCondition(target, supported);",
    "addCondition(target, `supported`);",
    'addCondition(target, "supported", 2);',
    'await addCondition(target, "supported");',
    'removeCondition(target, "supported");',
    'addCondition(target "supported");',
    // Of S4.
    "self.actionDiceMax = 3;",
    "self.actionDice = self.actionDiceMax - 1;",
    "self.actionDice = Math.max(1, self.actionDice);",
    // Of S5, which does nothing after the roll.
    S5,
    "for (let target of targets) target.threatDice += 1;",
    // Of S6 to S9.
    "self.strikeDice += -1;",
    "self.strikeDice += 1.5;",
    "self.strikeDice += 1e3;",
    "self.strikeDice += 010;",
    "self.strikeDice += 1_0;",
    "self.strikeDice += 0x1;",
    "self.strikeDice += '1';",
    "self.strikeDice += 1000;",
    "self.strikeDice += 1 + 1;",
    "self.strikeDice += 1\n- 1;",
    "self.strikeDice += 1 self.chargeDice += 1;",
    "self.strikeDice += 1, self.chargeDice += 1;",
    "self.strikeDice *= 2;",
    "self.strikeDice =+ 1;",
    "self.strikeDice++;",
    "self.strikeDice == 1;",
    "self.strikeDice += 1; // bonus",
    "self.strikeDice += 1;\nself.strikeDie += 1;",
    "self.strikedice += 1;",
    "self.health.value += 1;",
    "self.defense += 1;",
    'self["strikeDice"] += 1;',
    "self.strikeDice constructor 1;",
    "self.constructor = 1;",
    "self.__proto__ = 1;",
    "target.id = 1;",
    "targets[1].threatDice += 1;",
    "targets[0]?.threatDice += 1;",
    "target.threatDice.value += 1;",
    "selfé.strikeDice += 1;",
    "owner.strikeDice += 1;",
    "action.cost = 0;",
    "if (targets.length) self.strikeDice += 1;",
    "if (checkCondition(target, 'marked')) target.threatDice += 1;",
    "{ self.strikeDice += 1; }",
    "return;",
    ";",
    "game.actors.forEach((a) => a.delete());",
    "text that is no script",
  ])("after the roll: %s", (after) => {
    const result = convert("power", { validations: S3, after });
    expect(result.script).toBe(null);
    expect(result.unconverted).toHaveLength(1);
    expect(result.unconverted[0].slot).toBe("after");
    expect(after.trim().endsWith(result.unconverted[0].text)).toBe(true);
    expect(result.unconverted[0].text).not.toBe("");
  });

  it.each([
    "dialogOptions.push({ bonusDice: 2 });",
    "for (let target of targets) dialogOptions.push({ bonusDice: -2 });",
    "for (let target of targets) dialogOptions.push({ strikeDice: 2 });",
    "for (let target of targets) dialogOptions.push({ bonusDice: 2, rollModifier: 1 });",
    "for (let target of targets) dialogOptions.push({ bonusDice: 2 }, { bonusDice: 2 });",
    "for (let target in targets) dialogOptions.push({ bonusDice: 2 });",
    "for (let other of targets) dialogOptions.push({ bonusDice: 2 });",
    // More than the interpreter gives.
    "for (let target of targets) dialogOptions.push({ bonusDice: 100 });",
    // Before the roll only a GM's client wrote to the targets.
    "target.threatDice += 1;",
    'addCondition(target, "marked");',
    // The second loop added nothing: its entries stood after those of all the targets.
    `${S5}\n${S5}`,
  ])("before the roll: %s", (before) => {
    expect(convert("boost", { before })).toMatchObject({ script: null, unconverted: [{ slot: "before" }] });
  });

  const entry = (text, more) => JSON.stringify({ script: text, message: "No.", ...more });
  it.each([
    "targets.length == 1",
    `[${entry("targets.length == 1")}]`,
    `${entry("targets.length == 1")},`,
    `${entry("targets.length == 1")} ${entry("targets.length == 1")}`,
    "{ script: 'targets.length == 1', message: 'No.' }",
    "null",
    "1",
    '{ "script": "targets.length == 1" }',
    '{ "script": "targets.length == 1", "message": 5 }',
    entry("targets.length == 1", { type: "warning" }),
    entry("targets.length = 1"),
    entry("targets.length"),
    entry("targets.length == 1;"),
    entry("targets.length == 1 && self.actionDice > 0"),
    entry("targets.length == targets.length"),
    entry("targets.length == -1"),
    entry("targets.size == 1"),
    entry("1 == targets.length"),
    entry("!targets.length"),
    entry("true"),
    entry(""),
    entry("target.threatDice > 0"),
    entry("self.health.value > 0"),
    entry("self.actionDice > 0.5"),
    entry("self.actionDice constructor 0"),
    entry("checkCondition(self, 'marked')"),
    // On a unit without focus these held in JavaScript and would not here.
    entry("self.actionDice != 0"),
    entry("self.actionDice == self.actionDiceMax"),
    // Too long to store.
    entry("targets.length == 1", { message: "x".repeat(501) }),
  ])("requirements: %s", (validations) => {
    expect(convert("power", { validations, after: S4 })).toEqual({
      ...{ script: null, unconverted: [{ slot: "requirements", text: validations }], dropped: [] },
    });
  });

  it("still reads the target before the roll, and gives up to 99 dice", () => {
    const before =
      "self.strikeDice += target.threatDice;\nfor (let target of targets) dialogOptions.push({ bonusDice: 99 });";
    expect(convert("strike", { before }).script.before).toEqual([
      pool("self", "add", stat("target", "threat"), "strike"),
      forEach({ type: "addDice", amount: n(99) }),
    ]);
  });
  it("reads no further than a script may be long", () => {
    const after = Array.from({ length: 100_000 }, (_, i) => `self.strikeDice += ${i % 9};`).join("\n");
    const [{ text }] = convert("power", { after }).unconverted;
    expect(after.length - text.length).toBe("self.strikeDice += 0;\n".length * 200);
  });
  it("reports from where it stopped understanding", () => {
    const after = `${S6}\n  self.strikeDice *= 2;\n${S6}`;
    expect(convert("power", { after }).unconverted).toEqual([{ slot: "after", text: `self.strikeDice *= 2;\n${S6}` }]);
  });
  it("reports every slot, and a script too big for the limits", () => {
    const both = convert("strike", { validations: "?", before: "?", after: "?" });
    expect(both.unconverted.map(({ slot }) => slot)).toEqual(["requirements", "before", "after"]);
    const after = Array(150).fill(S6).join("\n");
    expect(convert("power", { after })).toMatchObject({ script: null, unconverted: [{ slot: "after", text: after }] });
  });
});

describe("the card", () => {
  it("without scripts gives an empty one", () => {
    const empty = { script: script(), unconverted: [], dropped: [] };
    expect(convertLegacyScripts({ type: "strike" })).toEqual(empty);
    expect(convert("strike", { validations: " \n\t", before: "\n", after: " " })).toEqual(empty);
    expect(convertLegacyScripts({ type: "strike", scriptValidations: null })).toEqual(empty);
  });
  it("has to be an action", () => {
    expect(() => convertLegacyScripts({ type: "skill" })).toThrow('"skill" is not an action card');
  });
  it("always converts to a valid script for its type", () => {
    const card = { validations: S1, before: `${S5}\n${S8}`, after: `${S2}\n${S4}\n${S7}` };
    for (const type of ["maneuver", "strike", "achievement", "power", "boost", "reaction", "extra"]) {
      expect(validateScript(convert(type, card).script, { actionType: type })).toEqual([]);
    }
  });
});

/** The scripts of the legacy system's own cards, as they were stored. The cards now hold what they are converted to. */
const SHIPPED = {
  "focus-mind": {
    scriptValidations:
      '{\n\t"script": "self.actionDice < self.actionDiceMax",\n\t"message": "Your Focus pool is already at full!"\n}',
    scriptAfterResolve: "self.actionDice = self.actionDiceMax;",
  },
  "tactical-assist": {
    scriptValidations:
      '{\n\t"script": "targets.length == 1",\n\t"message": "This ACTION needs a single target!"\n},\n{\n\t"script": "self.actionDice > 0",\n\t"message": "Not enough FOCUS dice to use this ACTION."\n}',
    scriptAfterResolve: 'self.actionDice -= 1;\naddCondition(targets[0], "supported");',
  },
  "power-strike": {
    scriptBeforeResolve: "for (let target of targets)\n\tdialogOptions.push( { bonusDice: 2 } );",
  },
};
it.each(Object.entries(SHIPPED))("the shipped card %s holds what its old script is converted to", (file, texts) => {
  const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  const { name, type, system } = read(`../../packs-src/basic-actions/${file}.json`);
  const { script: result, unconverted, dropped } = convertLegacyScripts({ type, ...texts });
  expect({ unconverted, dropped }).toEqual({ unconverted: [], dropped: [] });
  expect(system.script).toEqual(result);
  expect(result).toEqual(read("saved-v1.json").find((card) => card.name === name).script);
});
