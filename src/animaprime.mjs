/**
 * Anima Prime: REBOOT — system entry point.
 * Wires the layers together; holds no game logic of its own.
 */
import { cardRenderers } from "./apps/chat-cards.mjs";
import { chooseOptions } from "./apps/options-dialog.mjs";
import { PlaceholderActorSheet, PlaceholderItemSheet } from "./apps/placeholder-sheet.mjs";
import { createPlay } from "./apps/play.mjs";
import { SYSTEM_ID } from "./config/constants.mjs";
import { registerStatusEffects } from "./config/status-effects.mjs";
import { actorModels, trackableAttributes } from "./data/actor-models.mjs";
import { chatModels } from "./data/chat-models.mjs";
import { itemModels } from "./data/item-models.mjs";
import { AnimaPrimeActor } from "./documents/actor.mjs";
import { AnimaPrimeChatMessage, placeCards } from "./documents/chat-message.mjs";
import { AnimaPrimeItem } from "./documents/item.mjs";
import { explainReload, watchConnection } from "./net/connection.mjs";
import { onDemand } from "./net/on-demand.mjs";
import { registerQueries, startAnswering } from "./net/queries.mjs";
import { changeSide } from "./net/sides.mjs";
import * as rules from "./rules/index.mjs";

/** src/gm.mjs, which has the same place next to this file in the build. */
async function loadActionQueries(attempt) {
  const file = new URL(attempt ? `./gm.mjs?attempt=${attempt}` : "./gm.mjs", import.meta.url);
  return (await import(file.href)).actionQueries();
}
const actions = onDemand(["useAction", "checkSkill", "rollLuck", "rerollCard", "commitCard"], loadActionQueries);

Hooks.once("init", () => {
  // Public surface for macros, modules and the browser console.
  game[SYSTEM_ID] = { rules, ...createPlay(chooseOptions) };

  CONFIG.Actor.documentClass = AnimaPrimeActor;
  CONFIG.Item.documentClass = AnimaPrimeItem;
  CONFIG.ChatMessage.documentClass = AnimaPrimeChatMessage;
  Object.assign(CONFIG.Actor.dataModels, actorModels);
  Object.assign(CONFIG.Item.dataModels, itemModels);
  Object.assign(CONFIG.ChatMessage.dataModels, chatModels);
  CONFIG.Actor.trackableAttributes = trackableAttributes;

  AnimaPrimeChatMessage.cardRenderers = cardRenderers;
  placeCards();

  registerStatusEffects();
  registerQueries({ changeSide, ...actions.handlers });
  watchConnection();

  const { Actors, Items } = foundry.documents.collections;
  Actors.registerSheet(SYSTEM_ID, PlaceholderActorSheet, {
    makeDefault: true,
    label: "ANIMAPRIME.Sheet.Placeholder",
  });
  Items.registerSheet(SYSTEM_ID, PlaceholderItemSheet, {
    makeDefault: true,
    label: "ANIMAPRIME.Sheet.Placeholder",
  });
});

Hooks.once("ready", () => {
  explainReload();
  startAnswering();
  if (game.user.isGM) actions.preload();
});
