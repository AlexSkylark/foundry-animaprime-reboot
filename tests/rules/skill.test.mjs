import { describe, expect, it } from "vitest";
import { resolveSkillCheck, skillPoolSize } from "../../src/rules/skill.mjs";

describe("skillPoolSize", () => {
  it("rolls the rating", () => expect(skillPoolSize({ rating: 4 })).toBe(4));
  it("rolls two dice untrained", () => expect(skillPoolSize()).toBe(2));
  it("adds one die with help", () => {
    expect(skillPoolSize({ rating: 3, help: true })).toBe(4);
    expect(skillPoolSize({ help: true })).toBe(3);
  });
});

describe("resolveSkillCheck", () => {
  it("fails with no successes", () => {
    expect(resolveSkillCheck([1, 2, 2], 3)).toEqual({ successes: 0, sixes: 0, outcome: "failure" });
  });

  it("is a partial success with exactly one", () => {
    expect(resolveSkillCheck([1, 2, 3], 3).outcome).toBe("partial");
  });

  it("is a success with two or more", () => {
    expect(resolveSkillCheck([3, 4, 1], 3).outcome).toBe("success");
    expect(resolveSkillCheck([3, 4, 5, 6], 3).outcome).toBe("success");
  });

  it("is critical with three sixes", () => {
    expect(resolveSkillCheck([6, 6, 6, 1], 3)).toEqual({ successes: 3, sixes: 3, outcome: "critical" });
  });

  it("counts successes against the chosen difficulty", () => {
    expect(resolveSkillCheck([3, 4, 5], 5)).toEqual({ successes: 1, sixes: 0, outcome: "partial" });
    expect(resolveSkillCheck([5, 5, 5], 6).outcome).toBe("failure");
  });
});
