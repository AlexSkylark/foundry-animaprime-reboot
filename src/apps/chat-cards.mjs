/** Draws the chat cards. Plain structure until WP-038 dresses them. */
import { SYSTEM_ID, templatePath } from "../config/constants.mjs";
import { chatModels } from "../data/chat-models.mjs";
import { nameOnCard, unitOfCard } from "../documents/units.mjs";
import { cardActions, cardContext } from "./chat-card-context.mjs";
import { request } from "./request.mjs";

/** The card may be deleted, or on a token of a deleted scene. */
function textsOf(uuid) {
  try {
    return (uuid && foundry.utils.fromUuidSync(uuid)?.system) || null;
  } catch {
    return null;
  }
}

function actionsOf(type, system) {
  const { state } = system;
  // Spares Foundry building the actors of all the copies in the log.
  if (state !== "pending" && state !== "choosing") return [];
  const actor = unitOfCard(system)?.actor;
  const owner = actor ? { type: actor.type, reroll: actor.system.reroll } : null;
  const hasItem = Boolean(textsOf(system.item));
  return cardActions({ type, state, owner, isOwner: Boolean(actor?.isOwner), isGM: game.user.isGM, hasItem });
}

const QUERIES = { end: "commitCard", reroll: "rerollCard", commit: "commitCard" };

/** Each button names the roll on this card, so nobody commits another one than they saw. */
function activateButtons(card, message) {
  const { uuid } = message;
  const { rerolls } = message.system;
  const buttons = [...card.querySelectorAll("[data-card-action]")];
  const setDisabled = (disabled) => buttons.forEach((button) => (button.disabled = disabled));
  for (const button of buttons) {
    button.addEventListener("click", async () => {
      setDisabled(true);
      try {
        const { cardAction } = button.dataset;
        // It opens a dialog, which the entry point has given to the public functions.
        if (cardAction === "choose") await game[SYSTEM_ID].finishCard(message);
        // The boost is named by its card, see `ArmedBoost`.
        else if (cardAction === "retract") await request("retractBoost", { boost: message.id });
        else await request(QUERIES[cardAction], { message: uuid, rerolls });
      } finally {
        // When something came of it, the card has been drawn anew by now, without them or with new ones.
        setDisabled(false);
      }
    });
  }
}

/** @type {import("../documents/chat-message.mjs").CardRenderer} */
async function renderCard(message) {
  const { type, system } = message;
  const say = (key, values) => game.i18n.localize(key, values);
  const { isGM } = game.user;
  const context = cardContext(
    type,
    system,
    textsOf(system.item),
    { say, isGM, nameOf: nameOnCard },
    actionsOf(type, system),
  );
  const html = await foundry.applications.handlebars.renderTemplate(templatePath("chat/card.hbs"), context);
  const card = foundry.utils.parseHTML(html);
  activateButtons(card, message);
  return card;
}

/** One for each type. A card with needs of its own gets its own renderer here. */
export const cardRenderers = Object.fromEntries(Object.keys(chatModels).map((type) => [type, renderCard]));
