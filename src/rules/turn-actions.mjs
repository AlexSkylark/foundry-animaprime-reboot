/**
 * How many cards that take the turn a unit may use in one (rules-spec Q65): maneuvers, strikes, achievements and powers.
 * Extras, boosts and reactions do not (Q64), nor do cards that fire by themselves.
 *
 * @typedef {object} TurnAction  A card that took the action of a turn, from when it was paid or opened.
 * @property {string} turn  What tells that turn from the others in the round, as for `CardUse` in use-limits.mjs.
 * @property {string} card  Id of the card in the chat.
 */

const TAKE_THE_TURN = ["maneuver", "strike", "achievement", "power"];

/** @param {string} type  Of the card. */
export const takesTurn = (type) => TAKE_THE_TURN.includes(type);

/**
 * Whether a turn has no action left.
 * @param {TurnAction[]} actions  Those of the round.
 * @param {string} turn
 * @param {number} allowed        How many it has.
 */
export const hasActed = (actions, turn, allowed) => actions.filter((one) => one.turn === turn).length >= allowed;

/** Whether a boost has something to go with when the turn has no action left. One that names no type goes with any. */
export const goesWithoutAction = (types) =>
  !types.size || [...types].some((type) => type !== "boost" && !takesTurn(type));
