import { describe, expect, it } from "vitest";
import {
  ALL_TARGETS,
  migrateAchievement,
  migrateAction,
  migrateBoost,
  migrateCharacter,
  migrateManeuver,
  migrateResistance,
  migrateSkill,
  migrateStrike,
  migrateUnit,
  migrateVehicle,
} from "../../src/data/migrations.mjs";

// Shapes marked "seen" were found in a real legacy world (work/packages/WP-003-legacy-world-survey.md §2), without
// its texts. The rest are what the legacy sheets, which took numbers as free text, would also have accepted.

const gain = (r1, r2, r3, r4, r5, r6) => ({ r1, r2, r3, r4, r5, r6 });

describe("units", () => {
  it.each([
    ["0", 0], // seen
    ["-1", -1],
    ["", 0],
    ["big", 0],
    [null, 0],
  ])("power scale %j becomes %j", (powerScale, expected) => {
    expect(migrateUnit({ powerScale })).toEqual({ powerScale: expected });
  });
});

describe("characters", () => {
  it.each([
    ["2", 2], // seen
    ["3", 3],
    ["", 2],
    ["abc", 2],
    [null, 2],
  ])("focus maximum %j becomes %j", (actionDiceMax, expected) => {
    expect(migrateCharacter({ actionDiceMax })).toEqual({ actionDiceMax: expected });
  });

  it("does not take the focus maximum from the older path (seen; the owner has not decided)", () => {
    const source = { actionDiceMax: 2, dice: { actionDiceMax: "3" } };
    expect(migrateCharacter(source).actionDiceMax).toBe(2);
  });

  it.each([
    ["Glory", "glory"],
    [" self loathing ", "self-loathing"],
    ["valor", "valor"],
    ["Glory and fame", "Glory and fame"],
    ["", ""],
  ])("takes the passion %j for %j", (passion, expected) => {
    expect(migrateCharacter({ passion })).toEqual({ passion: expected });
  });

  it("repairs what every unit has too", () => {
    expect(migrateCharacter({ powerScale: "1" })).toEqual({ powerScale: 1 });
  });
});

describe("vehicles", () => {
  it.each([
    ["12", 12],
    ["", 10],
    ["full", 10],
  ])("charge maximum %j becomes %j", (chargeDiceMax, expected) => {
    expect(migrateVehicle({ chargeDiceMax, powerScale: "1" })).toEqual({ chargeDiceMax: expected, powerScale: 1 });
  });
});

describe("traits", () => {
  it("reads ratings stored as text (seen)", () => {
    expect(migrateSkill({ rating: "4" })).toEqual({ rating: 4 });
    expect(migrateResistance({ rating: "2" })).toEqual({ rating: 2 });
  });

  it("falls back to the default rating", () => {
    expect(migrateSkill({ rating: "" })).toEqual({ rating: 3 });
    expect(migrateResistance({ rating: "" })).toEqual({ rating: 1 });
  });
});

describe("every action", () => {
  it("reads a missing cost as free (seen)", () => {
    expect(migrateAction({ cost: null })).toEqual({ cost: 0 });
    expect(migrateAction({ cost: "2" })).toEqual({ cost: 2 });
  });

  it("blanks the placeholder of unfilled text fields (seen)", () => {
    expect(migrateAction({ description: "-", effect: "-", trigger: "-", key: "-" })).toEqual({
      description: "",
      effect: "",
      trigger: "",
      key: "",
    });
  });

  it("leaves text that merely contains a dash", () => {
    expect(migrateAction({ effect: "- one die" })).toEqual({ effect: "- one die" });
  });

  it.each([
    [{ aditionalEffect: "", additionalEffect: "text" }, "text"], // seen
    [{ aditionalEffect: "" }, ""], // seen
    [{ aditionalEffect: "text", additionalEffect: "" }, "text"],
    [{ aditionalEffect: "old", additionalEffect: "new" }, "new"],
  ])("merges the two spellings of the additional effect: %j", (source, expected) => {
    expect(migrateAction(source)).toEqual({ additionalEffect: expected });
  });

  it("keeps scripts verbatim", () => {
    const scripts = {
      scriptValidations: '{\n\t"script": "self.actionDice > 0"\n}',
      scriptBeforeResolve: "",
      scriptAfterResolve: "self.strikeDice += 1;",
    };
    expect(migrateAction({ ...scripts })).toEqual(scripts);
  });
});

