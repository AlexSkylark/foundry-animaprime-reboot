/** What one face of the die yields on a maneuver's gain table. */
export const GAIN = /** @type {const} */ ({ FAIL: 0, STRIKE: 1, CHARGE: 2 });

export const MANEUVER_STYLES = /** @type {const} */ ([
  "regular",
  "aggressive",
  "cunning",
  "defensive",
  "methodical",
  "reckless",
  "supportive",
]);

/** Styles that need exactly one target, and the roles (`roleOf`) that target may have. Only characters use styles. */
export const STYLE_TARGETS = /** @type {const} */ ({
  cunning: ["adversity", "vehicle"],
  methodical: ["goal"],
  supportive: ["character", "ally", "vehicle"],
});

/**
 * @param {number} baseDice
 * @param {{ style?: string, quickened?: boolean, supported?: boolean }} [options]
 * @returns {number} dice to roll
 */
export function maneuverPoolSize(baseDice, { style = "regular", quickened = false, supported = false } = {}) {
  return baseDice + (style === "reckless" ? 2 : 0) + (quickened ? 1 : 0) + (supported ? 1 : 0);
}

/**
 * Resolves a maneuver roll.
 *
 * `faces` must be in roll order and have exactly `maneuverPoolSize()` entries:
 * the base dice first, then the two reckless dice, then the quickened die, then
 * the supported die.
 *
 * @param {object} input
 * @param {number[]} input.faces
 * @param {Record<1|2|3|4|5|6, 0|1|2>} input.gain   Gain table: face -> GAIN value.
 * @param {string} [input.style]
 * @param {boolean} [input.quickened]
 * @param {boolean} [input.supported]
 * @param {boolean} [input.dazed]
 * @returns {{
 *   strike: number, charge: number,
 *   dice: { face: number, source: "base"|"reckless"|"quickened"|"supported", gain: "strike"|"charge"|null, cancelledBy: "dazed"|"defensive"|null }[],
 *   bonusStrike: number,
 *   ownerThreatDelta: number,
 *   targetEffect: null | "threat+1" | "progress±1" | "strike+1",
 * }}
 */
export function resolveManeuver({
  faces,
  gain,
  style = "regular",
  quickened = false,
  supported = false,
  dazed = false,
}) {
  const reckless = style === "reckless";
  const extra = (reckless ? 2 : 0) + (quickened ? 1 : 0) + (supported ? 1 : 0);
  const baseCount = faces.length - extra;
  if (baseCount < 0) throw new Error("Fewer dice than the style and conditions require");

  const sources = [
    ...Array(baseCount).fill("base"),
    ...(reckless ? ["reckless", "reckless"] : []),
    ...(quickened ? ["quickened"] : []),
    ...(supported ? ["supported"] : []),
  ];
  const dice = faces.map((face, i) => {
    const g = gain[face];
    return {
      face,
      source: sources[i],
      gain: g === GAIN.CHARGE ? "charge" : g === GAIN.STRIKE ? "strike" : null,
      cancelledBy: null,
    };
  });

  // Dazed and the defensive style each void one successful *base* die.
  const cancel = (reason, predicate) => {
    const die = dice.find((d) => d.source === "base" && !d.cancelledBy && predicate(d));
    if (die) die.cancelledBy = reason;
  };
  if (dazed) cancel("dazed", (d) => d.gain !== null);
  if (style === "defensive") cancel("defensive", (d) => d.gain === "strike");

  const tally = (kind) => dice.filter((d) => d.gain === kind && !d.cancelledBy).length;
  const bonusStrike = style === "aggressive" ? 1 : 0;

  return {
    strike: tally("strike") + bonusStrike,
    charge: tally("charge"),
    dice,
    bonusStrike,
    ownerThreatDelta: style === "defensive" ? -1 : reckless ? 1 : 0,
    targetEffect:
      style === "cunning"
        ? "threat+1"
        : style === "methodical"
          ? "progress±1"
          : style === "supportive"
            ? "strike+1"
            : null,
  };
}

/**
 * Human-readable summary of a gain table, e.g. "1-2 fail, 3-5 strike, 6 charge".
 * Assumes each gain occupies a contiguous run of faces, as every published table does.
 * @param {Record<1|2|3|4|5|6, 0|1|2>} gain
 */
export function describeGainTable(gain, labels = { 0: "fail", 1: "strike", 2: "charge" }) {
  const parts = [];
  for (const value of [GAIN.FAIL, GAIN.STRIKE, GAIN.CHARGE]) {
    const faces = [1, 2, 3, 4, 5, 6].filter((f) => gain[f] === value);
    if (!faces.length) continue;
    const range = faces.length === 1 ? `${faces[0]}` : `${faces[0]}-${faces.at(-1)}`;
    parts.push(`${range} ${labels[value]}`);
  }
  return parts.join(", ");
}
