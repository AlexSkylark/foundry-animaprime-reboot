import { describe, expect, it } from "vitest";
import { runScript } from "../../src/scripting/interpret.mjs";
import { holds } from "../../src/scripting/questions.mjs";
import { LIMITS } from "../../src/scripting/registry.mjs";
import { validateScript } from "../../src/scripting/validate.mjs";
import * as t from "./helpers.mjs";

// What a script asks of the user of its card: one of several ways, some of a list, or an amount.

const { choose, chooseNumber, chosen, compare, condition, context, forEach, forEachUnit, has, n, need, never } = t;
const { pool, repeat, rollDice, script, stat, unit, when } = t;

const KEY = "ANIMAPRIME.Script.";
const gain = (name, amount = 1) => pool("self", "add", amount, name);
const play = (card, slot, answers, more) => runScript(card, slot, context({ fires: "", ...more, answers }));
/** Answers as a page sends them: each with the `id` of what was asked in its place, if that has the same path. */
function answered(card, slot, answers, more) {
  const known = [];
  for (const one of answers ?? []) {
    const { choice } = play(card, slot, known, more);
    const isIt = choice && JSON.stringify(one?.path) === JSON.stringify(choice.path);
    known.push(isIt ? { ...one, id: choice.id } : one);
  }
  return known;
}
const runCard = (card, slot, answers, more) => play(card, slot, answers && answered(card, slot, answers, more), more);
const run = (blocks, answers, more) =>
  runCard(script({ after: blocks }), "after", answers, { actionType: "power", ...more });
const answer = (index, value) => ({ path: ["after", index], chosen: value });
const values = ({ changes }) =>
  Object.fromEntries(changes.map(({ unit: id, path, value }) => [`${id} ${path.replace("system.", "")}`, value]));
/** Pools of the helper's unit are 3. */
const colors = { Red: [gain("strike")], Blue: [gain("charge")], Green: [gain("threat")] };
const [RED, BLUE, GREEN] = [{ "self strikeDice": 4 }, { "self chargeDice": 4 }, { "self threatDice": 4 }];

