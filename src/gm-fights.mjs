/**
 * What the GM's client does about fights and their turns: a file of its own in the build, because src/gm.mjs has its limit
 * (docs/architecture.md §6). Only src/gm.mjs loads it.
 */
import { fightQueries } from "./net/fight.mjs";

export const {
  startFight,
  takeTurn,
  endTurn,
  cancelTurn,
  goBack,
  goForward,
  nextRound,
  endFight,
  retractBoost,
  changeCard,
  settleFight,
} = fightQueries;
export { watchTurns } from "./net/turn-watch.mjs";
