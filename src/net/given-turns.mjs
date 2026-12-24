/** Turns that cards take, and actions that they give (rules-spec §8), in the turn order of a fight. Loaded with what runs scripts, and with fights. */
import { fightsOf } from "../documents/units.mjs";
import { giveTurns } from "../rules/turn-order.mjs";

/**
 * The turn order of a fight with the turns that its units lose and the actions they get.
 * @param {Combat} fight
 * @param {import("./ledger.mjs").BeingChange[]} changes
 * @param {import("../rules/turn-order.mjs").TurnState} [turn]  Of this fight.
 */
export const withTurns = ({ system }, changes, turn = system.turn) =>
  giveTurns(
    turn,
    changes.filter(({ id }) => system.members.includes(id)),
  );

/**
 * Turns that units lose and actions they get, in every running fight they are in.
 * @param {import("./ledger.mjs").BeingChange[]} changes
 * @param {Combat} [moved]  A fight whose turn order is written anyway, by `withTurns`.
 * @returns {{ document: Combat, update: object }[]}  For `applyChanges`.
 */
export function turnsAfter(changes, moved) {
  const given = changes.filter(({ turns }) => turns);
  const fights = new Set(given.flatMap(fightsOf));
  fights.delete(moved);
  return [...fights].map((fight) => ({ document: fight, update: { "system.turn": withTurns(fight, given) } }));
}
