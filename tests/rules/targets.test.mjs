import { describe, expect, it } from "vitest";
import { roleOf } from "../../src/rules/sides.mjs";
import {
  hasCompletedGoal,
  isOnWrongSide,
  validateAchievementTargets,
  validateStrikeTargets,
  validateStyleTargets,
} from "../../src/rules/targets.mjs";

// Traced through reference/legacy-v11/src/dice-rolls/attack-roll.js:32-81.

const VALID = { valid: true, reason: null };

const withRoles = (roles) => roles.map((role) => ({ role, completed: false }));
const strikeTargets = (roles, max) => validateStrikeTargets(withRoles(roles), max);
const achievementTargets = (roles, max) => validateAchievementTargets(withRoles(roles), max);

describe("isOnWrongSide (owner, 2026-12-23)", () => {
  const friend = { role: "ally", side: "hostile" };
  const enemy = { role: "character", side: "friendly" };
  const goal = { role: "goal", side: "hostile" };

  it("goes by the side of the unit that acts, here a hostile one", () => {
    expect(isOnWrongSide([friend], "hostile", "friendly")).toBe(false);
    expect(isOnWrongSide([enemy], "hostile", "friendly")).toBe(true);
    expect(isOnWrongSide([enemy], "hostile", "hostile")).toBe(false);
    expect(isOnWrongSide([enemy, friend], "hostile", "hostile")).toBe(true);
  });
  it("takes everybody where the card says so or says nothing, and no goal where it names a side", () => {
    for (const side of ["any", undefined]) expect(isOnWrongSide([friend, enemy, goal], "hostile", side)).toBe(false);
    for (const side of ["friendly", "hostile"]) expect(isOnWrongSide([goal], "hostile", side)).toBe(true);
  });
  it("has nothing against no target", () => expect(isOnWrongSide([], "hostile", "hostile")).toBe(false));
});

describe("validateStrikeTargets (rules-spec §4, Targets)", () => {
  it.each([["character"], ["ally"], ["adversity"], ["vehicle"]])("accepts one %s", (type) => {
    expect(strikeTargets([type])).toEqual(VALID);
  });

  it.each([
    ["characters and allies together", ["character", "ally", "character"]],
    ["adversities only", ["adversity", "adversity"]],
    ["vehicles only", ["vehicle", "vehicle"]],
  ])("accepts %s", (_, types) => {
    expect(strikeTargets(types, 3)).toEqual(VALID);
  });

  it.each([
    ["character", "adversity"],
    ["ally", "vehicle"],
    ["adversity", "vehicle"],
  ])("refuses %s with %s", (...types) => {
    expect(strikeTargets(types, 99)).toEqual({ valid: false, reason: "mixedSides" });
  });

  it("refuses a goal, even among units", () => {
    expect(strikeTargets(["goal"])).toEqual({ valid: false, reason: "wrongType" });
    expect(strikeTargets(["character", "goal"], 2)).toEqual({ valid: false, reason: "wrongType" });
  });

  it("groups those who changed sides with their new side", () => {
    // rules-spec Q34
    const [traitor, deserter] = [{ role: roleOf("adversity", "friendly") }, { role: roleOf("ally", "hostile") }];
    expect(validateStrikeTargets([traitor, { role: "character" }, { role: "ally" }], 3)).toEqual(VALID);
    expect(validateStrikeTargets([deserter, { role: "adversity" }], 2)).toEqual(VALID);
    expect(validateStrikeTargets([traitor, { role: "adversity" }], 2).reason).toBe("mixedSides");
    expect(validateStrikeTargets([deserter, { role: "character" }], 2).reason).toBe("mixedSides");
  });

  it("refuses bare types and actors, which say nothing about the side", () => {
    expect(validateStrikeTargets(["adversity"]).reason).toBe("wrongType");
    expect(validateStrikeTargets([{ type: "adversity" }]).reason).toBe("wrongType");
  });

  it("refuses no targets", () => {
    expect(strikeTargets([])).toEqual({ valid: false, reason: "none" });
  });

  it("refuses more targets than the action allows, one by default", () => {
    expect(strikeTargets(["adversity", "adversity"])).toEqual({ valid: false, reason: "tooMany" });
    expect(strikeTargets(Array(3).fill("adversity"), 2)).toEqual({ valid: false, reason: "tooMany" });
    expect(strikeTargets(Array(3).fill("adversity"), 99)).toEqual(VALID);
  });
});