describe("choosing from a list", () => {
  it("asks first, with nothing done", () => {
    const blocks = [gain("edge"), choose(colors, { text: " Which one? " })];
    expect(run(blocks)).toMatchObject({
      ...{ status: "needsChoice", message: null, changes: [], notes: [] },
      choice: {
        ...{ index: 0, path: ["after", 1], kind: "options", text: "Which one?", options: ["Red", "Blue", "Green"] },
        ...{ least: 1, most: 1, target: null, unit: null, isWrong: false },
      },
    });
  });

  it("does what was chosen, says so on the card, and nothing of the rest", () => {
    const each = [0, 1, 2].map((i) => run([choose(colors)], [answer(0, [i])]));
    expect(each.map(values)).toMatchObject([RED, BLUE, GREEN]);
    expect(each.map(({ status, notes, asked }) => [status, notes, asked])).toEqual(
      ["Red", "Blue", "Green"].map((text) => ["done", [{ text, target: null }], 1]),
    );
  });

  it("some of them, in the order of the script", () => {
    const blocks = [choose(colors, { least: 0, most: 2 })];
    const result = run(blocks, [answer(0, [2, 0])]);
    expect(values(result)).toMatchObject({ ...RED, ...GREEN });
    expect(result.notes.map(({ text }) => text)).toEqual(["Red", "Green"]);
    expect(run(blocks, [answer(0, [])])).toMatchObject({ status: "done", changes: [], notes: [] });
  });

  it("does not ask when there is nothing to choose", () => {
    expect(values(run([choose(colors, { least: 3, most: 3 })]))).toMatchObject({ ...RED, ...BLUE, ...GREEN });
    expect(values(run([choose({ Only: [gain("strike")] })]))).toMatchObject(RED);
    expect(run([choose(colors, { least: 0, most: 0 })])).toMatchObject({ status: "done", changes: [], asked: 0 });
    // More than there are is all of them.
    expect(values(run([choose(colors, { least: 9, most: 9 })]))).toMatchObject({ ...RED, ...BLUE, ...GREEN });
  });

  it.each([
    ["nothing", []],
    ["two of them", [0, 1]],
    ["one that is not there", [3]],
    ["a number below 0", [-1]],
    ["half of one", [0.5]],
    ["one as text", ["0"]],
    ["one without a list", 0],
    ["null", null],
    ["a sparse list", Array(1)],
    ["a list with a length of its own", { length: 1, 0: 0 }],
  ])("asks again for an answer of %s", (_what, value) => {
    const result = run([choose(colors)], [answer(0, value)]);
    expect(result).toMatchObject({ status: "needsChoice", changes: [], choice: { index: 0, isWrong: true } });
  });

  it("asks again for one chosen twice", () => {
    const blocks = [choose(colors, { most: 2 })];
    expect(run(blocks, [answer(0, [1, 1])]).status).toBe("needsChoice");
  });

  it.each([null, "x", 7, [], {}, { path: "after,0", chosen: [0] }, { path: ["after", 1], chosen: [0] }])(
    "asks again for an answer that is not one to this question: %j",
    (wrong) => {
      expect(run([choose(colors)], [wrong]).status).toBe("needsChoice");
    },
  );

  it("asks one question after another, also inside what was chosen", () => {
    const blocks = [choose({ Both: [choose(colors)], None: [] }), choose(colors)];
    const inner = { path: ["after", 0, "branches", 0, "blocks", 0], chosen: [1] };
    const first = answer(0, [0]);
    expect(run(blocks, [first]).choice).toMatchObject({ index: 1, path: inner.path });
    expect(run(blocks, [first, inner]).choice).toMatchObject({ index: 2, path: ["after", 1] });
    expect(values(run(blocks, [first, inner, answer(1, [1])]))).toMatchObject({ "self chargeDice": 5 });
    // Another first answer makes the second one an answer to something else.
    expect(run(blocks, [answer(0, [1]), inner]).choice).toMatchObject({ index: 1, path: ["after", 1], isWrong: true });
  });

  it("asks for each target and each unit, and says for which", () => {
    const ask = choose({ Hurt: [pool("target", "add", 1, "threat")], Spare: [] });
    const at = { path: ["after", 0, "blocks", 0] };
    const answers = [
      { ...at, chosen: [0] },
      { ...at, chosen: [1] },
    ];
    expect(run([forEach(ask)], [answers[0]]).choice).toMatchObject({ index: 1, target: 1, unit: null });
    expect(values(run([forEach(ask)], answers))).toEqual({ "a threatDice": 4 });
    const units = [unit("self", {}, { side: "friendly" }), unit("z", {}, { side: "hostile" })];
    const result = run([forEachUnit("enemies", choose(colors))], [], { units, self: units[0] });
    expect(result.choice).toMatchObject({ target: null, unit: "z" });
  });

  it("stops where it says stop, and refuses without the target it needs", () => {
    const blocks = [choose({ Stop: [{ type: "stop" }], On: [] }), gain("strike")];
    expect(run(blocks, [answer(0, [0])])).toMatchObject({ status: "done", changes: [] });
    const both = choose({ A: [pool("target", "add", 1, "threat")], B: [condition("target", "add", "marked")] });
    const asked = (card, targets = []) =>
      runScript(script({ after: [card] }), "requirements", context({ actionType: "power", targets })).status;
    expect(asked(both)).toBe("refused");
    expect(asked(both, [unit("a")])).toBe("done");
    expect(asked({ ...both, least: 0 })).toBe("done");
    expect(asked(choose({ A: [pool("target", "add", 1, "threat")], B: [] }))).toBe("done");
  });

  it("no more often than the limit", () => {
    const blocks = [repeat(LIMITS.choices + 1, choose(colors))];
    const answers = Array(LIMITS.choices + 1).fill({ path: ["after", 0, "blocks", 0], chosen: [0] });
    expect(run(blocks, answers.slice(1))).toMatchObject({
      ...{ status: "failed", message: `${KEY}Result.tooManyChoices`, changes: [] },
    });
    expect(run([repeat(LIMITS.choices, choose(colors))], answers).status).toBe("done");
  });
});

