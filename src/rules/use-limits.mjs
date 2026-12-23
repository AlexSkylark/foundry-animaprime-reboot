/**
 * How often a unit may use a card (rules-spec §7). Every use of a limited card in a fight is written down with its round
 * and turn, so a new turn or round needs no reset, and a cancelled turn takes its uses along.
 *
 * @typedef {object} CardUse
 * @property {string} item   The card. It belongs to one unit, so it names the unit too.
 * @property {number} round
 * @property {string} turn   Whose turn it was: a unit has one in a round.
 */

/**
 * @param {{ times: number|null, per: "turn"|"round"|"fight" }} limit  Without `times` there is none.
 * @param {CardUse[]} uses  All of the fight.
 * @param {CardUse} next    The use that is asked for.
 */
export function isUsedUp({ times, per }, uses, next) {
  if (times === null) return false;
  const counts = {
    fight: () => true,
    round: ({ round }) => round === next.round,
    turn: ({ round, turn }) => round === next.round && turn === next.turn,
  }[per];
  return uses.filter((use) => use.item === next.item && counts(use)).length >= times;
}

/** The uses that are left when one is taken back, the last of its kind. The same list when it is not in there. */
export function withoutUse(uses, { item, round, turn }) {
  const last = uses.findLastIndex((use) => use.item === item && use.round === round && use.turn === turn);
  return last < 0 ? uses : uses.toSpliced(last, 1);
}

/** The uses that are left when a turn is cancelled, whoever used a card in it. */
export const withoutTurn = (uses, { round, turn }) => uses.filter((use) => use.round !== round || use.turn !== turn);
