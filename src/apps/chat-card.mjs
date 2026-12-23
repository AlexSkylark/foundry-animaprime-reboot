/** Draws a chat card for the user who sees it. Loaded with the first one: see chat-cards.mjs. */
import { SYSTEM_ID } from "../config/constants.mjs";
import { nameOnCard, unitOfCard } from "../documents/units.mjs";
import { cardActions, cardContext, isStuck } from "./chat-card-context.mjs";
import { COMPONENTS, loadComponents, say } from "./components.mjs";
import { request } from "./request.mjs";

/** What this user opened, by message and part: a card that is drawn again keeps it open. */
const opened = new Set();

/** The card may be deleted, or on a token of a deleted scene. */
function textsOf(uuid) {
  try {
    return (uuid && foundry.utils.fromUuidSync(uuid)?.system) || null;
  } catch {
    return null;
  }
}

function buttonsOf(type, system) {
  const { state } = system;
  // Spares Foundry building the actors of all the copies in the log.
  if (state !== "pending" && state !== "choosing") return {};
  const actor = unitOfCard(system)?.actor;
  const owner = actor ? { type: actor.type, reroll: actor.system.reroll } : null;
  const hasItem = Boolean(textsOf(system.item));
  const actions = cardActions({ type, state, owner, isOwner: Boolean(actor?.isOwner), isGM: game.user.isGM, hasItem });
  return { actions, rerollsLeft: owner?.reroll, isStuck: isStuck({ state, owner, hasItem }) };
}

/** Cards whose button this user has just pressed. */
const busy = new Set();

/** What the buttons of each card that waits were drawn from, by the id of its message. */
const waiting = new Map();
const stateOf = (buttons) => JSON.stringify(buttons);

/**
 * The buttons depend on the unit of the card and its item, not on the card alone: how many rerolls the unit has left, which
 * may have another card that waits, and whether both are still there. Draws those again whose buttons have changed.
 * @param {Set<string>} [except]  Of these messages it is left to whoever is at work on them.
 */
function drawStaleAgain(except = new Set()) {
  for (const [id, drawn] of waiting) {
    const message = game.messages.get(id);
    if (!message) waiting.delete(id);
    // Foundry would put one that is not in the log into it.
    else if (!except.has(id) && ui.chat.element?.querySelector(`[data-message-id="${id}"]`)) {
      const now = stateOf(buttonsOf(message.type, message.system));
      if (now === drawn) continue;
      // Of many deletions at once the first draws it.
      waiting.set(id, now);
      ui.chat.updateMessage(message);
    }
  }
}

Hooks.on("updateActor", (_actor, { system }) => {
  if (system?.reroll !== undefined) drawStaleAgain(busy);
});
// A scene takes its tokens with it, and nobody says so of each.
for (const name of ["Item", "Actor", "Token", "Scene"]) Hooks.on(`delete${name}`, () => drawStaleAgain());

const BUTTONS = '[data-action^="card."]';

/**
 * The card was drawn anew, and with it went the button that had the focus. Whoever uses the keyboard goes on from the new
 * ones. Not after a click: the next Space, meant for a pause, would press it.
 */
function goOn(list, { id }) {
  const { activeElement, body } = list.ownerDocument;
  if (activeElement === body) list.querySelector(`[data-message-id="${id}"] ${BUTTONS}`)?.focus();
}

/** Each button names the roll on this card, so nobody commits another one than they saw. */
function activateButtons(card, message) {
  const { rerolls } = message.system;
  const buttons = [...card.querySelectorAll(BUTTONS)];
  const setDisabled = (disabled) => buttons.forEach((button) => (button.disabled = disabled));
  for (const button of buttons) {
    button.addEventListener("click", async ({ detail }) => {
      const list = detail === 0 ? card.closest("[data-message-id]")?.parentElement : null;
      setDisabled(true);
      busy.add(message.id);
      try {
        const action = button.dataset.action.slice("card.".length);
        // These may open a dialog, which the entry point has given to the public functions.
        if (action === "choose") await game[SYSTEM_ID].finishCard(message);
        // The boost is named by its card, see `ArmedBoost`.
        else if (action === "retract") await request("retractBoost", { boost: message.id });
        // By a GM, for a card that nobody can finish: nothing is asked.
        else if (action === "end") await request("commitCard", { message: message.uuid, rerolls });
        else await game[SYSTEM_ID][`${action}Card`](message, { rerolls });
      } finally {
        // When something came of it, the card has been drawn anew by now, without them or with new ones.
        setDisabled(false);
        busy.delete(message.id);
        if (list) goOn(list, message);
      }
    });
  }
}

function keepOpened(card, uuid) {
  for (const part of card.querySelectorAll("[data-fold]")) {
    const id = `${uuid} ${part.dataset.fold}`;
    part.open = opened.has(id);
    part.addEventListener("toggle", () => (part.open ? opened.add(id) : opened.delete(id)));
  }
}

/** @type {import("../documents/chat-message.mjs").CardRenderer} */
export async function drawCard(message) {
  const { type, system, uuid, id } = message;
  await loadComponents();
  const reader = { say, isGM: game.user.isGM, nameOf: nameOnCard };
  const buttons = buttonsOf(type, system);
  if (buttons.actions) waiting.set(id, stateOf(buttons));
  else waiting.delete(id);
  const { problem, ...context } = cardContext(type, system, textsOf(system.item), reader, buttons);
  if (problem) console.error(`${uuid} could not be drawn whole`, problem);
  const html = await foundry.applications.handlebars.renderTemplate(COMPONENTS["ap-chat-frame"], context);
  const card = foundry.utils.parseHTML(html);
  activateButtons(card, message);
  keepOpened(card, uuid);
  return card;
}