describe("the id of a question", () => {
  const card = script({ after: [chooseNumber(0, stat("self", "charge")), gain("strike", chosen)] });
  const idOf = (more, one = card) => play(one, "after", [], { actionType: "power", card: "c", ...more }).choice.id;
  const known = idOf();

  it("is the same whenever the same is asked", () => {
    expect(idOf()).toBe(known);
    expect(idOf({ round: 7 }, structuredClone(card))).toBe(known);
  });

  it.each([
    ["card", { card: "d" }],
    ["user", { self: unit("b") }],
    ["bound", { self: unit("self", { chargeDice: 2 }) }],
  ])("is another for another %s", (_what, more) => {
    expect(idOf(more)).not.toBe(known);
  });

  it("is another for each target and each unit, and says nothing of them", () => {
    const asked = choose(colors);
    const targets = (id) => ({ targets: [unit(id)] });
    const each = script({ after: [forEach(asked)] });
    const [a, b] = [idOf(targets("a"), each), idOf(targets("b"), each)];
    expect(a).not.toBe(b);
    const members = script({ after: [forEachUnit("everyone", asked)] });
    expect(idOf({ units: [unit("y")] }, members)).not.toBe(idOf({ units: [unit("z")] }, members));
    expect(a).toMatch(/^[0-9a-z]+-[0-9a-z]+$/);
  });
});

it("a script that stops says how many answers it has used", () => {
  const blocks = [choose(colors), repeat(LIMITS.repeats + 1, gain("edge"))];
  expect(run(blocks, [answer(0, [0])])).toMatchObject({ status: "failed", asked: 1 });
});

describe("choosing an amount", () => {
  const pay = [chooseNumber(0, stat("self", "charge")), pool("self", "remove", chosen, "charge")];

  it("within what the numbers are at that moment", () => {
    expect(run(pay).choice).toMatchObject({ kind: "number", options: [], least: 0, most: 3, path: ["after", 0] });
    expect(values(run(pay, [answer(0, 2)]))).toEqual({ "self chargeDice": 1 });
    expect(run(pay, [answer(0, 0)])).toMatchObject({ status: "done", changes: [], notes: [] });
    for (const wrong of [-1, 4, 1.5, "2", [2], null, NaN])
      expect(run(pay, [answer(0, wrong)]).status).toBe("needsChoice");
    expect(run([pool("self", "remove", 2, "charge"), ...pay]).choice.most).toBe(1);
  });

  it("does not ask when there is one number only; the most counts before the least", () => {
    const poor = { self: unit("self", { chargeDice: 0 }) };
    expect(run(pay, [], poor)).toMatchObject({ status: "done", changes: [], asked: 0 });
    const take = (least, most) => values(run([chooseNumber(least, most), gain("strike", chosen)]))["self strikeDice"];
    expect([take(2, 2), take(5, 1)]).toEqual([5, 4]);
    expect(take(1, -4)).toBeUndefined();
  });

  it("the last one counts, and before any there is none", () => {
    const blocks = [gain("strike", chosen), chooseNumber(1, 3), chooseNumber(1, 3), gain("charge", chosen)];
    const result = run(blocks, [answer(1, 1), answer(2, 3)]);
    expect(values(result)).toEqual({ "self chargeDice": 6 });
    expect(result.skipped).toEqual([{ path: ["after", 0], unit: "self" }]);
  });

  it("of a number that is not there is none", () => {
    const blocks = [chooseNumber(0, stat("self", "progress")), gain("strike", chosen)];
    expect(run(blocks, [], { self: unit("self", { progressDice: undefined }) })).toMatchObject({
      ...{ status: "done", changes: [], asked: 0 },
    });
  });
});