describe("tests for a type of actor (ADR-0011)", () => {
  const script = (test) => ({ version: 1, before: [{ type: "if", branches: [{ test, blocks: [] }] }] });
  const isType = (actorType, who = "target") => ({ type: "isType", who, actorType });
  const not = (test) => ({ type: "not", test });
  const isOnSide = { type: "isOnSide", who: "target" };

  it.each([
    ["ally", isType("ally"), isOnSide],
    ["adversity", isType("adversity"), not(isOnSide)],
    ["no ally", not(isType("ally")), not(isOnSide)],
    ["no adversity", not(isType("adversity")), isOnSide],
    [
      "one of two",
      { type: "any", tests: [isType("character"), isType("ally")] },
      { type: "any", tests: [isType("character"), isOnSide] },
    ],
    ["a user", isType("adversity", "self"), isType("npc", "self")],
  ])("ask for the side where they asked for %s", (_what, before, after) => {
    const { script: now } = migrateAction({ script: script(before) });
    expect(now).toEqual(script(after));
    expect(migrateAction({ script: now }).script).toBe(now);
  });

  it("stay as they are for the other types", () => {
    for (const type of ["npc", "vehicle", "character", "goal"]) {
      const before = script(isType(type));
      expect(migrateAction({ script: before }).script).toBe(before);
    }
  });
});

describe("maneuvers", () => {
  it.each([
    [gain("0", "2", "2", "2", "2", "2"), gain(0, 2, 2, 2, 2, 2)], // seen
    [gain("fail", "fail", "1", "1", "1", "2"), gain(0, 0, 1, 1, 1, 2)], // seen
  ])("reads the gain table %j", (table, expected) => {
    expect(migrateManeuver({ gain: table })).toEqual({ gain: expected });
  });

  it("reads text that is neither strike nor charge as a fail", () => {
    expect(migrateManeuver({ gain: gain("7", "-1", "1.5", "", null, "2 charge") })).toEqual({
      gain: gain(0, 0, 0, 0, 0, 0),
    });
  });

  it("leaves a number out of range for validation to refuse", () => {
    expect(migrateManeuver({ gain: { r1: 5, r2: -1 } })).toEqual({ gain: { r1: 5, r2: -1 } });
  });

  it("touches only the faces present, as in a partial update", () => {
    expect(migrateManeuver({ gain: { r6: "2" } })).toEqual({ gain: { r6: 2 } });
  });

  it("repairs what every action has too", () => {
    expect(migrateManeuver({ cost: null })).toEqual({ cost: 0 });
  });
});

describe("strikes", () => {
  // legacy behaviour: `item.targets.length > (item.system.targets ?? 1)`, attack-roll.js:77
  it.each([
    ["All", ALL_TARGETS], // seen
    ["Todos", ALL_TARGETS],
    ["3 targets", ALL_TARGETS],
    ["1", 1], // seen
    ["4", 4], // seen
    [" 3 ", 3],
    ["2.5", 2],
    [null, 1],
  ])("reads the target limit %j as %j", (targets, expected) => {
    expect(migrateStrike({ targets })).toEqual({ targets: expected });
  });

  it("means 99 by everyone", () => {
    expect(ALL_TARGETS).toBe(99);
  });

  // The legacy refused every target here. The new limit cannot be below 1.
  it.each(["", " ", "0", "-1"])("raises the target limit %j to one", (targets) => {
    expect(migrateStrike({ targets })).toEqual({ targets: 1 });
  });

  it("reads a missing cost (seen)", () => {
    expect(migrateStrike({ cost: null })).toEqual({ cost: 0 });
  });

  // Decided by the owner, see Q11: short is the owner's own zone, long the adjacent ones and beyond.
  it.each([
    [0, "short"],
    [1, "long"],
    [2, "long"],
    [-1, "short"],
    ["0", "short"], // seen
    ["1", "long"], // seen
    [" 2 ", "long"],
    ["1-2", "long"],
    ["", "short"],
    [null, "short"],
    ["melee", "short"],
    ["short", "short"],
    ["long", "long"],
  ])("turns the range %j into %j", (range, expected) => {
    expect(migrateStrike({ range })).toEqual({ range: expected });
  });

  it("leaves a missing range, and an update operator, alone", () => {
    expect(migrateStrike({ damage: "fire" })).toEqual({ damage: "fire" });
    const operator = { operator: "delete" };
    expect(migrateStrike({ range: operator }).range).toBe(operator);
  });
});

