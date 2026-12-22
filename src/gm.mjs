/**
 * What only the GM's client runs: a file of its own in the build (tools/build.mjs), which src/animaprime.mjs loads on
 * demand. Nothing that a player's client needs may be imported from here, and nothing here may hold state: after a
 * failed or slow load it is loaded again, as a second copy.
 */
import { fightQueries } from "./net/fight.mjs";
import { mayActNow, recordUse } from "./net/turn-gate.mjs";
import { actionQueries } from "./net/use-action.mjs";

/** All of them, for macros and the console. Here, because no player's page needs every rule. */
export * as rules from "./rules/index.mjs";

export const gmQueries = () => ({ ...actionQueries({ mayActNow, recordUse }), ...fightQueries });
