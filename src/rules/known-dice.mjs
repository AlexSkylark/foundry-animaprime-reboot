/**
 * The dice of a turn that is undone come again (rules-spec Q55 and Q70), so that cancelling is no way to better ones. Pure.
 *
 * Only dice that were rolled are in here, and so were on a card for all to see: a repeat that needs more of them gets new
 * ones for the rest. All are kept until the round is over, for the GM may go back to any turn of it.
 *
 * @typedef {object} KnownCard  The dice of one use of a card, or of one start of a turn.
 * @property {string} unit
 * @property {string} item
 * @property {string} card   Id of its card in the chat. "" once its use was undone: they wait for the same card.
 * @property {Rolls} rolls
 *
 * @typedef {Record<string, KnownCard>} KnownDice  By running number, in the order in which the cards were first used.
 *
 * @typedef {Record<string, { faces: number[], used: number }>} Rolls  By what the dice are for, each in the order they were
 *   rolled in. `used` tells how many this use of the card has had so far.
 */
import { nextNumber } from "./turn-record.mjs";

/** Where the dice of this use are: its own, or if it had none yet the first that wait for the same card. */
function placeOf(dice, { unit, item, card, isOfRound }) {
  const all = Object.keys(dice);
  const isWaiting = (one) => !one.card && one.unit === unit && one.item === item;
  return (
    all.find((key) => dice[key].card === card) ?? (isOfRound ? all.find((key) => isWaiting(dice[key])) : undefined)
  );
}

/**
 * @param {KnownDice} dice
 * @param {{ unit: string, item: string, card: string, isOfRound?: boolean }} use  `isOfRound`: it began in this round. What
 *   follows on a card of an earlier one is not the same card again.
 * @returns {Rolls}  What is known for it.
 */
export const rollsFor = (dice, use) => dice[placeOf(dice, use)]?.rolls ?? {};

/** What changes when the dice of this use are as they are now. @returns {KnownDice} */
export function withRolls(dice, use, rolls) {
  const { unit, item, card } = use;
  return { [placeOf(dice, use) ?? nextNumber(dice)]: { unit, item, card, rolls } };
}

/**
 * The next dice for one purpose: the known ones first, then new ones.
 * @param {Rolls} rolls
 * @param {string} purpose
 * @param {number} count
 * @param {(count: number) => number[]} roll  For those that are not known.
 * @returns {{ faces: number[], rolls: Rolls }}
 */
export function draw(rolls, purpose, count, roll) {
  if (!count) return { faces: [], rolls };
  const { faces: known, used } = rolls[purpose] ?? { faces: [], used: 0 };
  const end = used + count;
  const faces = end > known.length ? [...known, ...roll(end - known.length)] : known;
  return { faces: faces.slice(used, end), rolls: { ...rolls, [purpose]: { faces, used: end } } };
}

/** How many dice were drawn for each purpose between two states. @returns {Record<string, number>} */
export const drawnBetween = (before, after) =>
  Object.fromEntries(
    Object.entries(after)
      .map(([purpose, { used }]) => [purpose, used - (before[purpose]?.used ?? 0)])
      .filter(([, count]) => count > 0),
  );

/**
 * What changes when uses of cards are undone.
 * @param {KnownDice} dice
 * @param {string[]} cards  Used no more: their dice wait for the same cards.
 * @param {{ card: string, drawn: Record<string, number> }[]} [later]  What was only drawn for cards that stay: it comes again
 *   for them.
 * @returns {KnownDice}
 */
export function afterUndoing(dice, cards, later = []) {
  const changed = {};
  for (const [key, one] of Object.entries(dice)) {
    const isUndone = one.card !== "" && cards.includes(one.card);
    const own = later.filter(({ card }) => card === one.card);
    if (!isUndone && !own.length) continue;
    const left = (purpose, used) => own.reduce((rest, { drawn }) => rest - (drawn[purpose] ?? 0), used);
    const rolls = Object.entries(one.rolls).map(([purpose, { faces, used }]) => [
      purpose,
      { faces, used: isUndone ? 0 : Math.max(0, left(purpose, used)) },
    ]);
    changed[key] = { ...one, card: isUndone ? "" : one.card, rolls: Object.fromEntries(rolls) };
  }
  return changed;
}
