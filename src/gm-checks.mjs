/**
 * Skill checks and luck rolls on the GM's client: a file of its own in the build, because src/gm.mjs has its limit
 * (docs/architecture.md §6). Only src/gm.mjs loads it, with the first of them.
 */
import { checkQueries } from "./net/checks.mjs";

export const { checkSkill, rollLuck } = checkQueries;
