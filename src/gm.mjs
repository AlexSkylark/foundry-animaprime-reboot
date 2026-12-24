/**
 * What only the GM's client runs: a file of its own in the build (tools/build.mjs), which src/animaprime.mjs loads on
 * demand. Nothing that a player's client needs may be imported from here, and nothing here may hold state: after a
 * failed or slow load it is loaded again, as a second copy.
 *
 * Playing cards is in this file. What looks after fights and actors, checks without a card included, are two more, loaded
 * with it but not waited for.
 */
import { SYSTEM_ID } from "./config/constants.mjs";
import { askServerTime } from "./net/chat-time.mjs";
import { onDemand } from "./net/on-demand.mjs";
import { mayActNow } from "./net/turn-gate.mjs";
import { actionQueries } from "./net/use-action.mjs";

/** A file next to this one, here as in the build. Another address after a failure, which some browsers remember. */
const fileOf = (name) => (attempt) =>
  import(new URL(`./${name}.mjs${attempt ? `?attempt=${attempt}` : ""}`, import.meta.url).href);
const loadFights = fileOf("gm-fights");
const loadActors = fileOf("gm-actors");

const onFights = onDemand(
  [
    "startFight",
    "takeTurn",
    "endTurn",
    "cancelTurn",
    "goBack",
    "goForward",
    "nextRound",
    "endFight",
    "settleFight",
    "retractBoost",
    "changeCard",
  ],
  loadFights,
);
const onActors = onDemand(
  ["checkSkill", "rollLuck", "rollFree", "changeSide", "settleActor", "restoreBasics", "renameTokens"],
  loadActors,
);

/** Without a watch, what is left to do is done when a GM's page is loaded the next time. */
async function start(watch, load, ...rest) {
  try {
    (await load())[watch](...rest);
  } catch (error) {
    console.error(`${SYSTEM_ID} | ${watch} could not be loaded.`, error);
  }
}
/** @param {Function} open  `openWindow` of src/apps/windows.mjs, which nothing here may import. */
export const watchActors = (open) => {
  askServerTime();
  return start("watchActors", loadActors, open);
};
export const watchTurns = () => start("watchTurns", loadFights);

export const gmQueries = () => ({
  ...actionQueries({ mayActNow }),
  ...onFights.handlers,
  ...onActors.handlers,
});
