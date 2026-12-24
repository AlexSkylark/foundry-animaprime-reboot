/**
 * What a GM changed on a card for its next use alone (rules-spec §4). It is kept with the fight and not on the card: players
 * can write neither, it goes with the fight, and a cancelled turn brings it back.
 */

/** The numbers of a card that can be changed for one use. */
export const ONCE = /** @type {const} */ (["cost", "roll", "sdl", "targets"]);

/** @typedef {{ cost?: number, roll?: string, sdl?: number, targets?: number }} Change  Only what is another than on the card. */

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
