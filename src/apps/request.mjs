/** Asking the GM's client for something on behalf of the user, and telling the user what it says. */
import { isSure } from "../documents/sure.mjs";
import { QueryError, askGM } from "../net/queries.mjs";

/** @typedef {import("../net/use-action.mjs").ActionAnswer} ActionAnswer */

/**
 * Tells the user something in a corner of the page.
 * @param {"info"|"warn"} type
 * @param {import("../net/action-checks.mjs").Notice} notice
 * @returns {null}
 */
export function tell(type, { key, data }) {
  ui.notifications[type](game.i18n.localize(key, data), { console: false });
  return null;
}

/**
 * Asks the GM's client and shows why not, if not. Without an answer the request may have gone through, so asking again is
 * offered under the same id, which cannot do it twice.
 * @param {string} name  Of the query.
 * @param {object} data
 * @returns {Promise<ActionAnswer|null>}
 */
export async function request(name, data) {
  const id = foundry.utils.randomID();
  for (;;) {
    try {
      const answer = await askGM(name, data, { id });
      for (const notice of answer?.notices ?? []) tell("info", notice);
      return answer;
    } catch (error) {
      if (!(error instanceof QueryError)) throw error;
      if (error.code !== "noAnswer") {
        ui.notifications.warn(error.message, { console: false });
        return null;
      }
      const isAgain = await isSure({
        window: { title: "ANIMAPRIME.Action.NoAnswerTitle" },
        content: `<p>${game.i18n.localize("ANIMAPRIME.Action.AskAgain")}</p>`,
        yes: "ANIMAPRIME.Action.Again",
        no: "ANIMAPRIME.Action.NotAgain",
      });
      if (!isAgain) return null;
    }
  }
}
