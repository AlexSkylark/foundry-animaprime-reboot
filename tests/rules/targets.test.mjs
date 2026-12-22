import { describe, expect, it } from "vitest";
import { roleOf } from "../../src/rules/sides.mjs";
import { validateAchievementTargets, validateStrikeTargets } from "../../src/rules/targets.mjs";

// Traced through reference/legacy-v11/src/dice-rolls/attack-roll.js:32-81.

const VALID = { valid: true, reason: null };

const withRoles = (roles) => roles.map((role) => ({ role }));
const strikeTargets = (roles, max) => validateStrikeTargets(withRoles(roles), max);
const achievementTargets = (roles, max) => validateAchievementTargets(withRoles(roles), max);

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
