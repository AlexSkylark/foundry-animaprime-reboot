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
