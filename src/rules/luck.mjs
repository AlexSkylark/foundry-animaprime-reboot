/** The luck roll: one die for what is left to pure chance. Nothing adds to it, and it costs and changes nothing. */

/** The lowest face that is positive. */
const POSITIVE_FROM = 4;

export const LUCK_OUTCOMES = /** @type {const} */ (["negative", "positive"]);

/**
 * @param {number} face  1 to 6.
 * @returns {"negative"|"positive"}
 */
export const resolveLuck = (face) => (face >= POSITIVE_FROM ? "positive" : "negative");
