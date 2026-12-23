/**
 * How long a condition lasts that a card gave for a time (rules-spec §6). Without a time it lasts until something ends it.
 * One that ends by a roll has none, whatever is stored.
 *
 * @typedef {{ turns: number, last?: string } | { rounds: number }} Lasts  How many turns of its bearer, or rounds of the fight,
 *   have yet to end. `last` is the turn that does not count any more: the one it was given in, or the last that was counted.
 *   So a turn that is cancelled and ends again counts once.
 */
import { endsByRoll } from "./conditions.mjs";

const isCount = (number) => Number.isSafeInteger(number) && number > 0;

/**
 * The time of an effect. It is one for all the conditions of the effect, so there is none when a roll ends one of them.
 * @param {{ statuses: Iterable<string>, lasts?: unknown }} source  As stored.
 * @returns {Lasts|null}  null also for anything damaged.
 */
export function readLasts({ statuses, lasts }) {
  if (!(isCount(lasts?.turns) || isCount(lasts?.rounds)) || [...statuses].some(endsByRoll)) return null;
  return lasts;
}

/**
 * The conditions of a unit that end by themselves, from all that gives it one. What one source gives without end has none.
 * @param {Iterable<{ statuses: Iterable<string>, lasts?: unknown }>} sources
 * @returns {Record<string, Lasts>}  By id.
 */
export function lastingOf(sources) {
  const found = {};
  const endless = new Set();
  for (const source of sources) {
    const time = readLasts(source);
    for (const id of source.statuses) {
      if (time) found[id] = time;
      else endless.add(id);
    }
  }
  return Object.fromEntries(Object.entries(found).filter(([id]) => !endless.has(id)));
}

/**
 * How long a condition lasts that is given to who has it already: without end if either is, else the longer. Turns and
 * rounds cannot be compared, so of these the new one counts.
 * @param {Lasts|null} held
 * @param {Lasts|null} given
 * @returns {Lasts|null}  `held` itself when nothing changes.
 */
export function renew(held, given) {
  if (!held || !given) return null;
  if ("rounds" in held && "rounds" in given) return held.rounds > given.rounds ? held : given;
  if (!("turns" in held && "turns" in given)) return given;
  // The turn in progress is one more for those it does not count for.
  const left = ({ turns, last }) => turns + (given.last !== undefined && last === given.last ? 1 : 0);
  return left(held) > left(given) ? held : given;
}

/**
 * After a turn of the bearer has ended.
 * @param {Lasts} lasts
 * @param {string} turn  What tells this turn from all others.
 * @returns {Lasts|null}  The very object given when nothing changes, null when its time is over.
 */
export function afterTurn(lasts, turn) {
  if (!("turns" in lasts) || lasts.last === turn) return lasts;
  return lasts.turns > 1 ? { turns: lasts.turns - 1, last: turn } : null;
}

/** After the end of a round, likewise. @param {Lasts} lasts */
export function afterRound(lasts) {
  if (!("rounds" in lasts)) return lasts;
  return lasts.rounds > 1 ? { rounds: lasts.rounds - 1 } : null;
}