describe("validateAchievementTargets (rules-spec §5)", () => {
  it("accepts a goal", () => expect(achievementTargets(["goal"])).toEqual(VALID));

  it("refuses units, even among goals", () => {
    expect(achievementTargets(["character"])).toEqual({ valid: false, reason: "wrongType" });
    expect(achievementTargets(["goal", "adversity"], 2)).toEqual({ valid: false, reason: "wrongType" });
  });

  it("refuses no targets", () => {
    expect(achievementTargets([])).toEqual({ valid: false, reason: "none" });
  });

  it("takes one goal unless the action says otherwise", () => {
    expect(achievementTargets(["goal", "goal"])).toEqual({ valid: false, reason: "tooMany" });
    expect(achievementTargets(["goal", "goal"], 2)).toEqual(VALID);
  });
});

describe("validateStyleTargets (rules-spec §3)", () => {
  const styleTargets = (roles, style) => validateStyleTargets(withRoles(roles), style);
  const ROLES = ["character", "ally", "adversity", "vehicle", "goal"];

  it("supportive takes nobody but others (Q41)", () => {
    const itself = { role: "character", isSelf: true };
    expect(validateStyleTargets([itself], "supportive")).toEqual({ valid: false, reason: "self" });
    expect(validateStyleTargets([{ ...itself, isSelf: false }], "supportive")).toEqual(VALID);
    // The others stay as they are, whether they ask for a target or not.
    expect(validateStyleTargets([{ role: "vehicle", isSelf: true }], "cunning")).toEqual(VALID);
    expect(validateStyleTargets([itself], "aggressive")).toEqual(VALID);
  });

  it.each([
    ["cunning", ["adversity", "vehicle"]],
    ["methodical", ["goal"]],
    ["supportive", ["character", "ally", "vehicle"]],
  ])("%s takes exactly one of %j", (style, accepted) => {
    for (const role of ROLES) {
      const expected = accepted.includes(role) ? VALID : { valid: false, reason: "wrongType" };
      expect(styleTargets([role], style)).toEqual(expected);
    }
    expect(styleTargets([], style)).toEqual({ valid: false, reason: "none" });
    expect(styleTargets([accepted[0], accepted[0]], style)).toEqual({ valid: false, reason: "tooMany" });
  });

  it.each(["regular", "aggressive", "defensive", "reckless"])("%s needs none and minds none", (style) => {
    expect(styleTargets([], style)).toEqual(VALID);
    expect(styleTargets(["goal", "character"], style)).toEqual(VALID);
  });
});

describe("a completed goal (decided by the owner, see Q5)", () => {
  const open = { role: "goal", completed: false };
  const done = { role: "goal", completed: true };

  it("is refused by achievements and by the methodical style", () => {
    const refused = { valid: false, reason: "completed" };
    expect(validateAchievementTargets([done])).toEqual(refused);
    expect(validateAchievementTargets([open, done], 2)).toEqual(refused);
    expect(validateStyleTargets([done], "methodical")).toEqual(refused);
  });

  it("is found among the targets of any other action", () => {
    expect(hasCompletedGoal([{ role: "character" }, open])).toBe(false);
    expect(hasCompletedGoal([{ role: "character" }, open, done])).toBe(true);
    expect(hasCompletedGoal([])).toBe(false);
  });

  it("is never taken for an open one because the caller did not say", () => {
    expect(() => validateAchievementTargets([{ role: "goal" }])).toThrow("completed");
    expect(() => validateStyleTargets([{ role: "goal" }], "methodical")).toThrow("completed");
  });
});
