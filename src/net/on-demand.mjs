/** Query handlers whose code only the GM's client needs. They are registered at once and loaded when first used. */
import { SYSTEM_ID } from "../config/constants.mjs";
import { withDeadline } from "./logic.mjs";
import { QueryRefusal } from "./queries.mjs";

/** Well below the time an asker waits: a file that does not come must end in a refusal, not in silence. */
const LOAD_TIMEOUT_MS = 5_000;

/**
 * @param {string[]} names  Of the queries.
 * @param {(attempt: number) => Promise<Record<string, Function>>} load  Answers with their handlers. It gets how often
 *   loading has failed, because some browsers (Firefox) remember a failed address until the page reloads.
 * @returns {{ handlers: Record<string, Function>, preload: () => Promise<void> }}
 */
export function onDemand(names, load) {
  let failures = 0;
  let loading = null;

  /** One attempt at a time, kept once it has worked. */
  async function loaded() {
    const attempt = (loading ??= withDeadline(load(failures), LOAD_TIMEOUT_MS, new Error("Loading took too long")));
    try {
      return await attempt;
    } catch (error) {
      if (loading === attempt) {
        failures += 1;
        loading = null;
        console.error(`${SYSTEM_ID} | Could not load what answers ${names.join(", ")}.`, error);
      }
      throw new QueryRefusal("ANIMAPRIME.Query.NotLoaded");
    }
  }

  return {
    handlers: Object.fromEntries(
      names.map((name) => [name, async (data, context) => (await loaded())[name](data, context)]),
    ),
    /** Spares the first request the wait. When it fails, the first request tries again. */
    preload: () =>
      loaded().then(
        () => {},
        () => {},
      ),
  };
}
