/** A die succeeds in combat rolls (maneuver gains aside) when it shows this or more. */
export const SUCCESS_THRESHOLD = 3;

/**
 * Parses the roll notation used on action cards: "<dice>d" with an optional
 * flat success modifier, e.g. "1d", "6d", "2d+1", "3d-1".
 * @param {string} notation
 * @returns {{ dice: number, modifier: number }}
 */
export function parseRollNotation(notation) {
  const match = /^\s*(\d+)\s*d\s*(?:([+-])\s*(\d+))?\s*$/i.exec(String(notation ?? ""));
  if (!match) throw new Error(`Invalid roll notation: "${notation}"`);
  const modifier = match[3] ? Number(match[3]) * (match[2] === "-" ? -1 : 1) : 0;
  return { dice: Number(match[1]), modifier };
}

/** @param {number} dice @param {number} [modifier] */
export function formatRollNotation(dice, modifier = 0) {
  if (!modifier) return `${dice}d`;
  return `${dice}d${modifier > 0 ? "+" : "-"}${Math.abs(modifier)}`;
}

/**
 * @param {number[]} faces
 * @param {number} [threshold]
 * @returns {number} how many faces are at or above the threshold
 */
export function countSuccesses(faces, threshold = SUCCESS_THRESHOLD) {
  let successes = 0;
  for (const face of faces) if (face >= threshold) successes++;
  return successes;
}

/**
 * Most dice rolled at once against one target. It is no rule of the game and far above anything in play: it keeps a script
 * that multiplies dice from freezing the table or overflowing a message.
 */
export const MAX_POOL_DICE = 200;

/** Most dice a pool lists: those rolled, and as many again that resistance and that guard dice removed. */
export const MAX_LISTED_DICE = 3 * MAX_POOL_DICE;

/**
 * Lays out the dice of a pool and takes away those that are not rolled, all from the end: first what resistance removes,
 * then what guard dice remove, then what is above `MAX_POOL_DICE`.
 *
 * All dice are counted, however many there are. Only the lists of removed ones end at `MAX_POOL_DICE` each: they are for
 * showing and change no result.
 * @template {string} Kind
 * @param {[Kind, number][]} groups  How many dice of each kind, in roll order.
 * @param {{ resistance?: number, guardDice?: number }} [removed]
 * @returns {{ rolled: Kind[], resisted: Kind[], guarded: Kind[], cut: number }}  `cut` is how many the maximum took.
 */
export function layOutPool(groups, { resistance = 0, guardDice = 0 } = {}) {
  const total = groups.reduce((sum, [, count]) => sum + count, 0);
  const unresisted = Math.max(0, total - resistance);
  const kept = Math.max(0, unresisted - guardDice);
  const limit = Math.min(kept, MAX_POOL_DICE);
  const between = (from, to) => {
    let start = 0;
    return groups.flatMap(([kind, count]) => {
      const size = Math.min(to, start + count) - Math.max(from, start);
      start += count;
      return Array(Math.max(0, size)).fill(kind);
    });
  };
  return {
    rolled: between(0, limit),
    resisted: between(unresisted, Math.min(total, unresisted + MAX_POOL_DICE)),
    guarded: between(kept, Math.min(unresisted, kept + MAX_POOL_DICE)),
    cut: kept - limit,
  };
}
