/** Requests for a card whose script may ask its user for a choice (src/net/README.md, "When a script asks for a choice"). */
import { unitOfCard } from "../documents/units.mjs";
import { mayReroll } from "../rules/rerolls.mjs";
import { chooseFor } from "./choice-dialog.mjs";
import { request } from "./request.mjs";

/** @typedef {import("./request.mjs").ActionAnswer} ActionAnswer */

const find = (uuid) => foundry.utils.fromUuidSync(uuid);
const tell = (key) => ui.notifications.info(game.i18n.localize(`ANIMAPRIME.Action.${key}`), { console: false });

/**
 * Asks the GM's client until no script asks back. Until then nothing was written or paid, so closing the dialog costs
 * nothing.
 * @param {string} name  Of the query.
 * @param {object} data
 * @param {() => boolean} [isDecided]  Whether somebody else has decided while the dialog was open.
 * @returns {Promise<ActionAnswer|null>} null when nothing came of it
 */
export async function requestWithChoices(name, data, isDecided = () => false) {
  const answers = [];
  for (;;) {
    const answer = await request(name, { ...data, answers: [...answers] });
    if (!answer?.ask) return answer;
    const { index, path } = answer.ask;
    const chosen = await chooseFor(answer.ask);
    if (chosen === null) return null;
    // The GM's client would answer that all is done, and nobody would know that this choice did not count.
    if (isDecided()) {
      tell("Decided");
      return null;
    }
    // Of numbers that have changed, a later answer may be to another question.
    answers.splice(index, Infinity, { path, chosen });
  }
}

/**
 * Accepts the roll of a card that waits.
 * @param {ChatMessage} message
 * @param {{ rerolls?: number }} [seen]  Which roll the user has seen, by how often it was rolled again.
 */
export const commitCard = ({ uuid, system }, { rerolls = system.rerolls } = {}) =>
  requestWithChoices("commitCard", { message: uuid, rerolls }, () => find(uuid)?.system.state === "committed");

/**
 * A roll that cannot be repeated and still waits does so only because its script may ask something: asks it now, so that
 * nobody has to press a button. When the dialog is closed, the card goes on waiting. A boost waits for its action, and a
 * card that this user is not shown for the GM.
 * @param {ActionAnswer|null} answer  To the request that rolled.
 */
export async function goOnWith(answer) {
  if (answer?.state !== "pending") return answer;
  const message = find(answer.message);
  if (!message?.visible || message.type === "action") return answer;
  const actor = unitOfCard(message.system)?.actor;
  if (!actor || mayReroll({ type: actor.type, reroll: actor.system.reroll })) return answer;
  const done = await commitCard(message);
  if (done) return done;
  // It may be decided or deleted by now.
  const { state } = find(answer.message)?.system ?? {};
  if (state === "pending") tell("AwaitsChoice");
  return state ? { ...answer, state } : null;
}

/** Rolls a card that waits again. @param {ChatMessage} message  @param {{ rerolls?: number }} [seen]  As above. */
export const rerollCard = async ({ uuid, system }, { rerolls = system.rerolls } = {}) =>
  goOnWith(await request("rerollCard", { message: uuid, rerolls }));
