/**
 * What a script asks of the user of its card, found without running it. A run that meets a choice answers `needsChoice`
 * (interpret.mjs), and is begun again with the answer.
 */
import { BLOCKS } from "./registry.mjs";

/** @typedef {import("./registry.mjs").Node} Node */

/** The lists of blocks inside a block, each with its place in it. */
const innerOf = (block) =>
  BLOCKS[block.type].fields.flatMap(({ name, kind }) => {
    if (kind === "blocks") return [{ at: [name], blocks: block[name] ?? [] }];
    if (kind !== "branches") return [];
    return (block[name] ?? []).map(({ blocks }, i) => ({ at: [name, i, "blocks"], blocks }));
  });

/**
 * Whether one of these valid blocks, or a block inside them, asks for a choice or rolls dice.
 * @param {Node[]} blocks
 * @param {"asks"|"rolls"} what
 */
export const holds = (blocks, what) =>
  blocks.some((block) => BLOCKS[block.type][what] || innerOf(block).some((inner) => holds(inner.blocks, what)));

/**
 * The first choice that comes after dice of the same script. Those dice would be rolled anew with the answer, so whoever
 * chooses would have seen others than the ones that count.
 * @param {Node[]} blocks  Valid.
 * @param {(string|number)[]} path
 * @param {boolean} [hasRolled]  Whether dice were rolled before these.
 * @returns {{ late: (string|number)[]|null, hasRolled: boolean }}
 */
export function findLateChoice(blocks, path, hasRolled = false) {
  for (const [i, block] of blocks.entries()) {
    const { asks, rolls, loops, isOneOf } = BLOCKS[block.type];
    if (asks && hasRolled) return { late: [...path, i], hasRolled };
    // The next round comes after the dice of this one.
    const before = hasRolled || Boolean(loops && holds([block], "rolls"));
    hasRolled ||= Boolean(rolls);
    for (const { at, blocks: inside } of innerOf(block)) {
      const found = findLateChoice(inside, [...path, i, ...at], isOneOf ? before : before || hasRolled);
      if (found.late) return found;
      hasRolled ||= found.hasRolled;
    }
  }
  return { late: null, hasRolled };
}
