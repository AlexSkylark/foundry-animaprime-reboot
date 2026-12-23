/**
 * The dice of a cancelled turn come again (rules-spec Q55), so that cancelling is no way to better ones. Pure.
 *
 * Only dice that were rolled are in here, and so were on a card for all to see: a repeat that needs more of them gets new
 * ones for the rest.
 *
 * @typedef {object} KnownCard  The dice of one use of a card.
 * @property {string} unit
 * @property {string} item
 * @property {string} card   Id of its card in the chat. "" once its turn was cancelled: they wait for the same card.
 * @property {Rolls} rolls
 *
 * @typedef {Record<string, { faces: number[], used: number }>} Rolls  By what the dice are for, each in the order they were
 *   rolled in. `used` tells how many this use of the card has had so far.
 */

/** Where the dice of this use are: its own, or the first that wait for the same card. -1 when there are none. */
function placeOf(list, { unit, item, card }) {
  const own = list.findIndex((one) => one.card === card);
  return own < 0 ? list.findIndex((one) => !one.card && one.unit === unit && one.item === item) : own;
}

/**
 * @param {KnownCard[]} list
 * @param {{ unit: string, item: string, card: string }} use
 * @returns {Rolls}  What is known for it.
 */
export const rollsFor = (list, use) => list[placeOf(list, use)]?.rolls ?? {};

/** The list with the dice of this use as they are now. @returns {KnownCard[]} */
export function withRolls(list, use, rolls) {
  const place = placeOf(list, use);
  return place < 0 ? [...list, { ...use, rolls }] : list.with(place, { ...use, rolls });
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
  const { faces: known, used } = rolls[purpose] ?? { faces: [], used: 0 };
  const end = used + count;
  const faces = end > known.length ? [...known, ...roll(end - known.length)] : known;
  return { faces: faces.slice(used, end), rolls: { ...rolls, [purpose]: { faces, used: end } } };
}

/** After cancelling: the dice of these cards wait for the same cards. @param {string[]} cards  @returns {KnownCard[]} */
export function afterCancel(list, cards) {
  const rewound = (rolls) => Object.fromEntries(Object.entries(rolls).map(([id, one]) => [id, { ...one, used: 0 }]));
  return list.map((one) => (cards.includes(one.card) ? { ...one, card: "", rolls: rewound(one.rolls) } : one));
}

/** After a turn has ended: what was used in it is over, and whatever still waited for its unit. @returns {KnownCard[]} */
export const afterTurn = (list, unit) => list.filter((one) => !one.card && one.unit !== unit);
