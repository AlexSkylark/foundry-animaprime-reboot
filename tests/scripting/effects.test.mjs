/**
 * The effects marked *small* in docs/card-effects.md, each written as a script. Ids are those of commit 6cfcba3; numbers
 * are examples. What a card says outside its script (cost, dice, use limit) is not here.
 */
import { describe, expect, it } from "vitest";
import { runScript } from "../../src/scripting/interpret.mjs";
import { validateScript } from "../../src/scripting/validate.mjs";
import * as t from "./helpers.mjs";

const { compare, condition, context, count, forEach, forEachUnit, lookAt, math, n, pick, pool, script, stat, unit } = t;
const { unitCount, when, changeRoll, rollDice, roundNumber, faces, total, need, has } = t;

const enemy = (id, system, more) => unit(id, system, { type: "adversity", side: "hostile", ...more });
const friend = (id, system, more) => unit(id, system, { type: "ally", side: "friendly", ...more });
const fallen = { health: { value: 4, max: 4 } };

/** Runs one slot of a card that must be valid for its type; asserts that it went through unless told otherwise. */
function play(actionType, slot, blocks, more = {}, status = "done") {
  const card = script({ [slot]: blocks });
  expect(validateScript(card, { actionType })).toEqual([]);
  const self = more.self ?? unit("self", {}, { side: "friendly" });
  const targets = more.targets ?? [enemy("a")];
  const result = runScript(card, slot, context({ units: [self, ...targets], ...more, actionType, self, targets }));
  expect(result.status).toBe(status);
  return result;
}
/** Changed numbers as { "unit path": value }. */
const values = ({ changes }) =>
  Object.fromEntries(changes.map(({ unit: id, path, value }) => [`${id} ${path.replace("system.", "")}`, value]));

const upTo = (most, value) => pick("smaller", n(most), value);
const hit = { type: "roll", result: "hit" };
const strikeRoll = (hits, ...dice) => [
  { hit: hits, successes: 2, wounds: +hits, dice: dice.map((face) => ({ face })) },
];

