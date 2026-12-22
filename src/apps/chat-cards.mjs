/** Draws the chat cards. Plain structure until WP-038 dresses them. */
import { templatePath } from "../config/constants.mjs";
import { chatModels } from "../data/chat-models.mjs";
import { cardContext } from "./chat-card-context.mjs";

/** The card may be deleted, or on a token of a deleted scene. */
function textsOf(uuid) {
  try {
    return (uuid && foundry.utils.fromUuidSync(uuid)?.system) || null;
  } catch {
    return null;
  }
}

/** @type {import("../documents/chat-message.mjs").CardRenderer} */
async function renderCard({ type, system }) {
  const say = (key, values) => game.i18n.localize(key, values);
  const context = cardContext(type, system, textsOf(system.item), { say, isGM: game.user.isGM });
  const html = await foundry.applications.handlebars.renderTemplate(templatePath("chat/card.hbs"), context);
  return foundry.utils.parseHTML(html);
}

/** One for each type. A card with needs of its own gets its own renderer here. */
export const cardRenderers = Object.fromEntries(Object.keys(chatModels).map((type) => [type, renderCard]));
