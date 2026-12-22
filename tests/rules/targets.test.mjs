import { describe, expect, it } from "vitest";
import { validateAchievementTargets, validateStrikeTargets } from "../../src/rules/targets.mjs";

// Traced through reference/legacy-v11/src/dice-rolls/attack-roll.js:32-81.

const VALID = { valid: true, reason: null };

describe("validateStrikeTargets (rules-spec §4, Targets)", () => {
  it.each([["character"], ["ally"], ["adversity"], ["vehicle"]])("accepts one %s", (type) => {
    expect(validateStrikeTargets([type])).toEqual(VALID);
  });

  it.each([
    ["characters and allies together", ["character", "ally", "character"]],
    ["adversities only", ["adversity", "adversity"]],
    ["vehicles only", ["vehicle", "vehicle"]],
  ])("accepts %s", (_, types) => {
    expect(validateStrikeTargets(types, 3)).toEqual(VALID);
  });

  it.each([
    ["character", "adversity"],
    ["ally", "vehicle"],
    ["adversity", "vehicle"],
  ])("refuses %s with %s", (...types) => {
    expect(validateStrikeTargets(types, 99)).toEqual({ valid: false, reason: "mixedSides" });
  });

  it("refuses a goal, even among units", () => {
    expect(validateStrikeTargets(["goal"])).toEqual({ valid: false, reason: "wrongType" });
    expect(validateStrikeTargets(["character", "goal"], 2)).toEqual({ valid: false, reason: "wrongType" });
  });

  it("refuses no targets", () => {
    expect(validateStrikeTargets([])).toEqual({ valid: false, reason: "none" });
  });

  it("refuses more targets than the action allows, one by default", () => {
    expect(validateStrikeTargets(["adversity", "adversity"])).toEqual({ valid: false, reason: "tooMany" });
    expect(validateStrikeTargets(Array(3).fill("adversity"), 2)).toEqual({ valid: false, reason: "tooMany" });
    expect(validateStrikeTargets(Array(3).fill("adversity"), 99)).toEqual(VALID);
  });
});

describe("validateAchievementTargets (rules-spec §5)", () => {
  it("accepts a goal", () => expect(validateAchievementTargets(["goal"])).toEqual(VALID));

  it("refuses units, even among goals", () => {
    expect(validateAchievementTargets(["character"])).toEqual({ valid: false, reason: "wrongType" });
    expect(validateAchievementTargets(["goal", "adversity"], 2)).toEqual({ valid: false, reason: "wrongType" });
  });

  it("refuses no targets", () => {
    expect(validateAchievementTargets([])).toEqual({ valid: false, reason: "none" });
  });

  it("takes one goal unless the action says otherwise", () => {
    expect(validateAchievementTargets(["goal", "goal"])).toEqual({ valid: false, reason: "tooMany" });
    expect(validateAchievementTargets(["goal", "goal"], 2)).toEqual(VALID);
  });
});
