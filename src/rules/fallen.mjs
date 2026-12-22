/**
 * Who is knocked out, and who can still be aimed at (rules-spec §8, Q49). Every client needs this, so it is apart from what
 * a wound does (wounds.mjs), which only the GM's client works out.
 */

/**
 * Whether a unit has taken all its wounds, which knocks it out. One without any to take never falls.
 * @param {{ wounds: number, maxWounds: number }} unit
 */
export const hasAllWounds = ({ wounds, maxWounds }) => maxWounds > 0 && wounds >= maxWounds;

/**
 * Whether one of the targets is knocked out and the card has not the ability to bring it back. It bars the whole action,
 * whatever the type of the card.
 * @param {{ isFallen?: boolean }[]} targets
 * @param {boolean} [raisesFallen]  Of the card.
 */
export const isBarredByFallen = (targets, raisesFallen = false) =>
  !raisesFallen && targets.some(({ isFallen }) => isFallen);
