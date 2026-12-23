/** How long the conditions of a unit still last, to show it beside them (rules-spec §6). */
import { lastingConditionsOf } from "../data/actor-models.mjs";

/**
 * @typedef {object} Time
 * @property {"rounds"|"turns"|"turnsAfter"} kind  Rounds with the one in progress; turns of the bearer; its turns after the
 *   one in progress, which does not count.
 * @property {number} count
 */

/** @param {Actor} actor  @returns {Record<string, Time>}  Of the conditions that end by themselves, by id. */
export function timesOf(actor) {
  const turnsNow = game.combats.contents.map((fight) => fight.turnOf()?.mark);
  const timeOf = ({ rounds, turns, last }) => {
    if (rounds) return { kind: "rounds", count: rounds };
    return { kind: last && turnsNow.includes(last) ? "turnsAfter" : "turns", count: turns };
  };
  return Object.fromEntries(Object.entries(lastingConditionsOf(actor)).map(([id, lasts]) => [id, timeOf(lasts)]));
}
