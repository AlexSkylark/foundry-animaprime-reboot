/**
 * What every client needs of the chat cards from the start: next to nothing. How they are drawn is a file on demand
 * (chat-card.mjs, ADR-0009), loaded with the first card, styles included: Foundry puts a message into the log only when it
 * is ready, so nothing jumps.
 */
import { chatModels } from "../data/chat-models.mjs";
import { loadWindow } from "./windows.mjs";

/** @type {import("../documents/chat-message.mjs").CardRenderer} */
const renderCard = async (message) => (await loadWindow("chat-card")).drawCard(message);

/** One for each type. A card with needs of its own gets its own renderer here. */
export const cardRenderers = Object.fromEntries(Object.keys(chatModels).map((type) => [type, renderCard]));

/**
 * With the sidebar closed Foundry shows a message for five seconds and counts them on its element. A card that this user
 * has to go on with stays until they did, or close it. A boost that could be taken back is no such card. Should Foundry count in another way one day, the card
 * fades as any other.
 */
function keepInSight(element) {
  Object.defineProperty(element, "_lifeSpan", { configurable: true, get: () => 0, set: () => {} });
}

const NEXT_STEP = '[data-action="card.choose"], [data-action="card.commit"]';

/** Call after `placeCards`: it looks at cards that are in their message. */
export function connectCards() {
  Hooks.on("renderChatMessageHTML", (_message, element, context) => {
    const card = element.querySelector(".ap-chat");
    if (!card) return;
    // Head and card are one frame, which is the message itself.
    element.classList.add("animaprime", "ap-message");
    if (context?.canClose && card.querySelector(NEXT_STEP)) keepInSight(element);
  });
  // Foundry sounds only for new messages, and a card that was opened gets its dice later: then `given` is emptied.
  Hooks.on("updateChatMessage", (message, { system }) => {
    if (system?.given !== null || system.state === "cancelled" || !message.visible) return;
    game.audio.play(CONFIG.sounds.dice, { context: game.audio.interface });
  });
}
