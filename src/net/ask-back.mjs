/** The answer to a request when a script wants a choice (README.md, "When a script asks for a choice"). Comes with scripts. */
import { unitById } from "../documents/units.mjs";
import { mayActFor } from "./documents.mjs";
import { QueryRefusal } from "./queries.mjs";

/**
 * Nothing is written, and whoever cannot choose is refused. A unit that players do not see has its name for who may act for
 * it, like on a card, and "" for others.
 * @param {import("./scripted-action.mjs").Ask} ask
 * @param {{ answers?: unknown[] }} data  Of the request.
 * @param {{ user: User }} context
 * @param {ChatMessage|null} [message]  The card, if it is there already.
 * @returns {import("./use-action.mjs").ActionAnswer}
 */
export function askBack({ about: being, ...ask }, { answers }, { user }, message = null) {
  if (answers === undefined) throw new QueryRefusal("ANIMAPRIME.Refusal.NeedsChoice", { name: ask.name });
  const mayRead = being && (!being.isHidden || mayActFor(user, unitById(being.id).actor));
  const about = being && (mayRead ? being.name : "");
  return { message: message?.uuid ?? null, state: message?.system.state ?? null, notices: [], ask: { ...ask, about } };
}
