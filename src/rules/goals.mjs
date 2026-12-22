/**
 * What happens to a goal once an achievement is applied or a round ends (rules-spec §5 and §8). The roll itself is in
 * strike.mjs, and who may aim at a goal in targets.mjs.
 */

/**
 * The fields to write on the goal of an achievement. Completing it resets its progress. A one-time goal is then
 * completed until the GM reopens it; a repeatable one stays open and counts the completion.
 * @param {{ progressDice: number, repeatable: boolean, completions: number }} goal
 * @param {{ completed: boolean, progressDelta: number }} outcome  From `resolveAchievement`.
 * @returns {{ progressDice: number, completed?: true, completions?: number }}
 */
export function goalAfterAchievement({ progressDice, repeatable, completions }, { completed, progressDelta }) {
  if (!completed) return { progressDice: Math.max(0, progressDice + progressDelta) };
  return { progressDice: 0, ...(repeatable ? { completions: completions + 1 } : { completed: true }) };
}

/**
 * A looming goal's countdown once a round ends. That of a completed goal stands still, and goes on if it is reopened.
 * @param {{ loomingTurns: number, completed: boolean }} goal  `loomingTurns` 0 means it is not counting down.
 * @returns {{ loomingTurns: number, expired: boolean }} `expired` only in the round in which it runs out
 */
export function loomingAfterRound({ loomingTurns, completed }) {
  if (completed || loomingTurns <= 0) return { loomingTurns, expired: false };
  return { loomingTurns: loomingTurns - 1, expired: loomingTurns === 1 };
}
