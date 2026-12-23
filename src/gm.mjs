/**
 * What only the GM's client runs: a file of its own in the build (tools/build.mjs), which src/animaprime.mjs loads on
 * demand. Nothing that a player's client needs may be imported from here, and nothing here may hold state: after a
 * failed or slow load it is loaded again, as a second copy.
 *
 * Playing cards is in this file. What comes after a card is played, and what looks after fights and actors, are three
 * more, loaded with it but not waited for.
 */
import { SYSTEM_ID } from "./config/constants.mjs";
import { bindLater } from "./net/action-logic.mjs";
import { onDemand } from "./net/on-demand.mjs";
import { mayActNow, recordUse } from "./net/turn-gate.mjs";
import { actionQueries } from "./net/use-action.mjs";

/** A file next to this one, here as in the build. Another address after a failure, which some browsers remember. */
const fileOf = (name) => (attempt) =>
  import(new URL(`./${name}.mjs${attempt ? `?attempt=${attempt}` : ""}`, import.meta.url).href);
const loadFights = fileOf("gm-fights");
const loadActors = fileOf("gm-actors");
const loadLater = fileOf("gm-later");

const onFights = onDemand(
  ["startFight", "takeTurn", "endTurn", "cancelTurn", "nextRound", "endFight", "settleFight"],
  loadFights,
);
const onActors = onDemand(["settleActor", "restoreBasics", "renameTokens"], loadActors);

/** Without a watch, what is left to do is done when a GM's page is loaded the next time. */
async function start(watch, load) {
  try {
    (await load())[watch]();
  } catch (error) {
    console.error(`${SYSTEM_ID} | ${watch} could not be loaded.`, error);
  }
}
export const watchActors = () => start("watchActors", loadActors);
export const watchTurns = () => start("watchTurns", loadFights);

export function gmQueries() {
  const { useAction, ...others } = actionQueries({ mayActNow, recordUse });
  const later = onDemand(Object.keys(others), async (attempt) => {
    bindLater(await loadLater(attempt));
    return others;
  });
  later.preload();
  return { useAction, ...later.handlers, ...onFights.handlers, ...onActors.handlers };
}
