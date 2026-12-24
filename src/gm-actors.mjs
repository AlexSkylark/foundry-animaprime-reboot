/**
 * What the GM's client does about actors that are made, renamed or given a card, and what they roll without one: a file of
 * its own in the build, because hardly anybody waits for it and src/gm.mjs has its limit (docs/architecture.md §6). Only src/gm.mjs imports it, on demand.
 */
import { checkQueries } from "./net/checks.mjs";

export const { checkSkill, rollLuck, rollFree } = checkQueries;
export { renameTokens } from "./net/actor-names.mjs";
export { watchActors } from "./net/actor-watch.mjs";
export { restoreBasics, settleActor } from "./net/basic-actions.mjs";
export { changeSide } from "./net/sides.mjs";