describe("small effects of the catalogue", () => {
  it("C1 Flash: dazed and weakened until the end of the target's next turn", () => {
    const blocks = ["dazed", "weakened"].map((id) => ({ ...condition("target", "add", id), lasts: "turns" }));
    const { conditions } = play("power", "after", blocks);
    expect(conditions).toEqual([
      { unit: "a", condition: "dazed", active: true, lasts: { turns: 1 } },
      { unit: "a", condition: "weakened", active: true, lasts: { turns: 1 } },
    ]);
  });

  it("A6 Second Gear: a boosted maneuver rolls 2 more dice, with or without targets", () => {
    for (const targets of [[], [enemy("a"), enemy("b")]]) {
      expect(play("boost", "before", [changeRoll("dice", 2)], { boosted: "maneuver", targets }).dice).toEqual([2]);
    }
  });

  it("B7 Opportunist: only against a target that looks vulnerable", () => {
    const blocks = [need(lookAt("target", "vulnerable"))];
    play("strike", "requirements", blocks, { targets: [enemy("a", { threatDice: 4 })] });
    play("strike", "requirements", blocks, { targets: [enemy("a", { threatDice: 3 })] }, "refused");
  });

  it("B8 Piercing: ignores resistance, counts as weakness, or adds to the modifier under a condition", () => {
    expect(play("strike", "before", [changeRoll("ignoredResistance", 99)]).ignoredResistance).toEqual([99]);
    expect(play("strike", "before", [changeRoll("abilityFactor", 2)]).abilityFactor).toEqual([2]);
    const blocks = [forEach(when(has("target", "marked"), [changeRoll("modifier", 1)]))];
    const targets = [enemy("a"), enemy("b", {}, { conditions: ["marked"] })];
    expect(play("strike", "before", blocks, { targets }).modifier).toEqual([0, 1]);
  });

  it("B9 Critical: two or more sixes daze the target", () => {
    const blocks = [when(compare(faces(6), "atLeast", n(2)), [condition("target", "add", "dazed")])];
    const dazed = [{ unit: "a", condition: "dazed", active: true }];
    expect(play("strike", "after", blocks, { rolls: strikeRoll(false, 6, 5, 6) }).conditions).toEqual(dazed);
    expect(play("strike", "after", blocks, { rolls: strikeRoll(true, 6, 5, 5) }).conditions).toEqual([]);
  });

  it("B10 Twin Wound: hitting a marked target causes 1 wound more", () => {
    // Told before the roll: after a hit the wound has already cleared the mark.
    const blocks = [forEach(when(has("target", "marked"), [changeRoll("extraWounds", 1)]))];
    const targets = [enemy("a", {}, { conditions: ["marked"] }), enemy("b")];
    expect(play("strike", "before", blocks, { targets }).extraWounds).toEqual([1, 0]);
  });

  it("C6 Exposed, now Unguarded: a condition of the rules, with a strength if the GM wants", () => {
    const [plain] = play("power", "after", [condition("target", "add", "unguarded")]).conditions;
    expect(plain).toEqual({ unit: "a", condition: "unguarded", active: true });
    const [strong] = play("power", "after", [condition("target", "add", "unguarded", n(3))]).conditions;
    expect(strong).toEqual({ unit: "a", condition: "unguarded", active: true, strength: 3 });
  });

  it("D6 Combo Counter: misses count up on the target, the finisher spends them", () => {
    const miss = [when(hit, [], [pool("target", "add", 1, "counter")])];
    const targets = [enemy("a", { counter: { value: 5 } })];
    expect(values(play("strike", "after", miss, { targets, rolls: strikeRoll(false, 1) }))).toEqual({
      "a counter.value": 6,
    });
    const finisher = [changeRoll("dice", upTo(4, stat("target", "counter"))), pool("target", "set", 0, "counter")];
    const result = play("strike", "before", finisher, { targets });
    expect(result.dice).toEqual([4]);
    expect(values(result)).toEqual({ "a counter.value": 0 });
  });

  it("D7 Open the Line and K7 Attack Support: edge dice for a friend", () => {
    const targets = [friend("a", { edgeDice: 1 })];
    expect(values(play("reaction", "after", [pool("target", "add", 2, "edge")], { targets }))).toEqual({
      "a edgeDice": 3,
    });
  });

  it("K7 Attack Support as the shipped card should have it: 1 die, for one friend", () => {
    const requirements = [
      { ...need(compare(count, "equal", n(1))), message: "This ACTION needs a single target!" },
      need({ type: "isOnSide", who: "target" }),
    ];
    const targets = [friend("f", { edgeDice: 0 })];
    play("reaction", "requirements", requirements, { targets });
    for (const wrong of [[enemy("a")], [...targets, friend("g")]]) {
      play("reaction", "requirements", requirements, { targets: wrong }, "refused");
    }
    const { changes } = play("reaction", "after", [pool("target", "add", 1, "edge")], { targets });
    expect(changes).toEqual([{ unit: "f", path: "system.edgeDice", value: 1 }]);
  });

  it("E9 Brace: guard dice for the target, or for the user without one", () => {
    const blocks = [
      when(compare(count, "equal", n(1)), [pool("target", "add", 2, "guard")], [pool("self", "add", 2, "guard")]),
    ];
    const self = unit("self", { guardDice: 0 }, { side: "friendly" });
    const targets = [friend("a", { guardDice: 1 })];
    expect(values(play("reaction", "after", blocks, { self, targets }))).toEqual({ "a guardDice": 3 });
    expect(values(play("reaction", "after", blocks, { self, targets: [] }))).toEqual({ "self guardDice": 2 });
  });

  it("E10 Break Concentration: the target loses its armed boost", () => {
    expect(play("reaction", "after", [{ type: "disarmBoost", who: "target" }]).disarmed).toEqual(["a"]);
  });

  it("F5 Blood Price: 1 wound for 4 charge, not as the last wound; the GM may keep what a wound clears", () => {
    const spare = need(compare(math(stat("self", "woundsMax"), "subtract", stat("self", "wounds")), "more", n(1)));
    const self = unit("self", {}, { conditions: ["dazed"] });
    play("power", "requirements", [spare], { self });
    play("power", "requirements", [spare], { self: unit("self", { health: { value: 3, max: 4 } }) }, "refused");
    const pay = (keep) => [{ ...pool("self", "add", 1, "wounds"), ...keep }, pool("self", "add", 4, "charge")];
    const paid = { "self health.value": 2, "self chargeDice": 7 };
    const full = play("power", "after", pay(), { self });
    expect(values(full)).toEqual({ ...paid, "self threatDice": 0, "self strikeDice": 0 });
    expect(full.conditions).toHaveLength(1);
    const both = play("power", "after", pay({ keep: "both" }), { self });
    expect(values(both)).toEqual({ ...paid, "self strikeDice": 0 });
    expect(both.conditions).toEqual([]);
    expect(values(play("power", "after", pay({ keep: "everything" }), { self }))).toEqual(paid);
  });

  it("F6 Gambler's Die: one roll decides between three results", () => {
    const blocks = [
      rollDice(1, 6),
      {
        type: "if",
        branches: [
          { test: compare(total, "atMost", n(2)), blocks: [pool("self", "set", 0, "strike")] },
          { test: compare(total, "atMost", n(5)), blocks: [pool("self", "add", 2, "strike")] },
        ],
        else: [pool("self", "add", 4, "strike")],
      },
    ];
    expect(play("extra", "after", blocks, {}, "needsRoll").roll).toEqual({ index: 0, dice: 1, sides: 6 });
    const strikeAfter = (face) => values(play("extra", "after", blocks, { faces: [[face]] }))["self strikeDice"];
    expect([1, 2, 3, 5, 6].map(strikeAfter)).toEqual([0, 0, 5, 5, 7]);
  });

  it("G6 Underdog: a die for each enemy beyond the number of friends, up to 3", () => {
    const more = math(unitCount("enemies"), "subtract", unitCount("allies"));
    const blocks = [changeRoll("dice", upTo(3, pick("larger", n(0), more)))];
    const foes = ["a", "b", "c", "d", "e"].map((id) => enemy(id));
    const dice = (units) => play("strike", "before", blocks, { units }).dice;
    expect(dice(foes)).toEqual([3]);
    expect(dice([...foes.slice(0, 3), friend("f"), friend("g", fallen)])).toEqual([2]);
    expect(dice([foes[0], friend("f"), friend("g")])).toEqual([0]);
  });

  it("G7 Grit Your Teeth / Back on Your Feet: heals 1 wound and touches nothing else", () => {
    const self = unit("self", {}, { conditions: ["dazed"] });
    const result = play("power", "after", [pool("self", "remove", 1, "wounds")], { self });
    expect(values(result)).toEqual({ "self health.value": 0 });
    expect(result.conditions).toEqual([]);
    const targets = [friend("a", fallen)];
    const heal = (more) => play("power", "after", [pool("target", "remove", 1, "wounds")], { targets, ...more });
    expect(values(heal())).toEqual({});
    expect(values(heal({ raisesFallen: true }))).toEqual({ "a health.value": 3 });
  });

  it("H3 Rising Tempo: a die for each round after the first, up to 3", () => {
    const blocks = [changeRoll("dice", upTo(3, math(roundNumber, "subtract", n(1))))];
    expect([1, 2, 4, 9].map((round) => play("strike", "before", blocks, { round }).dice[0])).toEqual([0, 1, 3, 3]);
    expect(play("strike", "before", blocks).dice).toEqual([0]);
  });

  it("H4 Enrage Timer: stronger from round 5 on (its second target is left out)", () => {
    const blocks = [when(compare(roundNumber, "atLeast", n(5)), [changeRoll("dice", 2)])];
    expect([4, 5].map((round) => play("strike", "before", blocks, { round }).dice[0])).toEqual([0, 2]);
  });

  it("H5 Building Rage: one card fills the user's counter, another spends it", () => {
    const self = unit("self", { counter: { value: 3 } }, { side: "friendly" });
    const fill = play("maneuver", "after", [pool("self", "add", 1, "counter")], { self });
    expect(values(fill)).toEqual({ "self counter.value": 4 });
    const spend = [changeRoll("dice", upTo(4, stat("self", "counter"))), pool("self", "set", 0, "counter")];
    expect(play("strike", "before", spend, { self })).toMatchObject({ dice: [3], changes: [{ value: 0 }] });
  });

  const goal = (side) => ({
    ...{ id: "g", type: "goal", side, conditions: [] },
    system: { progressDice: 1, difficulty: 8, loomingTurns: 2 },
  });

  it("J2 Never Zero: 1 progress at least, on a goal of the user's side only", () => {
    const nothing = compare({ type: "roll", result: "progress" }, "atMost", n(0));
    const blocks = [
      when({ type: "all", tests: [{ type: "isOnSide", who: "target" }, nothing] }, [
        pool("target", "add", 1, "progress"),
      ]),
    ];
    const rolls = [{ progressDelta: 0 }];
    const on = (side) => values(play("achievement", "after", blocks, { targets: [goal(side)], rolls }));
    expect(on("friendly")).toEqual({ "g progressDice": 2 });
    expect(on("hostile")).toEqual({});
  });

  it("J5 Buy Time / Hasten: a goal's countdown gains or loses rounds", () => {
    const change = (how) =>
      values(play("power", "after", [pool("target", how, 1, "countdown")], { targets: [goal("hostile")] }));
    expect(change("add")).toEqual({ "g loomingTurns": 3 });
    expect(change("remove")).toEqual({ "g loomingTurns": 1 });
  });

  it("J6 Weak Point: completing the goal strips every enemy", () => {
    const blocks = [
      when({ type: "roll", result: "completed" }, [
        forEachUnit("enemies", condition("unit", "remove", "shielded"), condition("unit", "add", "unguarded")),
      ]),
    ];
    const units = [enemy("x", {}, { conditions: ["shielded"] }), friend("f", {}, { conditions: ["shielded"] })];
    const more = { units, targets: [goal("friendly")], rolls: [{ completed: true }] };
    expect(play("achievement", "after", blocks, more).conditions).toEqual([
      { unit: "x", condition: "unguarded", active: true },
      { unit: "x", condition: "shielded", active: false },
    ]);
  });

  it("K6 Recalibrate: 1 reroll, while holding fewer than 2", () => {
    const few = need(compare(stat("self", "rerolls"), "less", n(2)));
    const self = (reroll) => unit("self", { reroll });
    play("power", "requirements", [few], { self: self(1) });
    play("power", "requirements", [few], { self: self(2) }, "refused");
    const blocks = [pool("self", "add", 1, "rerolls")];
    expect(values(play("power", "after", blocks, { self: self(1) }))).toEqual({ "self reroll": 2 });
  });

  it("M6 Devour: the minion takes a wound, the boss heals one", () => {
    const blocks = [pool("target", "add", 1, "wounds"), pool("self", "remove", 1, "wounds")];
    expect(values(play("power", "after", blocks, { targets: [enemy("m", { threatDice: 0 })] }))).toEqual({
      "m health.value": 2,
      "m strikeDice": 0,
      "self health.value": 0,
    });
  });

  it("N3 Swarm: a die for each ally that stands, minion or not, up to 3", () => {
    const blocks = [changeRoll("dice", upTo(3, unitCount("allies")))];
    const self = enemy("self");
    const units = [self, enemy("m"), enemy("n"), enemy("o", fallen), friend("f")];
    expect(play("strike", "before", blocks, { self, units }).dice).toEqual([2]);
  });

  it("N4 Sacrificial Lunge: the minion's last wound for 3 threat", () => {
    const blocks = [pool("self", "set", stat("self", "woundsMax"), "wounds"), pool("target", "add", 3, "threat")];
    const self = enemy("self", { threatDice: 0 });
    expect(values(play("power", "after", blocks, { self }))).toEqual({
      "self health.value": 4,
      "self strikeDice": 0,
      "a threatDice": 6,
    });
  });
});