describe("a choice and dice of the same script", () => {
  const dice = rollDice(1, 6);
  const ask = choose({ A: [], B: [] });
  const late = (blocks, slot = "after") =>
    validateScript(script({ [slot]: blocks }), { actionType: "strike", fires: "" }).map(({ path, reason }) => [
      path.join("."),
      reason.replace(`${KEY}Problem.`, ""),
    ]);

  it.each([
    ["after the dice", [dice, ask], "after.1"],
    ["after dice in a branch", [when(never, [dice]), ask], "after.1"],
    ["inside a branch", [dice, when(never, [], [chooseNumber(0, 2)])], "after.1.else.0"],
    ["in the next round of a loop", [repeat(2, ask, dice)], "after.0.blocks.0"],
    [
      "in another option that may be chosen too",
      [choose({ A: [dice], B: [ask] }, { most: 2 })],
      "after.0.branches.1.blocks.0",
    ],
  ])("is refused by validation %s", (_where, blocks, path) => {
    expect(late(blocks)).toEqual([[path, "choiceAfterDice"]]);
  });

  it.each([
    ["before the dice", [ask, dice]],
    ["in another branch than the dice", [when(never, [dice], [ask])]],
    ["before dice in what was chosen", [choose({ A: [dice], B: [] })]],
  ])("is fine %s", (_where, blocks) => {
    expect(late(blocks)).toEqual([]);
    expect(late(blocks, "before")).toEqual([]);
  });

  it("the dice of one part do not count for another", () => {
    const card = script({ before: [dice], after: [ask] });
    expect(validateScript(card, { actionType: "strike" })).toEqual([]);
    expect([holds(card.before, "asks"), holds(card.after, "asks")]).toEqual([false, true]);
    expect(holds([forEach(when(never, [], [ask]))], "asks")).toBe(true);
  });
});

it("is not for cards that fire, nor for requirements", () => {
  const blocks = [choose({ A: [] }), chooseNumber(0, 1), gain("strike", chosen)];
  const reasons = (slot, fires) => {
    const found = validateScript(script({ [slot]: blocks }), { actionType: "reaction", fires });
    return found.map(({ reason }) => reason.replace(`${KEY}Problem.`, ""));
  };
  expect(reasons("after", "struck")).toEqual(["nobodyChooses", "nobodyChooses", "nobodyChooses"]);
  expect(reasons("after", "")).toEqual([]);
  expect(new Set(reasons("requirements", ""))).toEqual(new Set(["wrongSlot"]));
});

it("the options of a choice need a name, or the question says nothing", () => {
  const problems = (...names) => {
    const branches = names.map((name) => ({ name, blocks: [] }));
    const found = validateScript(script({ after: [{ ...choose({}), branches }] }), { actionType: "power", fires: "" });
    return found.map(({ path, reason }) => [path.slice(2).join("."), reason.replace(`${KEY}Problem.`, "")]);
  };
  expect(problems("A", " B ")).toEqual([]);
  expect(problems("", "B", "  ")).toEqual([
    ["branches.0.name", "noName"],
    ["branches.2.name", "noName"],
  ]);
  // The text of the question itself may be missing.
  expect(run([choose({ A: [], B: [] }, { text: " " })]).status).toBe("needsChoice");
});

