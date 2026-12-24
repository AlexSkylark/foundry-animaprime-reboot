/**
 * What a skill check and a luck roll do, like action-logic.mjs for cards: numbers and faces in, a card record out. Pure.
 *
 * @typedef {import("./action-checks.mjs").Being} Being
 * @typedef {import("./action-checks.mjs").Notice} Notice
 * @typedef {import("./action-logic.mjs").Roll} Roll
 */
import { MAX_POOL_DICE } from "../rules/dice.mjs";
import { resolveLuck } from "../rules/luck.mjs";
import { mayReroll } from "../rules/rerolls.mjs";
import { SKILL_DIFFICULTIES, resolveSkillCheck, skillPoolSize } from "../rules/skill.mjs";
import { refusal } from "./action-checks.mjs";
import { actedBy } from "./action-logic.mjs";

/** Of a roll without a sheet. Traits hardly go beyond ten. */
export const MOST_FREE_DICE = 50;

/**
 * A skill check: no turn, no cost, and nothing to apply. It may be rerolled like any other roll.
 * @param {object} check
 * @param {Being} check.owner
 * @param {{ uuid: string, name: string, img: string, rating: number }|null} check.skill  null without a fitting trait.
 * @param {unknown} check.difficulty
 * @param {unknown} check.help
 * @returns {{ refused: Notice } | { roll: Roll }}
 */
export function prepareSkillCheck({ owner, skill, difficulty, help = false }) {
  if (owner.type === "goal") return { refused: refusal("GoalsDoNotAct") };
  if (!Object.values(SKILL_DIFFICULTIES).includes(difficulty) || typeof help !== "boolean") {
    return { refused: refusal("BadChoice") };
  }
  const size = skillPoolSize({ rating: skill?.rating, help });
  const dice = Math.min(size, MAX_POOL_DICE);
  return {
    roll: {
      dice: [dice],
      cut: size - dice,
      finish: ([faces]) => ({
        type: "skill",
        system: {
          state: mayReroll({ type: owner.type, reroll: owner.pools.reroll }) ? "pending" : "committed",
          ...actedBy(owner),
          item: skill?.uuid ?? null,
          name: skill?.name ?? "",
          img: skill?.img ?? null,
          help,
          difficulty,
          faces,
          outcome: resolveSkillCheck(faces, difficulty).outcome,
        },
        changes: [],
        notices: [],
      }),
    },
  };
}

/**
 * A roll of the GM for somebody without a sheet. It is written like a check without a trait, and nobody rolls it again.
 * @param {{ name: unknown, dice: unknown, difficulty: unknown }} free
 * @returns {{ refused: Notice } | { roll: Roll }}
 */
export function prepareFreeRoll({ name, dice, difficulty }) {
  const isPool = Number.isInteger(dice) && dice >= 1 && dice <= MOST_FREE_DICE;
  if (!isPool || typeof name !== "string" || !Object.values(SKILL_DIFFICULTIES).includes(difficulty))
    return { refused: refusal("BadChoice") };
  return {
    roll: {
      dice: [dice],
      cut: 0,
      finish: ([faces]) => ({
        type: "skill",
        system: {
          ...{ state: "committed", unit: null, item: null, name, img: null, help: false, difficulty, faces },
          outcome: resolveSkillCheck(faces, difficulty).outcome,
        },
        changes: [],
        notices: [],
      }),
    },
  };
}

/**
 * A luck roll: no turn, no cost, no choice, no reroll, and nothing to apply.
 * @param {{ owner: Being }} luck
 * @returns {{ refused: Notice } | { roll: Roll }}
 */
export function prepareLuckRoll({ owner }) {
  if (owner.type === "goal") return { refused: refusal("GoalsDoNotAct") };
  return {
    roll: {
      dice: [1],
      cut: 0,
      finish: ([[face]]) => ({
        type: "luck",
        system: { state: "committed", ...actedBy(owner), face, outcome: resolveLuck(face) },
        changes: [],
        notices: [],
      }),
    },
  };
}