describe("riders of a strike or achievement, as boosts", () => {
  const boost = (blocks, boosted, rolls) => play("boost", "after", blocks, { boosted, rolls });

  it("B3 Rending Strike: a near miss leaves the target bleeding", () => {
    const near = {
      type: "all",
      tests: [{ type: "not", test: hit }, compare({ type: "roll", result: "successes" }, "atLeast", n(2))],
    };
    const result = boost([when(near, [condition("target", "add", "bleeding")])], "strike", strikeRoll(false, 3, 3));
    expect(result.conditions).toHaveLength(1);
  });
  it("B4 Relentless and F1 Double or Nothing: threat or dice by the result", () => {
    const blocks = [
      when(
        hit,
        [pool("target", "add", 2, "threat"), pool("self", "add", 3, "strike")],
        [pool("self", "add", 2, "threat")],
      ),
    ];
    expect(values(boost(blocks, "strike", strikeRoll(true, 6)))).toEqual({ "a threatDice": 5, "self strikeDice": 6 });
    expect(values(boost(blocks, "strike", strikeRoll(false, 1)))).toEqual({ "self threatDice": 5 });
  });
  it("B5 Chain Kill: a strike die for each target hit", () => {
    const blocks = [forEach(when(hit, [pool("self", "add", 1, "strike")]))];
    const targets = [enemy("a"), enemy("b"), enemy("c")];
    const rolls = [true, false, true].map((hits) => strikeRoll(hits)[0]);
    expect(values(play("boost", "after", blocks, { boosted: "strike", targets, rolls }))).toEqual({
      "self strikeDice": 5,
    });
  });
  it("J1 Breakthrough: dice for completing the goal; nothing after another kind of roll", () => {
    const blocks = [when({ type: "roll", result: "completed" }, [pool("self", "add", 2, "strike")])];
    expect(values(boost(blocks, "achievement", [{ completed: true }]))).toEqual({ "self strikeDice": 5 });
    expect(values(boost(blocks, "strike", strikeRoll(true, 6)))).toEqual({});
    expect(values(boost(blocks, "power"))).toEqual({});
  });
});