describe("a choice that is left out for lack of a target", () => {
  const none = { targets: [] };
  const lost = (blocks, answers) => run(blocks, answers, none);

  it.each([
    ["in what looks at the target first", [when(has("target", "marked"), [choose(colors)], [choose(colors)])]],
    ["for each of no targets", [forEach(choose(colors))]],
    ["in a loop as long as the target is strong", [repeat(stat("target", "strike"), choose(colors))]],
    ["with a limit of the target's", [chooseNumber(0, stat("target", "strike"))]],
  ])("asks nothing: %s", (_where, blocks) => {
    const isLoop = blocks[0].type === "forEachTarget";
    expect(lost(blocks)).toMatchObject({ status: "done", asked: 0, lacksTarget: !isLoop, changes: [], notes: [] });
  });

  it("the next question is the first one, and an answer to the lost one is none to it", () => {
    const blocks = [chooseNumber(0, stat("target", "strike")), chooseNumber(1, 2), gain("strike", chosen)];
    expect(lost(blocks, []).choice).toMatchObject({ index: 0, path: ["after", 1], isWrong: false });
    expect(lost(blocks, [answer(0, 1)]).choice).toMatchObject({ index: 0, path: ["after", 1], isWrong: true });
    expect(lost(blocks, [answer(1, 2)])).toMatchObject({ status: "done", asked: 1, lacksTarget: true });
  });

  it("leaves no number, not the one chosen before it", () => {
    const blocks = [chooseNumber(1, 3), chooseNumber(0, stat("target", "strike")), gain("strike", chosen)];
    expect(lost(blocks, [answer(0, 3)])).toMatchObject({ status: "done", asked: 1, changes: [], lacksTarget: true });
  });

  it("does of an option that was chosen what it can", () => {
    const blocks = [choose({ Both: [pool("target", "add", 1, "threat"), gain("strike")], None: [] })];
    const result = lost(blocks, [answer(0, [0])]);
    expect(values(result)).toEqual({ "self strikeDice": 4 });
    expect(result).toMatchObject({ lacksTarget: true, asked: 1, notes: [{ text: "Both" }] });
  });
});

it("a run that fails after a choice says how many answers were its own", () => {
  const blocks = [choose(colors), repeat(999, gain("strike"))];
  expect(run(blocks, [answer(0, [0])])).toMatchObject({ status: "failed", asked: 1, changes: [] });
});

describe("effects of the catalogue that ask", () => {
  const strikes = [pool("target", "remove", 2, "strike")];
  const threat = [pool("target", "add", 2, "threat")];

  it("G3 Dilemma: the harm that was picked, and only that", () => {
    const dilemma = [need(compare(t.count, "equal", n(1)))];
    const card = script({ requirements: dilemma, after: [choose({ Tribute: strikes, Wrath: threat })] });
    expect(validateScript(card, { actionType: "power", fires: "" })).toEqual([]);
    const targets = [unit("a", { strikeDice: 5, threatDice: 0 })];
    expect(values(run(card.after, [answer(0, [0])], { targets }))).toEqual({ "a strikeDice": 3 });
    expect(values(run(card.after, [answer(0, [1])], { targets }))).toEqual({ "a threatDice": 2 });
  });

  it("B2 Unload: as much charge as the user wants, up to 4, for a bonus die each", () => {
    const card = script({
      before: [
        chooseNumber(0, t.pick("smaller", n(4), stat("self", "charge"))),
        pool("self", "remove", chosen, "charge"),
        t.changeRoll("dice", chosen),
      ],
    });
    const at = (charge, answers) =>
      runCard(card, "before", answers, { actionType: "strike", self: unit("self", { chargeDice: charge }) });
    expect([at(9).choice.most, at(2).choice.most]).toEqual([4, 2]);
    const result = at(9, [{ path: ["before", 0], chosen: 3 }]);
    expect([values(result), result.dice]).toEqual([{ "self chargeDice": 6 }, [3, 3]]);
  });

  it("C6 Purge: any two of these conditions", () => {
    const lift = (id) => [condition("target", "remove", id)];
    const blocks = [
      choose({ Dazed: lift("dazed"), Hexed: lift("hexed"), Burning: lift("burning") }, { least: 0, most: 2 }),
    ];
    const targets = [unit("a", {}, { conditions: ["dazed", "hexed", "burning"] })];
    const { conditions } = run(blocks, [answer(0, [0, 2])], { targets });
    expect(conditions.map((one) => [one.condition, one.active])).toEqual([
      ["dazed", false],
      ["burning", false],
    ]);
  });
});

it("a choice may depend on what the units have", () => {
  const blocks = [when(has("target", "marked"), [choose(colors)])];
  expect(run(blocks, [], { targets: [unit("a")] }).status).toBe("done");
  expect(run(blocks, [], { targets: [unit("a", {}, { conditions: ["marked"] })] }).status).toBe("needsChoice");
});
