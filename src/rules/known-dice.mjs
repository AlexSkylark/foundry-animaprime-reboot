/**
 * The dice of a turn that is cancelled come again (rules-spec Q55), so that cancelling is no way to better ones. Pure.
 *
 * Only dice that were rolled are in here, and so were on a card for all to see: a repeat that needs more of them gets new
 * ones for the rest. They are kept until the round is over, or the GM goes back a turn.
 *
 * @typedef {object} KnownCard  The dice of one use of a card, or of one start of a turn.
 * @property {string} unit
 * @property {string} item
 * @property {string} card   Id of its card in the chat. "" once its use was undone: they wait for the same card.
 * @property {Rolls} rolls
 *
 * @typedef {Record<string, KnownCard>} KnownDice  By the id of the first card they were of, in the order of use.
 *
 * @typedef {Record<string, { faces: number[], used: number }>} Rolls  By what the dice are for, each in the order they were
 *   rolled in. `used` tells how many this use of the card has had so far.
 */

/** They are stored with the rolls as JSON, for Foundry would read the dots and numbers in it as its own. */
const mapRolls = (dice, change) =>
  Object.fromEntries(Object.entries(dice).map(([key, one]) => [key, { ...one, rolls: change(one.rolls) }]));
/** @returns {KnownDice} */
export const readDice = (stored) => mapRolls(stored, JSON.parse);
/** @param {KnownDice} dice */
export const packDice = (dice) => mapRolls(dice, (rolls) => JSON.stringify(rolls));

/** Where the dice of this use are: its own, or for a new one the first that wait for the same card. */
const placeOf = (dice, { unit, item, card, isNew }) =>
  Object.keys(dice).find((key) => dice[key].card === card) ??
  (isNew && Object.keys(dice).find((key) => !dice[key].card && dice[key].unit === unit && dice[key].item === item)) ??
  card;

/**
 * @param {KnownDice} dice
 * @param {{ unit: string, item: string, card: string, isNew: boolean }} use  `isNew`: the card is being used now.
 * @returns {Rolls}  What is known for it.
 */
export const rollsFor = (dice, use) => dice[placeOf(dice, use)]?.rolls ?? {};

/** What changes when the dice of this use are as they are now. @returns {KnownDice} */
export const withRolls = (dice, use, rolls) => ({
  [placeOf(dice, use)]: { unit: use.unit, item: use.item, card: use.card, rolls },
});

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

/** Whose they are and how many of them were drawn: what `asUsed` needs to go back to this. */
export const useOf = ({ card, rolls }) => ({
  card,
  used: Object.fromEntries(Object.entries(rolls).map(([purpose, { used }]) => [purpose, used])),
});

/**
 * All dice there are, used as they were at another moment. Those of a card that was not there wait for the same card.
 * @param {KnownDice} dice
 * @param {(key: string) => ReturnType<typeof useOf>|null|undefined} then
 * @returns {KnownDice}
 */
export const asUsed = (dice, then) =>
  Object.fromEntries(
    Object.entries(dice).map(([key, one]) => {
      const { card, used } = then(key) ?? { card: "", used: {} };
      const rolls = Object.entries(one.rolls).map(([purpose, { faces }]) => [
        purpose,
        { faces, used: used[purpose] ?? 0 },
      ]);
      return [key, { ...one, card, rolls: Object.fromEntries(rolls) }];
    }),
  );
