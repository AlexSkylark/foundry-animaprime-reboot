/**
 * Coarse status readouts. Players see these instead of exact numbers for
 * hostile units (docs/rules-spec.md §8). `level` runs from 0 (fine) upward and
 * drives the colour of the indicator.
 */

/**
 * @param {number} threat
 * @param {number} defense
 * @returns {{ key: string, level: 0|1|2|3|4|5 }}
 */
export function threatReadout(threat, defense) {
  const ratio = defense > 0 ? threat / defense : threat > 0 ? Infinity : 0;
  if (ratio === 0) return { key: "guarded", level: 0 };
  if (ratio <= 0.2) return { key: "cautious", level: 1 };
  if (ratio <= 0.6) return { key: "exposed", level: 2 };
  if (ratio <= 0.85) return { key: "vulnerable", level: 3 };
  if (ratio <= 1.1) return { key: "defenseless", level: 4 };
  return { key: "fatalOpening", level: 5 };
}
