import { describe, expect, it } from "vitest";
import { goalAfterAchievement, loomingAfterRound } from "../../src/rules/goals.mjs";
import { achievementPool, resolveAchievement } from "../../src/rules/strike.mjs";

/** An achievement with 2 ability dice that both succeed. */
const achieve = (options) =>
  resolveAchievement({ pool: achievementPool({ abilityDice: 2, ...options }), faces: [3, 3], ...options });

describe("goalAfterAchievement (rules-spec §5)", () => {
  const goal = { progressDice: 4, repeatable: false, completions: 0 };

  it("adds the progress of a goal that is not completed yet", () => {
    const outcome = achieve({ difficulty: 3 });
    expect(goalAfterAchievement(goal, outcome)).toEqual({ progressDice: 6 });
    expect(goalAfterAchievement({ ...goal, repeatable: true }, outcome)).toEqual({ progressDice: 6 });
  });

  it("completes a one-time goal for good, its progress back at 0", () => {
    // Decided by the owner, see Q5
    expect(goalAfterAchievement(goal, achieve({ difficulty: 2 }))).toEqual({ progressDice: 0, completed: true });
  });

  it("leaves a repeatable goal open and counts the completion", () => {
    // Decided by the owner, see Q5
    const repeatable = { ...goal, repeatable: true, completions: 2 };
    expect(goalAfterAchievement(repeatable, achieve({ difficulty: 2 }))).toEqual({ progressDice: 0, completions: 3 });
  });

  it("takes away what hampering takes, down to zero, and completes nothing", () => {
    const hampered = achieve({ difficulty: 1, hampering: true });
    expect(goalAfterAchievement(goal, hampered)).toEqual({ progressDice: 2 });
    expect(goalAfterAchievement({ ...goal, progressDice: 1 }, hampered)).toEqual({ progressDice: 0 });
  });
});

describe("loomingAfterRound (rules-spec §8)", () => {
  it("counts down and says when time is up, once", () => {
    // reference/legacy-v11/src/AnimaPrimeCombat.js:42-49
    expect(loomingAfterRound({ loomingTurns: 2, completed: false })).toEqual({ loomingTurns: 1, expired: false });
    expect(loomingAfterRound({ loomingTurns: 1, completed: false })).toEqual({ loomingTurns: 0, expired: true });
    expect(loomingAfterRound({ loomingTurns: 0, completed: false })).toEqual({ loomingTurns: 0, expired: false });
  });

  it("stands still while the goal is completed", () => {
    // Decided by the owner, see Q5
    expect(loomingAfterRound({ loomingTurns: 1, completed: true })).toEqual({ loomingTurns: 1, expired: false });
  });
});
