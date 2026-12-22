/**
 * What the GM's client does about actors that are made, renamed or given a card: a file of its own in the build, because
 * nobody waits for it and src/gm.mjs has its limit (docs/architecture.md §6). Only src/gm.mjs imports it, on demand.
 */
export { renameTokens } from "./net/actor-names.mjs";
export { watchActors } from "./net/actor-watch.mjs";
export { restoreBasics, settleActor } from "./net/basic-actions.mjs";
