/**
 * What only the GM's client runs: a file of its own in the build (tools/build.mjs), which src/animaprime.mjs loads on
 * demand. Nothing that a player's client needs may be imported from here, and nothing here may hold state: after a
 * failed or slow load it is loaded again, as a second copy.
 */
export { actionQueries } from "./net/use-action.mjs";
