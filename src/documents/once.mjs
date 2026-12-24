/**
 * What a GM changed on a card for its next use alone (rules-spec §4). It is kept with the fight and not on the card: players
 * can write neither, it goes with the fight, and a cancelled turn brings it back.
 */

/** What of a card can be changed for one use: all that its use goes by, but for its script. */
export const ONCE = /** @type {const} */ ([
  ...["cost", "roll", "sdl", "targets", "damage", "range", "targetSide", "gain", "raisesFallen"],
]);

/**
 * @typedef {object} Change  Only what is another than on the card.
 * @property {number} [cost]
 * @property {string} [roll]
 * @property {number} [sdl]
 * @property {number} [targets]
 * @property {string} [damage]
 * @property {"short"|"long"} [range]
 * @property {"any"|"friendly"|"hostile"} [targetSide]
 * @property {string} [gain]  See `gainCode`.
 * @property {boolean} [raisesFallen]
 */

/** A table of gains as six digits, one `GAIN` for each face. @param {{ [face: string]: number }} gain  From r1 to r6. */
export const gainCode = (gain) => [1, 2, 3, 4, 5, 6].map((face) => gain[`r${face}`]).join("");

/** The running fights that keep a change of this card. */
export const fightsChanging = ({ uuid }) =>
  game.combats.contents.filter(({ system }) => system.hasBegun && system.once.some(({ item }) => item === uuid));

/** @param {Item} item  @returns {Change|undefined} */
export function changeOf(item) {
  const found = fightsChanging(item)[0]?.system.once.find((one) => one.item === item.uuid);
  return (
    found && Object.fromEntries(ONCE.filter((key) => (found[key] ?? null) !== null).map((key) => [key, found[key]]))
  );
}
