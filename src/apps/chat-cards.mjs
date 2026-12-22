/** Draws the chat cards. Plain structure until WP-038 dresses them. */
import { templatePath } from "../config/constants.mjs";
import { chatModels } from "../data/chat-models.mjs";
import { nameOnCard, unitOfCard } from "../documents/units.mjs";
import { cardActions, cardContext } from "./chat-card-context.mjs";
import { request } from "./play.mjs";

/** The card may be deleted, or on a token of a deleted scene. */
function textsOf(uuid) {
  try {
    return (uuid && foundry.utils.fromUuidSync(uuid)?.system) || null;
  } catch {
    return null;
  }
}

function actionsOf(system) {
  const { state } = system;
  // Spares Foundry building the actors of all the copies in the log.
  if (state !== "pending") return [];
  const actor = unitOfCard(system)?.actor;
  const owner = actor ? { type: actor.type, reroll: actor.system.reroll } : null;
  return cardActions({ state, owner, isOwner: Boolean(actor?.isOwner), isGM: game.user.isGM });
}

const QUERIES = { reroll: "rerollCard", commit: "commitCard" };

/** Each button names the roll on this card, so nobody commits another one than they saw. */
function activateButtons(card, { uuid, system: { rerolls } }) {
  const buttons = [...card.querySelectorAll("[data-card-action]")];
  const setDisabled = (disabled) => buttons.forEach((button) => (button.disabled = disabled));
  for (const button of buttons) {
    button.addEventListener("click", async () => {
      setDisabled(true);
      try {
        await request(QUERIES[button.dataset.cardAction], { message: uuid, rerolls });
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
  const context = cardContext(type, system, textsOf(system.item), { say, isGM, nameOf: nameOnCard }, actionsOf(system));
  const html = await foundry.applications.handlebars.renderTemplate(templatePath("chat/card.hbs"), context);
  const card = foundry.utils.parseHTML(html);
  activateButtons(card, message);
  return card;
}

/** One for each type. A card with needs of its own gets its own renderer here. */
export const cardRenderers = Object.fromEntries(Object.keys(chatModels).map((type) => [type, renderCard]));