describe.each([
  ["strikes", migrateStrike],
  ["achievements", migrateAchievement],
])("strike dice limit of %s", (_name, migrate) => {
  // legacy behaviour: `Math.min(ownerData.strikeDice, item.system.sdl)`, attack-roll.js:125, for both types
  it.each([
    ["6", 6], // seen
    ["2.5", 2],
    ["", 0],
    [null, 0],
    ["none", 0],
    ["3 dice", 0],
    ["-1", 0],
  ])("reads %j as %j", (sdl, expected) => {
    expect(migrate({ sdl })).toEqual({ sdl: expected });
  });
});

describe("achievements", () => {
  it("blanks the placeholder and reads a missing cost", () => {
    expect(migrateAchievement({ effect: "-", cost: null })).toEqual({ effect: "", cost: 0 });
  });
});

describe("boosts", () => {
  // legacy behaviour: `validActions && validActions.indexOf(this.type) >= 0`, AnimaPrimeItem.js:99-101
  it.each([
    ["strike", ["strike"]], // seen
    ["", []], // seen
    ["strike, achievement", ["strike", "achievement"]],
    ["strike;achievement", ["strike", "achievement"]],
    ["strike and power", ["strike", "power"]],
    ["strikes", ["strike"]],
    ["strike, attack", ["strike"]],
    ["Strike, achievement", ["achievement"]],
  ])("finds the action types in %j", (actionTypes, expected) => {
    expect(migrateBoost({ actionTypes })).toEqual({ actionTypes: expected });
  });

  it.each(["attack", "Strike", "any", " "])("never reads %j, which allowed nothing, as any type", (actionTypes) => {
    expect(migrateBoost({ actionTypes })).toEqual({ actionTypes });
  });

  it("repairs what every action has too", () => {
    expect(migrateBoost({ cost: null, effect: "-" })).toEqual({ cost: 0, effect: "" });
  });
});

describe("data that needs no repair", () => {
  const all = {
    migrateUnit,
    migrateCharacter,
    migrateVehicle,
    migrateSkill,
    migrateResistance,
    migrateAction,
    migrateManeuver,
    migrateStrike,
    migrateAchievement,
    migrateBoost,
  };

  it.each(Object.entries(all))("%s adds nothing to an empty partial update", (_name, migrate) => {
    expect(migrate({})).toEqual({});
  });

  it.each(Object.entries(all))("%s leaves an update operator to Foundry", (_name, migrate) => {
    const operator = Object.freeze({ replacement: 1 });
    const keys = ["powerScale", "actionDiceMax", "chargeDiceMax", "rating", "cost", "targets", "sdl", "actionTypes"];
    const source = Object.fromEntries(keys.map((key) => [key, operator]));
    expect(migrate({ ...source })).toEqual(source);
  });

  it("migrating twice changes nothing more", () => {
    const legacy = {
      targets: "All",
      sdl: "4",
      range: "0",
      cost: null,
      description: "-",
      aditionalEffect: "text",
      gain: gain("fail", "0", "1", "1", "2", "9"),
      actionTypes: "strike, boost",
      powerScale: "1",
      actionDiceMax: "x",
    };
    for (const migrate of Object.values(all)) {
      const once = migrate(structuredClone(legacy));
      expect(migrate(structuredClone(once))).toEqual(once);
    }
  });
});
